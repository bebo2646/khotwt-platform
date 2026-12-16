<?php

namespace App\Services;

use App\Models\AdminActivityLog;
use App\Models\MoneyLedger;
use App\Models\PaymentHistory;
use App\Models\PlatformEarning;
use App\Models\PurchaseCode;
use App\Models\TeacherEarning;
use App\Models\TeacherPayout;
use App\Models\TeacherSubscription;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Single authoritative service for:
 *  - Funding source classification (cash/code vs non-cash manual admin wallet credits vs free)
 *  - Read-only financial reconciliation across money_ledger, legacy tables, and payouts
 *  - Commission anomaly and orphaned-record detection
 */
class FinancialReconciliationService
{
    public const FUNDING_CASH_CODE = 'cash_code';
    public const FUNDING_ADMIN_CREDIT = 'admin_credit';
    public const FUNDING_MIXED = 'mixed';
    public const FUNDING_FREE = 'free';
    public const FUNDING_SUBSCRIPTION = 'subscription';
    public const FUNDING_UNKNOWN = 'unknown';

    /**
     * Classify funding source for a collection of MoneyLedger content rows.
     *
     * Returns:
     *  - row_funding: map of ledger_id => [
     *      'funding_source' => string,
     *      'funding_label' => string,
     *      'cash_piasters' => int,
     *      'non_cash_piasters' => int,
     *      'is_non_cash' => bool,
     *      'is_free' => bool,
     *    ]
     *  - summary: totals in EGP & piasters (paid, cash, non_cash, free count, paid count)
     */
    public function analyzeFundingSources(Collection $ledgerRows): array
    {
        $studentIds = $ledgerRows
            ->pluck('student_id')
            ->filter()
            ->unique()
            ->values()
            ->all();

        // Build per-student chronological credit pools (FIFO) from wallet_transactions + admin_activity_logs
        $studentCreditEvents = $this->loadStudentCreditEvents($studentIds);

        // Process rows chronologically per student so FIFO wallet funding attribution is deterministic
        $chronological = $ledgerRows->sortBy([
            ['occurred_at', 'asc'],
            ['id', 'asc'],
        ]);

        // Per-student remaining FIFO queues: each entry is ['source' => 'cash_code'|'admin_credit', 'remaining_p' => int, 'at' => string]
        $studentQueues = [];
        $studentEventIndex = [];
        foreach ($studentIds as $sid) {
            $studentQueues[$sid] = [];
            $studentEventIndex[$sid] = 0;
        }

        $rowFunding = [];
        $totalPaidPiasters = 0;
        $cashPiasters = 0;
        $nonCashPiasters = 0;
        $unknownPiasters = 0;
        $voidTestPiasters = 0;
        $paidCount = 0;
        $freeCount = 0;
        $cashCount = 0;
        $nonCashCount = 0;
        $mixedCount = 0;
        $unknownCount = 0;
        $voidTestCount = 0;

        foreach ($chronological as $row) {
            $amountP = (int) $row->amount_paid_piasters;
            $isVoid = (bool) ($row->is_void ?? false);
            $isTest = (bool) ($row->is_test ?? false);

            // Explicitly voided or test-flagged rows: kept visible for audit, excluded from real/payable revenue & totals
            if ($isVoid || $isTest) {
                if ($amountP != 0) {
                    $voidTestPiasters += $amountP;
                    $voidTestCount++;
                }
                $rowFunding[$row->id] = [
                    'funding_source' => $isVoid ? 'void' : 'test',
                    'funding_label' => $isVoid ? 'ملغى / تجريبي (غير محتسب)' : 'حساب تجريبي (غير محتسب)',
                    'cash_piasters' => 0,
                    'non_cash_piasters' => 0,
                    'void_test_piasters' => $amountP,
                    'is_non_cash' => true,
                    'is_free' => $amountP === 0,
                    'is_test' => $isTest,
                    'is_void' => $isVoid,
                    'is_unclassified' => false,
                    'is_payable' => false,
                ];
                continue;
            }

            // Free / zero-value enrollments
            if ($amountP === 0) {
                $freeCount++;
                $rowFunding[$row->id] = [
                    'funding_source' => self::FUNDING_FREE,
                    'funding_label' => 'تسجيل مجاني (0 ج.م)',
                    'cash_piasters' => 0,
                    'non_cash_piasters' => 0,
                    'is_non_cash' => true,
                    'is_free' => true,
                    'is_test' => false,
                    'is_void' => false,
                    'is_payable' => false,
                ];
                continue;
            }

            // Refund rows (negative amount)
            if ($row->event_type === 'refund' || $amountP < 0) {
                $totalPaidPiasters += $amountP;
                $stored = $row->funding_source ?? null;
                $isAdminCredit = $stored === self::FUNDING_ADMIN_CREDIT;
                if ($isAdminCredit) {
                    $nonCashPiasters += $amountP;
                } else {
                    $cashPiasters += $amountP;
                }
                $rowFunding[$row->id] = [
                    'funding_source' => $stored ?: self::FUNDING_CASH_CODE,
                    'funding_label' => 'استرجاع مالي',
                    'cash_piasters' => $isAdminCredit ? 0 : $amountP,
                    'non_cash_piasters' => $isAdminCredit ? $amountP : 0,
                    'is_non_cash' => $isAdminCredit,
                    'is_free' => false,
                ];
                continue;
            }

            $paidCount++;
            $totalPaidPiasters += $amountP;

            // Direct code redemptions are always code-funded
            if (
                $row->event_type === 'student_code_redemption'
                || $row->payment_method === 'code'
                || !empty($row->purchase_code_id)
                || ($row->funding_source ?? null) === self::FUNDING_CASH_CODE
            ) {
                $cashPiasters += $amountP;
                $cashCount++;
                $rowFunding[$row->id] = [
                    'funding_source' => self::FUNDING_CASH_CODE,
                    'funding_label' => 'كود شراء/شحن',
                    'cash_piasters' => $amountP,
                    'non_cash_piasters' => 0,
                    'is_non_cash' => false,
                    'is_free' => false,
                ];
                continue;
            }

            // Explicit stored admin_credit funding_source
            if (($row->funding_source ?? null) === self::FUNDING_ADMIN_CREDIT) {
                $nonCashPiasters += $amountP;
                $nonCashCount++;
                $rowFunding[$row->id] = [
                    'funding_source' => self::FUNDING_ADMIN_CREDIT,
                    'funding_label' => 'رصيد إداري يدوي (غير نقدي)',
                    'cash_piasters' => 0,
                    'non_cash_piasters' => $amountP,
                    'is_non_cash' => true,
                    'is_free' => false,
                ];
                continue;
            }

            // Wallet purchase: consume student's FIFO credit queue up to occurred_at
            $sid = $row->student_id;
            $occurredAtStr = $row->occurred_at
                ? (is_string($row->occurred_at) ? $row->occurred_at : $row->occurred_at->toDateTimeString())
                : now()->toDateTimeString();

            $rowCashP = 0;
            $rowNonCashP = 0;
            $rowUnknownP = 0;
            $remainingToCover = $amountP;

            if ($sid && isset($studentCreditEvents[$sid])) {
                $events = $studentCreditEvents[$sid];
                $idx = $studentEventIndex[$sid];
                while ($idx < count($events) && $events[$idx]['at'] <= $occurredAtStr) {
                    $studentQueues[$sid][] = [
                        'source' => $events[$idx]['source'],
                        'remaining_p' => $events[$idx]['amount_p'],
                    ];
                    $idx++;
                }
                $studentEventIndex[$sid] = $idx;

                foreach ($studentQueues[$sid] as &$bucket) {
                    if ($remainingToCover <= 0) {
                        break;
                    }
                    if ($bucket['remaining_p'] <= 0) {
                        continue;
                    }
                    $take = min($remainingToCover, $bucket['remaining_p']);
                    $bucket['remaining_p'] -= $take;
                    $remainingToCover -= $take;
                    if ($bucket['source'] === self::FUNDING_ADMIN_CREDIT) {
                        $rowNonCashP += $take;
                    } elseif ($bucket['source'] === self::FUNDING_CASH_CODE) {
                        $rowCashP += $take;
                    } else {
                        $rowUnknownP += $take;
                    }
                }
                unset($bucket);
            }

            $totalUnknownP = $rowUnknownP + $remainingToCover;

            // Determine classification
            if ($rowNonCashP > 0 && $rowCashP === 0 && $totalUnknownP === 0) {
                $source = self::FUNDING_ADMIN_CREDIT;
                $label = 'رصيد إداري يدوي (غير نقدي)';
                $nonCashPiasters += $rowNonCashP;
                $nonCashCount++;
            } elseif ($rowCashP > 0 && $rowNonCashP === 0 && $totalUnknownP === 0) {
                $source = self::FUNDING_CASH_CODE;
                $label = 'محفظة (شحن بكود)';
                $cashPiasters += $rowCashP;
                $cashCount++;
            } elseif (($rowNonCashP > 0 && ($rowCashP > 0 || $totalUnknownP > 0)) || ($rowCashP > 0 && $totalUnknownP > 0)) {
                $source = self::FUNDING_MIXED;
                $label = $rowNonCashP > 0 ? 'مختلط (كود + رصيد إداري)' : 'مختلط (نقدي + غير مصنف)';
                $nonCashPiasters += $rowNonCashP;
                $cashPiasters += $rowCashP;
                $unknownPiasters += $totalUnknownP;
                $mixedCount++;
            } else {
                // No confirmed credit trail found (legacy wallet row with null classification — NEVER silently counted as cash)
                $source = self::FUNDING_UNKNOWN;
                $label = 'غير مصنف (سجل قديم)';
                $unknownPiasters += $totalUnknownP;
                $unknownCount++;
            }

            $rowFunding[$row->id] = [
                'funding_source' => $source,
                'funding_label' => $label,
                'cash_piasters' => $rowCashP,
                'non_cash_piasters' => $rowNonCashP,
                'unknown_piasters' => $totalUnknownP,
                'is_non_cash' => $source === self::FUNDING_ADMIN_CREDIT,
                'is_unclassified' => $source === self::FUNDING_UNKNOWN,
                'is_free' => false,
                'is_test' => false,
                'is_void' => false,
            ];
        }

        return [
            'row_funding' => $rowFunding,
            'summary' => [
                'total_paid_revenue' => round($totalPaidPiasters / 100, 2),
                'cash_revenue' => round($cashPiasters / 100, 2),
                'non_cash_admin_credit_revenue' => round($nonCashPiasters / 100, 2),
                'unknown_funding_revenue' => round($unknownPiasters / 100, 2),
                'unclassified_revenue' => round($unknownPiasters / 100, 2),
                'void_test_revenue' => round($voidTestPiasters / 100, 2),
                'total_paid_piasters' => $totalPaidPiasters,
                'cash_piasters' => $cashPiasters,
                'non_cash_piasters' => $nonCashPiasters,
                'unknown_piasters' => $unknownPiasters,
                'void_test_piasters' => $voidTestPiasters,
                'paid_sales_count' => $paidCount,
                'free_enrollments_count' => $freeCount,
                'cash_sales_count' => $cashCount,
                'non_cash_sales_count' => $nonCashCount,
                'mixed_sales_count' => $mixedCount,
                'unclassified_sales_count' => $unknownCount,
                'void_test_count' => $voidTestCount,
            ],
        ];
    }

    /**
     * Infer funding_source at purchase time for a new wallet purchase by inspecting the student's wallet recharges.
     */
    public function inferFundingSourceForPurchase(?int $studentId, string $paymentMethod, ?int $purchaseCodeId, int $amountPiasters): string
    {
        if ($amountPiasters === 0) {
            return self::FUNDING_FREE;
        }
        if ($paymentMethod === 'code' || !empty($purchaseCodeId)) {
            return self::FUNDING_CASH_CODE;
        }
        if (!$studentId) {
            return self::FUNDING_UNKNOWN;
        }

        $events = $this->loadStudentCreditEvents([$studentId])[$studentId] ?? [];
        if (empty($events)) {
            return self::FUNDING_UNKNOWN;
        }

        $hasCash = false;
        $hasAdmin = false;
        $hasUnknown = false;
        foreach ($events as $ev) {
            if ($ev['source'] === self::FUNDING_ADMIN_CREDIT) {
                $hasAdmin = true;
            } elseif ($ev['source'] === self::FUNDING_CASH_CODE) {
                $hasCash = true;
            } else {
                $hasUnknown = true;
            }
        }

        if ($hasAdmin && !$hasCash && !$hasUnknown) {
            return self::FUNDING_ADMIN_CREDIT;
        }
        if ($hasCash && !$hasAdmin && !$hasUnknown) {
            return self::FUNDING_CASH_CODE;
        }
        if (!$hasCash && !$hasAdmin && $hasUnknown) {
            return self::FUNDING_UNKNOWN;
        }
        return self::FUNDING_MIXED;
    }

    /**
     * Load chronological credit events per student combining wallet_transactions (recharges)
     * and admin_activity_logs (for students whose wallets/users were later deleted).
     *
     * @param array<int> $studentIds
     * @return array<int, array<int, array{source: string, amount_p: int, at: string}>>
     */
    private function loadStudentCreditEvents(array $studentIds): array
    {
        if (empty($studentIds)) {
            return [];
        }

        $eventsByStudent = [];
        $seenFingerprints = [];

        // 1. Wallet transactions (recharge) for existing wallets
        if (Schema::hasTable('wallet_transactions') && Schema::hasTable('wallets')) {
            $hasAuditCols = MoneyLedgerService::hasWalletAuditColumns();
            $selectCols = [
                'wallets.student_id',
                'wallet_transactions.amount',
                'wallet_transactions.description',
                'wallet_transactions.reference_id',
                'wallet_transactions.created_at',
            ];
            if ($hasAuditCols) {
                $selectCols[] = 'wallet_transactions.cash_status';
                $selectCols[] = 'wallet_transactions.source_type';
            }

            $recharges = DB::table('wallet_transactions')
                ->join('wallets', 'wallet_transactions.wallet_id', '=', 'wallets.id')
                ->whereIn('wallets.student_id', $studentIds)
                ->where('wallet_transactions.type', 'recharge')
                ->select($selectCols)
                ->orderBy('wallet_transactions.created_at')
                ->orderBy('wallet_transactions.id')
                ->get();

            foreach ($recharges as $tx) {
                $desc = (string) ($tx->description ?? '');
                // Ignore automatic pass-through recharges tied to direct course/package codes
                // (those are already matched via student_code_redemption rows)
                if (str_contains($desc, 'شحن تلقائي لتفعيل كود')) {
                    continue;
                }

                $amountP = (int) round(((float) $tx->amount) * 100);
                if ($amountP <= 0) {
                    continue;
                }

                $storedCashStatus = $hasAuditCols ? ($tx->cash_status ?? null) : null;
                $isAdminCredit = str_contains($desc, 'بواسطة المسؤول')
                    || str_contains($desc, 'إضافة رصيد')
                    || ($hasAuditCols && ($tx->source_type ?? null) === 'admin_credit');

                if ($storedCashStatus === 'cash') {
                    $source = self::FUNDING_CASH_CODE;
                } elseif (in_array($storedCashStatus, ['non_cash', 'test'], true)) {
                    $source = self::FUNDING_ADMIN_CREDIT;
                } elseif ($storedCashStatus === 'unclassified') {
                    $source = self::FUNDING_UNKNOWN;
                } elseif ($isAdminCredit) {
                    $source = self::FUNDING_ADMIN_CREDIT;
                } else {
                    // Legacy row with NULL cash_status: NEVER silently count as cash until explicitly classified
                    $source = self::FUNDING_UNKNOWN;
                }
                $at = (string) ($tx->created_at ?? '');
                $sid = (int) $tx->student_id;

                $eventsByStudent[$sid][] = [
                    'source' => $source,
                    'amount_p' => $amountP,
                    'at' => $at,
                ];

                // Record fingerprint (student + minute + amount) so AdminActivityLog doesn't double count
                $minuteKey = $sid . '|' . substr($at, 0, 16) . '|' . $amountP;
                $seenFingerprints[$minuteKey] = true;
            }
        }

        // 2. AdminActivityLog manual wallet increases (recovers trail even when student/wallet was deleted)
        if (Schema::hasTable('admin_activity_logs')) {
            $logs = AdminActivityLog::where('action_type', 'like', '%Wallet Adjustment (increase:%')
                ->orderBy('created_at')
                ->orderBy('id')
                ->get();

            foreach ($logs as $log) {
                if (!preg_match('/increase:\s*([0-9]+(?:\.[0-9]+)?)\s*ج\.م\)\s*for Student ID:\s*(\d+)/u', (string) $log->action_type, $m)) {
                    continue;
                }
                $amountP = (int) round(((float) $m[1]) * 100);
                $sid = (int) $m[2];
                if (!in_array($sid, $studentIds, true) || $amountP <= 0) {
                    continue;
                }

                $at = $log->created_at ? $log->created_at->toDateTimeString() : '';
                $minuteKey = $sid . '|' . substr($at, 0, 16) . '|' . $amountP;
                if (isset($seenFingerprints[$minuteKey])) {
                    continue;
                }
                $seenFingerprints[$minuteKey] = true;

                $eventsByStudent[$sid][] = [
                    'source' => self::FUNDING_ADMIN_CREDIT,
                    'amount_p' => $amountP,
                    'at' => $at,
                ];
            }
        }

        // 3. Redeemed wallet purchase_codes for students whose wallet_transactions were deleted
        if (Schema::hasTable('purchase_codes')) {
            $redeemedCodes = PurchaseCode::where('is_redeemed', true)
                ->whereIn('redeemed_by', $studentIds)
                ->where(function ($q) {
                    $q->where('code_type', 'wallet')->orWhere('type', 'wallet');
                })
                ->orderBy('redeemed_at')
                ->get();

            foreach ($redeemedCodes as $code) {
                $sid = (int) $code->redeemed_by;
                $amountP = (int) round(((float) ($code->amount ?: $code->credit_amount ?: 0)) * 100);
                if ($amountP <= 0) {
                    continue;
                }
                $at = $code->redeemed_at ? $code->redeemed_at->toDateTimeString() : '';
                $minuteKey = $sid . '|' . substr($at, 0, 16) . '|' . $amountP;
                if (isset($seenFingerprints[$minuteKey])) {
                    continue;
                }
                $seenFingerprints[$minuteKey] = true;

                $eventsByStudent[$sid][] = [
                    'source' => self::FUNDING_CASH_CODE,
                    'amount_p' => $amountP,
                    'at' => $at,
                ];
            }
        }

        foreach ($eventsByStudent as $sid => &$list) {
            usort($list, fn ($a, $b) => strcmp($a['at'], $b['at']));
        }
        unset($list);

        return $eventsByStudent;
    }

    /**
     * Build a complete read-only reconciliation report across:
     *  - money_ledger (single source of truth)
     *  - legacy tables (payment_histories, teacher_earnings, platform_earnings)
     *  - teacher_payouts
     *  - funding sources (cash/code vs manual admin credits vs free enrollments)
     *  - anomalies (commission mismatch vs plan, orphaned teacher_id = NULL rows, zero-value rows)
     */
    public function buildFullReconciliationReport(): array
    {
        $contentRows = MoneyLedger::whereIn('event_type', MoneyLedgerService::CONTENT_EVENT_TYPES)
            ->orderBy('id')
            ->get();

        $subscriptionRows = MoneyLedger::where('event_type', 'subscription_payment')
            ->orderBy('id')
            ->get();

        $funding = $this->analyzeFundingSources($contentRows);

        $sumPaidP = (int) $contentRows->sum('amount_paid_piasters');
        $sumTeacherP = (int) $contentRows->sum('teacher_share_piasters');
        $sumPlatformP = (int) $contentRows->sum('platform_share_piasters');
        $identityDiffP = $sumPaidP - ($sumTeacherP + $sumPlatformP);

        $subTotalP = (int) $subscriptionRows->sum('amount_paid_piasters');

        // Per-teacher reconciliation
        $teachers = User::where('role', 'teacher')->get(['id', 'name', 'email']);
        $teacherSubs = TeacherSubscription::with('plan')->get()->keyBy('teacher_id');
        $ledgerByTeacher = $contentRows->whereNotNull('teacher_id')->groupBy('teacher_id');

        $legacyTeacherEarnings = Schema::hasTable('teacher_earnings')
            ? TeacherEarning::selectRaw('teacher_id, SUM(amount) as total')->groupBy('teacher_id')->pluck('total', 'teacher_id')
            : collect();

        $legacyPlatformEarnings = Schema::hasTable('platform_earnings')
            ? PlatformEarning::selectRaw('teacher_id, SUM(amount) as total')->groupBy('teacher_id')->pluck('total', 'teacher_id')
            : collect();

        $legacyPaymentHistories = Schema::hasTable('payment_histories')
            ? PaymentHistory::selectRaw('teacher_id, SUM(amount) as total')->groupBy('teacher_id')->pluck('total', 'teacher_id')
            : collect();

        $completedPayouts = Schema::hasTable('teacher_payouts')
            ? TeacherPayout::whereIn('status', ['completed', 'paid'])
                ->selectRaw('teacher_id, SUM(amount) as total')
                ->groupBy('teacher_id')
                ->pluck('total', 'teacher_id')
            : collect();

        $teacherRows = [];
        $anomalies = [];

        foreach ($teachers as $teacher) {
            $rows = $ledgerByTeacher->get($teacher->id, collect());
            $grossSales = round(((int) $rows->sum('amount_paid_piasters')) / 100, 2);
            $teacherShare = round(((int) $rows->sum('teacher_share_piasters')) / 100, 2);
            $platformShare = round(((int) $rows->sum('platform_share_piasters')) / 100, 2);
            $paidOut = round((float) ($completedPayouts[$teacher->id] ?? 0), 2);
            $pendingDues = max(0.0, round($teacherShare - $paidOut, 2));

            $legacyTE = round((float) ($legacyTeacherEarnings[$teacher->id] ?? 0), 2);
            $legacyPE = round((float) ($legacyPlatformEarnings[$teacher->id] ?? 0), 2);
            $legacyPH = round((float) ($legacyPaymentHistories[$teacher->id] ?? 0), 2);

            $sub = $teacherSubs->get($teacher->id);
            $expectedRate = MoneyLedgerService::resolveCommissionRate($teacher->id);

            $paidRowsCount = $rows->filter(fn ($r) => (int) $r->amount_paid_piasters > 0)->count();
            $freeRowsCount = $rows->filter(fn ($r) => (int) $r->amount_paid_piasters === 0)->count();

            // Check per-row commission vs current plan rate
            foreach ($rows as $r) {
                if ((int) $r->amount_paid_piasters > 0 && abs((float) $r->commission_rate - $expectedRate) > 0.01) {
                    $anomalies[] = [
                        'type' => 'commission_rate_mismatch',
                        'ledger_id' => $r->id,
                        'teacher_id' => $teacher->id,
                        'teacher_name' => $teacher->name,
                        'amount_paid' => (float) $r->amount_paid,
                        'recorded_rate' => (float) $r->commission_rate,
                        'expected_plan_rate' => $expectedRate,
                        'recorded_platform_share' => (float) $r->platform_share,
                        'description' => $r->description,
                    ];
                }
            }

            if ($grossSales != 0.0 || $teacherShare != 0.0 || $paidOut != 0.0 || $legacyTE != 0.0 || $freeRowsCount > 0) {
                $teacherRows[] = [
                    'teacher_id' => $teacher->id,
                    'teacher_name' => $teacher->name,
                    'plan_name' => $sub?->plan?->name ?? 'None',
                    'plan_billing_type' => $sub?->plan?->billing_type ?? 'none',
                    'expected_commission_rate' => $expectedRate,
                    'ledger_gross_sales' => $grossSales,
                    'ledger_teacher_share' => $teacherShare,
                    'ledger_platform_share' => $platformShare,
                    'completed_payouts' => $paidOut,
                    'pending_dues' => $pendingDues,
                    'legacy_payment_histories' => $legacyPH,
                    'legacy_teacher_earnings' => $legacyTE,
                    'legacy_platform_earnings' => $legacyPE,
                    'diff_ledger_vs_legacy_teacher_earnings' => round($teacherShare - $legacyTE, 2),
                    'paid_sales_count' => $paidRowsCount,
                    'free_enrollments_count' => $freeRowsCount,
                ];
            }
        }

        // Orphaned (teacher_id IS NULL) content rows
        $unassignedRows = $contentRows->whereNull('teacher_id');
        foreach ($unassignedRows as $r) {
            if ((int) $r->amount_paid_piasters > 0) {
                $anomalies[] = [
                    'type' => 'unassigned_teacher_100pct_platform',
                    'ledger_id' => $r->id,
                    'event_type' => $r->event_type,
                    'amount_paid' => (float) $r->amount_paid,
                    'platform_share' => (float) $r->platform_share,
                    'source_table' => $r->source_table,
                    'source_id' => $r->source_id,
                    'description' => $r->description,
                ];
            }
        }

        // Zero-value ledger rows
        $zeroValueRows = $contentRows->filter(fn ($r) => (int) $r->amount_paid_piasters === 0)->values();

        return [
            'totals' => [
                'content_gross_sales' => round($sumPaidP / 100, 2),
                'teachers_share_total' => round($sumTeacherP / 100, 2),
                'platform_commission_total' => round($sumPlatformP / 100, 2),
                'subscription_revenue_total' => round($subTotalP / 100, 2),
                'platform_total_income' => round(($sumPlatformP + $subTotalP) / 100, 2),
                'completed_payouts_total' => round((float) $completedPayouts->sum(), 2),
                'pending_teacher_payouts_total' => max(0.0, round(($sumTeacherP / 100) - (float) $completedPayouts->sum(), 2)),
                'identity_difference' => round($identityDiffP / 100, 2),
                'identity_holds' => $identityDiffP === 0,
                'unassigned_teacher_total' => round(((int) $unassignedRows->sum('amount_paid_piasters')) / 100, 2),
                'zero_value_ledger_rows_count' => $zeroValueRows->count(),
            ],
            'funding_breakdown' => $funding['summary'],
            'teachers' => $teacherRows,
            'anomalies' => $anomalies,
        ];
    }

    /**
     * Single authoritative computation of teacher payable vs non-cash (unpayable) balances.
     *
     * Rules (owner-approved):
     *  - Earnings funded by admin credit (non-cash) or marked is_test/is_void are NEVER payable.
     *  - Cash/code-funded earnings (minus completed payouts) form the true payable_balance.
     *  - Both are returned clearly so /admin/payouts and /teacher/revenue can show
     *    "قابل للصرف (نقدي)" separately from "غير نقدي — غير قابل للصرف".
     */
    public function computeTeacherPayableBreakdown(?int $teacherId = null): array
    {
        $allContent = MoneyLedger::whereIn('event_type', MoneyLedgerService::CONTENT_EVENT_TYPES)
            ->orderBy('occurred_at')
            ->orderBy('id')
            ->get();

        $funding = $this->analyzeFundingSources($allContent);
        $rowFunding = $funding['row_funding'];

        $teacherQuery = User::where('role', 'teacher');
        if ($teacherId !== null) {
            $teacherQuery->where('id', $teacherId);
        }
        $teachers = $teacherQuery->get(['id', 'name', 'email', 'phone', 'subject']);

        $payoutQuery = TeacherPayout::whereIn('status', ['completed', 'paid']);
        if ($teacherId !== null) {
            $payoutQuery->where('teacher_id', $teacherId);
        }
        $completedPayouts = $payoutQuery
            ->selectRaw('teacher_id, SUM(amount) as total_paid')
            ->groupBy('teacher_id')
            ->pluck('total_paid', 'teacher_id');

        $perTeacher = [];
        $totals = [
            'payable_earned_p' => 0,
            'non_cash_unpayable_p' => 0,
            'unclassified_teacher_p' => 0,
            'void_test_teacher_p' => 0,
            'completed_payouts_p' => 0,
            'payable_pending_p' => 0,
            'cash_platform_p' => 0,
            'non_cash_platform_p' => 0,
            'unclassified_platform_p' => 0,
            'void_test_platform_p' => 0,
            'cash_gross_p' => 0,
            'non_cash_gross_p' => 0,
            'unclassified_gross_p' => 0,
            'void_test_gross_p' => 0,
        ];

        $byTeacher = $allContent->whereNotNull('teacher_id')->groupBy('teacher_id');

        foreach ($teachers as $t) {
            $rows = $byTeacher->get($t->id, collect());
            $payableEarnedP = 0;
            $nonCashTeacherP = 0;
            $unclassifiedTeacherP = 0;
            $voidTestTeacherP = 0;
            $cashPlatformP = 0;
            $nonCashPlatformP = 0;
            $unclassifiedPlatformP = 0;
            $voidTestPlatformP = 0;
            $cashGrossP = 0;
            $nonCashGrossP = 0;
            $unclassifiedGrossP = 0;
            $voidTestGrossP = 0;
            $totalGrossP = 0;
            $totalTeacherP = 0;
            $totalPlatformP = 0;

            foreach ($rows as $row) {
                $amtP = (int) $row->amount_paid_piasters;
                $tShareP = (int) $row->teacher_share_piasters;
                $pShareP = (int) $row->platform_share_piasters;
                if ($amtP === 0) {
                    continue;
                }

                $meta = $rowFunding[$row->id] ?? null;
                $isVoidOrTest = $meta
                    ? (!empty($meta['is_void']) || !empty($meta['is_test']))
                    : ((bool) ($row->is_void ?? false) || (bool) ($row->is_test ?? false));
                $isNonCash = $meta
                    ? !empty($meta['is_non_cash'])
                    : ($row->funding_source === self::FUNDING_ADMIN_CREDIT);
                $isUnclassified = $meta
                    ? (!empty($meta['is_unclassified']) || ($meta['funding_source'] ?? '') === self::FUNDING_UNKNOWN)
                    : ($row->funding_source === null || $row->funding_source === self::FUNDING_UNKNOWN);

                if ($isVoidOrTest) {
                    // Explicitly excluded from total earnings, platform earnings, and payable balances
                    $voidTestGrossP += $amtP;
                    $voidTestTeacherP += $tShareP;
                    $voidTestPlatformP += $pShareP;
                    continue;
                }

                $totalGrossP += $amtP;
                $totalTeacherP += $tShareP;
                $totalPlatformP += $pShareP;

                if ($isNonCash) {
                    $nonCashGrossP += $amtP;
                    $nonCashTeacherP += $tShareP;
                    $nonCashPlatformP += $pShareP;
                } elseif ($isUnclassified) {
                    // Legacy row with null/unclassified origin: NEVER silently treated as confirmed cash
                    $unclassifiedGrossP += $amtP;
                    $unclassifiedTeacherP += $tShareP;
                    $unclassifiedPlatformP += $pShareP;
                } else {
                    $cashGrossP += $amtP;
                    $payableEarnedP += $tShareP;
                    $cashPlatformP += $pShareP;
                }
            }

            $paidOutEgp = round((float) ($completedPayouts[$t->id] ?? 0.0), 2);
            $paidOutP = (int) round($paidOutEgp * 100);
            $payablePendingP = max(0, $payableEarnedP - $paidOutP);

            $totals['payable_earned_p'] += $payableEarnedP;
            $totals['non_cash_unpayable_p'] += $nonCashTeacherP;
            $totals['unclassified_teacher_p'] += $unclassifiedTeacherP;
            $totals['void_test_teacher_p'] += $voidTestTeacherP;
            $totals['completed_payouts_p'] += $paidOutP;
            $totals['payable_pending_p'] += $payablePendingP;
            $totals['cash_platform_p'] += $cashPlatformP;
            $totals['non_cash_platform_p'] += $nonCashPlatformP;
            $totals['unclassified_platform_p'] += $unclassifiedPlatformP;
            $totals['void_test_platform_p'] += $voidTestPlatformP;
            $totals['cash_gross_p'] += $cashGrossP;
            $totals['non_cash_gross_p'] += $nonCashGrossP;
            $totals['unclassified_gross_p'] += $unclassifiedGrossP;
            $totals['void_test_gross_p'] += $voidTestGrossP;

            $perTeacher[$t->id] = [
                'teacher' => $t,
                'total_gross_sales' => round($totalGrossP / 100, 2),
                'cash_gross_sales' => round($cashGrossP / 100, 2),
                'non_cash_gross_sales' => round($nonCashGrossP / 100, 2),
                'unclassified_gross_sales' => round($unclassifiedGrossP / 100, 2),
                'void_test_gross_sales' => round($voidTestGrossP / 100, 2),
                'total_teacher_share' => round($totalTeacherP / 100, 2),
                'payable_earned' => round($payableEarnedP / 100, 2),
                'non_cash_unpayable_earnings' => round($nonCashTeacherP / 100, 2),
                'unclassified_earnings' => round($unclassifiedTeacherP / 100, 2),
                'void_test_earnings' => round($voidTestTeacherP / 100, 2),
                'platform_commission_total' => round($totalPlatformP / 100, 2),
                'cash_platform_commission' => round($cashPlatformP / 100, 2),
                'non_cash_platform_commission' => round($nonCashPlatformP / 100, 2),
                'unclassified_platform_commission' => round($unclassifiedPlatformP / 100, 2),
                'completed_payouts' => $paidOutEgp,
                'payable_balance' => round($payablePendingP / 100, 2),
            ];
        }

        // Include unassigned-teacher content rows in platform totals
        foreach ($allContent->whereNull('teacher_id') as $row) {
            $amtP = (int) $row->amount_paid_piasters;
            $pShareP = (int) $row->platform_share_piasters;
            if ($amtP === 0) continue;
            $meta = $rowFunding[$row->id] ?? null;
            $isVoidOrTest = $meta
                ? (!empty($meta['is_void']) || !empty($meta['is_test']))
                : ((bool) ($row->is_void ?? false) || (bool) ($row->is_test ?? false));
            if ($isVoidOrTest) {
                $totals['void_test_gross_p'] += $amtP;
                $totals['void_test_platform_p'] += $pShareP;
                continue;
            }
            $isNonCash = $meta
                ? !empty($meta['is_non_cash'])
                : ($row->funding_source === self::FUNDING_ADMIN_CREDIT);
            $isUnclassified = $meta
                ? (!empty($meta['is_unclassified']) || ($meta['funding_source'] ?? '') === self::FUNDING_UNKNOWN)
                : ($row->funding_source === null || $row->funding_source === self::FUNDING_UNKNOWN);

            if ($isNonCash) {
                $totals['non_cash_gross_p'] += $amtP;
                $totals['non_cash_platform_p'] += $pShareP;
            } elseif ($isUnclassified) {
                $totals['unclassified_gross_p'] += $amtP;
                $totals['unclassified_platform_p'] += $pShareP;
            } else {
                $totals['cash_gross_p'] += $amtP;
                $totals['cash_platform_p'] += $pShareP;
            }
        }

        return [
            'teachers' => $perTeacher,
            'totals' => [
                'payable_earned' => round($totals['payable_earned_p'] / 100, 2),
                'non_cash_unpayable_earnings' => round($totals['non_cash_unpayable_p'] / 100, 2),
                'unclassified_teacher_earnings' => round($totals['unclassified_teacher_p'] / 100, 2),
                'void_test_teacher_earnings' => round($totals['void_test_teacher_p'] / 100, 2),
                'completed_payouts' => round($totals['completed_payouts_p'] / 100, 2),
                'payable_pending_payouts' => round($totals['payable_pending_p'] / 100, 2),
                'cash_platform_commission' => round($totals['cash_platform_p'] / 100, 2),
                'non_cash_platform_commission' => round($totals['non_cash_platform_p'] / 100, 2),
                'unclassified_platform_commission' => round($totals['unclassified_platform_p'] / 100, 2),
                'void_test_platform_commission' => round($totals['void_test_platform_p'] / 100, 2),
                'cash_gross_sales' => round($totals['cash_gross_p'] / 100, 2),
                'non_cash_gross_sales' => round($totals['non_cash_gross_p'] / 100, 2),
                'unclassified_gross_sales' => round($totals['unclassified_gross_p'] / 100, 2),
                'void_test_gross_sales' => round($totals['void_test_gross_p'] / 100, 2),
            ],
        ];
    }
}
