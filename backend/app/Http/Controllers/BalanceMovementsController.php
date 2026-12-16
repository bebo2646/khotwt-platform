<?php

namespace App\Http\Controllers;

use App\Models\AdminActivityLog;
use App\Models\FinancialAuditLog;
use App\Models\MoneyLedger;
use App\Models\PurchaseCode;
use App\Models\TeacherPayout;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use App\Services\FinancialReconciliationService;
use App\Services\MoneyLedgerService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Unified Admin Balance Transparency & Statement Controller.
 *
 * Shows every balance-changing event across student wallets, teacher sales/payouts,
 * and subscription payments with:
 *  - Africa/Cairo timestamp
 *  - Direction (+/-), amount, balance before & after
 *  - Arabic source badge (كود شحن، إضافة إدارية، شراء كورس، شراء امتحان، استرجاع، دفعة للمدرس، اشتراك مدرس...)
 *  - Cash status (نقدي / غير نقدي (إداري) / تجريبي)
 *  - Admin name + reason + category + receipt reference
 *  - Wallet integrity check (sum of movements === stored balance)
 *  - Real vs Admin-credited balance split per user
 */
class BalanceMovementsController extends Controller
{
    public const SOURCE_LABELS = [
        'code_redemption' => 'كود شحن',
        'admin_credit' => 'إضافة إدارية',
        'admin_debit' => 'خصم إداري',
        'course_purchase' => 'شراء كورس',
        'exam_purchase' => 'شراء امتحان',
        'package_purchase' => 'شراء باقة',
        'lesson_purchase' => 'شراء محاضرة',
        'refund' => 'استرجاع',
        'teacher_earning' => 'نصيب مدرس من بيع',
        'teacher_payout' => 'دفعة للمدرس',
        'subscription_payment' => 'اشتراك مدرس',
        'free_enrollment' => 'تسجيل مجاني',
        'adjustment' => 'تسوية',
    ];

    public const CATEGORY_LABELS = [
        'gift' => 'هدية',
        'compensation' => 'تعويض',
        'cash_received' => 'إيداع نقدي مستلم',
        'test' => 'اختبار',
        'correction' => 'تصحيح',
    ];

    /**
     * GET /api/admin/finance/balance-movements
     * Unified filterable & paginated balance movements ledger.
     */
    public function index(Request $request)
    {
        $movements = $this->collectMovements($request);

        $page = max(1, (int) $request->query('page', 1));
        $perPage = min(100, max(10, (int) $request->query('per_page', 30)));
        $total = count($movements);
        $items = array_slice($movements, ($page - 1) * $perPage, $perPage);

        // Wallet integrity checks across all student wallets
        $walletChecks = $this->computeWalletIntegrityChecks();

        // Summary KPIs for the filtered movements
        $totalIn = 0.0;
        $totalOut = 0.0;
        $cashTotal = 0.0;
        $nonCashTotal = 0.0;
        $testTotal = 0.0;
        $unclassifiedTotal = 0.0;
        foreach ($movements as $m) {
            if ($m['direction'] === '+') {
                $totalIn += $m['amount'];
            } else {
                $totalOut += $m['amount'];
            }
            if ($m['cash_status'] === 'cash') {
                $cashTotal += $m['amount'];
            } elseif ($m['cash_status'] === 'test') {
                $testTotal += $m['amount'];
            } elseif ($m['cash_status'] === 'unclassified') {
                $unclassifiedTotal += $m['amount'];
            } else {
                $nonCashTotal += $m['amount'];
            }
        }

        // Large adjustment threshold setting
        $threshold = 500.0;
        if (Schema::hasTable('platform_settings') && Schema::hasColumn('platform_settings', 'large_wallet_adjustment_threshold')) {
            $s = \App\Models\PlatformSetting::first();
            if ($s && $s->large_wallet_adjustment_threshold) {
                $threshold = (float) $s->large_wallet_adjustment_threshold;
            }
        }

        return response()->json([
            'movements' => array_values($items),
            'pagination' => [
                'current_page' => $page,
                'per_page' => $perPage,
                'total' => $total,
                'last_page' => max(1, (int) ceil($total / $perPage)),
            ],
            'summary' => [
                'total_count' => $total,
                'total_in' => round($totalIn, 2),
                'total_out' => round($totalOut, 2),
                'cash_volume' => round($cashTotal, 2),
                'non_cash_volume' => round($nonCashTotal, 2),
                'test_volume' => round($testTotal, 2),
                'unclassified_volume' => round($unclassifiedTotal, 2),
                'wallets_checked' => $walletChecks['total_wallets'],
                'wallets_mismatched' => $walletChecks['mismatch_count'],
                'large_adjustment_threshold' => $threshold,
            ],
            'wallet_mismatches' => $walletChecks['mismatches'],
        ]);
    }

    /**
     * GET /api/admin/finance/balance-movements/export
     * UTF-8 BOM CSV export of filtered balance movements.
     */
    public function exportCsv(Request $request)
    {
        $movements = $this->collectMovements($request);

        $headers = [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="khatwtak_balance_movements_' . date('Ymd_His') . '.csv"',
        ];

        $callback = function () use ($movements) {
            $fh = fopen('php://output', 'w');
            fwrite($fh, "\xEF\xBB\xBF");
            fputcsv($fh, [
                'المعرف',
                'التاريخ والوقت (القاهرة)',
                'المستخدم',
                'الدور',
                'الاتجاه',
                'المبلغ (ج.م)',
                'الرصيد قبل',
                'الرصيد بعد',
                'المصدر',
                'الحالة النقدية',
                'التصنيف',
                'المسؤول',
                'السبب / الوصف',
                'المرجع',
            ]);

            foreach ($movements as $m) {
                fputcsv($fh, [
                    $m['id'],
                    $m['timestamp_cairo'],
                    $m['user_name'],
                    $m['user_role_label'],
                    $m['direction'],
                    number_format((float) $m['amount'], 2, '.', ''),
                    $m['balance_before'] !== null ? number_format((float) $m['balance_before'], 2, '.', '') : '',
                    $m['balance_after'] !== null ? number_format((float) $m['balance_after'], 2, '.', '') : '',
                    $m['source_label'],
                    $m['cash_status_label'],
                    $m['category_label'] ?? '',
                    $m['admin_name'] ?? '',
                    $m['reason'] ?: $m['description'],
                    $m['reference_label'] ?? '',
                ]);
            }

            fclose($fh);
        };

        return response()->stream($callback, 200, $headers);
    }

    /**
     * GET /api/admin/finance/users/{id}/statement
     * Per-user wallet/balance statement with Real (Code/Cash) vs Admin-Credited split + integrity badge.
     */
    public function userStatement(Request $request, $userId)
    {
        $user = User::findOrFail($userId);
        $request->merge(['user_id' => $user->id]);
        $movements = $this->collectMovements($request);

        $walletCheck = null;
        $realBalance = 0.0;
        $adminCreditedBalance = 0.0;
        $unclassifiedBalance = 0.0;
        $storedBalance = 0.0;

        if ($user->role === 'student') {
            $wallet = Wallet::where('student_id', $user->id)->first();
            $storedBalance = $wallet ? round((float) $wallet->balance, 2) : 0.0;

            if ($wallet) {
                $txs = WalletTransaction::where('wallet_id', $wallet->id)->orderBy('id')->get();
                $calcBalance = 0.0;
                $cashCredits = 0.0;
                $adminCredits = 0.0;
                $unclassifiedCredits = 0.0;
                $totalSpent = 0.0;

                foreach ($txs as $tx) {
                    $amt = round((float) $tx->amount, 2);
                    if (in_array($tx->type, ['recharge', 'refund'], true)) {
                        $calcBalance += $amt;
                        $storedStatus = $tx->cash_status ?? null;
                        // Legacy rows with NULL cash_status MUST be counted as "unclassified", NEVER silently as cash!
                        if ($storedStatus === null || $storedStatus === '' || $storedStatus === 'unclassified') {
                            $unclassifiedCredits += $amt;
                        } elseif ($storedStatus === 'cash') {
                            $cashCredits += $amt;
                        } else {
                            // 'non_cash' or 'test'
                            $adminCredits += $amt;
                        }
                    } else {
                        $calcBalance -= $amt;
                        $totalSpent += $amt;
                    }
                }
                $calcBalance = max(0.0, round($calcBalance, 2));
                // Estimate remaining balance composition (FIFO spending consumes cash -> unclassified -> admin_credit)
                $remainingSpent = $totalSpent;
                $spentFromCash = min($remainingSpent, $cashCredits);
                $remainingCash = max(0.0, round($cashCredits - $spentFromCash, 2));
                $remainingSpent = max(0.0, round($remainingSpent - $spentFromCash, 2));

                $spentFromUnclassified = min($remainingSpent, $unclassifiedCredits);
                $remainingUnclassified = max(0.0, round($unclassifiedCredits - $spentFromUnclassified, 2));
                $remainingSpent = max(0.0, round($remainingSpent - $spentFromUnclassified, 2));

                $spentFromAdmin = min($remainingSpent, $adminCredits);
                $remainingAdmin = max(0.0, round($adminCredits - $spentFromAdmin, 2));

                $realBalance = min($storedBalance, $remainingCash);
                $left = max(0.0, round($storedBalance - $realBalance, 2));
                $unclassifiedBalance = min($left, $remainingUnclassified);
                $left = max(0.0, round($left - $unclassifiedBalance, 2));
                $adminCreditedBalance = min($left, $remainingAdmin);
                if ($left > $adminCreditedBalance) {
                    // Any remaining unattributed residual stays unclassified, never silently cash
                    $unclassifiedBalance = round($unclassifiedBalance + ($left - $adminCreditedBalance), 2);
                }

                $walletCheck = [
                    'stored_balance' => $storedBalance,
                    'computed_balance' => $calcBalance,
                    'matches' => abs($storedBalance - $calcBalance) < 0.01,
                    'difference' => round($storedBalance - $calcBalance, 2),
                ];
            }
        } elseif ($user->role === 'teacher') {
            $breakdown = (new FinancialReconciliationService())->computeTeacherPayableBreakdown($user->id);
            $tRow = $breakdown['teachers'][$user->id] ?? null;
            $realBalance = $tRow ? $tRow['payable_balance'] : 0.0;
            $adminCreditedBalance = $tRow ? $tRow['non_cash_unpayable_earnings'] : 0.0;
            $unclassifiedBalance = $tRow ? ($tRow['unclassified_earnings'] ?? 0.0) : 0.0;
            $storedBalance = round($realBalance + $adminCreditedBalance + $unclassifiedBalance, 2);
            $walletCheck = [
                'stored_balance' => $storedBalance,
                'computed_balance' => $storedBalance,
                'matches' => true,
                'difference' => 0.0,
            ];
        }

        return response()->json([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
            ],
            'balance_split' => [
                'total_balance' => $storedBalance,
                'real_cash_balance' => $realBalance,
                'admin_credited_non_cash_balance' => $adminCreditedBalance,
                'unclassified_balance' => $unclassifiedBalance,
            ],
            'balance_check' => $walletCheck,
            'movements' => array_values($movements),
        ]);
    }

    /**
     * POST /api/admin/finance/ledger/{id}/void
     * Marks a money_ledger row as test/void without deleting it (audit preserved, excluded from payable & real earnings).
     */
    public function markLedgerVoid(Request $request, $ledgerId)
    {
        $validated = $request->validate([
            'is_void' => 'required|boolean',
            'is_test' => 'nullable|boolean',
            'void_reason' => 'required|string|min:3|max:255',
        ], [
            'void_reason.required' => 'يرجى إدخال سبب تعليم السجل كملغى أو تجريبي.',
        ]);

        if (!MoneyLedgerService::hasVoidColumns()) {
            return response()->json([
                'message' => 'يرجى تشغيل الترحيل (php artisan migrate) أولاً لتفعيل أعمدة تعليم السجلات التجريبية/الملغاة.',
            ], 422);
        }

        $row = MoneyLedger::findOrFail($ledgerId);
        $oldState = ['is_void' => (bool) $row->is_void, 'is_test' => (bool) $row->is_test];
        $targetVoid = (bool) $validated['is_void'];
        $targetTest = array_key_exists('is_test', $validated) ? (bool) $validated['is_test'] : $targetVoid;

        // Guard against duplicate voiding: preserve original void_reason/voided_at and do not create duplicate audit logs
        if ($targetVoid && $oldState['is_void']) {
            return response()->json([
                'message' => 'هذا السجل معلم بالفعل كملغى/تجريبي ولا يمكن تكرار الإلغاء.',
                'already_voided' => true,
                'ledger_row' => $row,
            ], 409);
        }

        $row->is_void = $targetVoid;
        $row->is_test = $targetTest;
        $row->void_reason = trim($validated['void_reason']);
        $row->voided_by = $request->user()->id;
        $row->voided_at = $targetVoid ? Carbon::now() : null;
        $row->save();

        FinancialAuditLog::create([
            'admin_id' => $request->user()->id,
            'admin_name' => $request->user()->name,
            'action' => "MoneyLedger #{$row->id} Marked Test/Void",
            'previous_value' => json_encode($oldState),
            'new_value' => json_encode(['is_void' => $row->is_void, 'is_test' => $row->is_test]),
            'reason' => $row->void_reason,
            'ip_address' => $request->ip(),
        ]);

        AdminActivityLog::create([
            'admin_name' => $request->user()->name,
            'action_type' => "تعليم سجل دفتر الأستاذ #{$row->id} كـ " . ($row->is_void ? 'ملغى/تجريبي' : 'نشط') . ": {$row->void_reason}",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'message' => 'تم تحديث حالة السجل بنجاح مع الحفاظ على سجل التدقيق.',
            'ledger_row' => $row,
        ]);
    }

    /**
     * GET /api/admin/finance/reconcile-check
     * Live read-only reconciliation snapshot combining FinancialReconciliationService + wallet integrity checks.
     */
    public function reconcileCheck()
    {
        $report = (new FinancialReconciliationService())->buildFullReconciliationReport();
        $walletChecks = $this->computeWalletIntegrityChecks();

        return response()->json([
            'reconciliation' => $report,
            'wallet_integrity' => $walletChecks,
        ]);
    }

    /**
     * Collect and filter unified movements across wallet_transactions, teacher payouts, and money_ledger.
     */
    private function collectMovements(Request $request): array
    {
        $filterUserId = $request->filled('user_id') ? (int) $request->query('user_id') : null;
        $filterRole = $request->query('role'); // student | teacher | ''
        $filterDirection = $request->query('direction'); // + | - | ''
        $filterSource = $request->query('source_type');
        $filterCashStatus = $request->query('cash_status'); // cash | non_cash | test
        $filterAdminId = $request->filled('admin_id') ? (int) $request->query('admin_id') : null;
        $filterFrom = $request->query('from');
        $filterTo = $request->query('to');
        $search = trim((string) $request->query('search', ''));

        $movements = [];

        // 1. Student Wallet Transactions (compute running balance_before/after when historical rows lack them)
        if ($filterRole !== 'teacher') {
            $walletQuery = Wallet::with('student:id,name,email');
            if ($filterUserId) {
                $walletQuery->where('student_id', $filterUserId);
            }
            $wallets = $walletQuery->get();
            $walletIds = $wallets->pluck('id');
            $walletsById = $wallets->keyBy('id');

            $codeIds = [];
            $allWtx = $walletIds->isNotEmpty()
                ? WalletTransaction::whereIn('wallet_id', $walletIds)->orderBy('wallet_id')->orderBy('id')->get()
                : collect();

            foreach ($allWtx as $tx) {
                if ($tx->reference_id && str_contains((string) $tx->description, 'كود')) {
                    $codeIds[] = (int) $tx->reference_id;
                }
            }
            $codesById = !empty($codeIds)
                ? PurchaseCode::whereIn('id', array_unique($codeIds))->pluck('code', 'id')
                : collect();

            // Compute running balances chronologically per wallet
            $runningByWallet = [];
            foreach ($allWtx as $tx) {
                $wid = $tx->wallet_id;
                $w = $walletsById->get($wid);
                $student = $w?->student;
                $amt = round((float) $tx->amount, 2);
                $isCredit = in_array($tx->type, ['recharge', 'refund'], true);
                $direction = $isCredit ? '+' : '-';

                $prevBal = $runningByWallet[$wid] ?? 0.0;
                $computedBefore = round($prevBal, 2);
                $computedAfter = round($isCredit ? ($prevBal + $amt) : max(0.0, $prevBal - $amt), 2);
                $runningByWallet[$wid] = $computedAfter;

                $balBefore = $tx->balance_before !== null ? round((float) $tx->balance_before, 2) : $computedBefore;
                $balAfter = $tx->balance_after !== null ? round((float) $tx->balance_after, 2) : $computedAfter;

                $desc = (string) ($tx->description ?? '');
                $sourceType = $tx->source_type;
                if (!$sourceType) {
                    if ($tx->type === 'refund') {
                        $sourceType = 'refund';
                    } elseif ($tx->type === 'recharge') {
                        if (str_contains($desc, 'بواسطة المسؤول') || str_contains($desc, 'إضافة رصيد')) {
                            $sourceType = 'admin_credit';
                        } elseif (str_contains($desc, 'كود')) {
                            $sourceType = 'code_redemption';
                        } else {
                            $sourceType = 'admin_credit';
                        }
                    } else {
                        if (str_contains($desc, 'بواسطة المسؤول') || str_contains($desc, 'خصم رصيد')) {
                            $sourceType = 'admin_debit';
                        } elseif (str_contains($desc, 'امتحان')) {
                            $sourceType = 'exam_purchase';
                        } elseif (str_contains($desc, 'باقة')) {
                            $sourceType = 'package_purchase';
                        } elseif (str_contains($desc, 'محاضرة')) {
                            $sourceType = 'lesson_purchase';
                        } else {
                            $sourceType = 'course_purchase';
                        }
                    }
                }

                // Legacy rows with NULL cash_status MUST be visibly labeled "unclassified" — NEVER silently treated as cash!
                $cashStatus = $tx->cash_status ?: 'unclassified';

                // Mask code if code redemption
                $refLabel = null;
                if ($sourceType === 'code_redemption' && $tx->reference_id) {
                    $rawCode = $codesById->get((int) $tx->reference_id);
                    if ($rawCode && strlen($rawCode) > 6) {
                        $refLabel = 'كود ' . substr($rawCode, 0, 4) . '••••' . substr($rawCode, -3);
                    } else {
                        $refLabel = 'كود #' . $tx->reference_id;
                    }
                } elseif ($tx->receipt_reference) {
                    $refLabel = 'إيصال: ' . $tx->receipt_reference;
                } elseif ($tx->reference_id) {
                    $refLabel = 'مرجع #' . $tx->reference_id;
                }

                $occurred = $tx->created_at ? Carbon::parse($tx->created_at) : Carbon::now();

                $movements[] = [
                    'id' => 'wtx-' . $tx->id,
                    'numeric_id' => $tx->id,
                    'record_kind' => 'wallet_transaction',
                    'timestamp_iso' => $occurred->toIso8601String(),
                    'timestamp_cairo' => $occurred->copy()->timezone('Africa/Cairo')->format('Y-m-d H:i:s'),
                    'user_id' => $w?->student_id,
                    'user_name' => $student?->name ?? ('طالب #' . ($w?->student_id ?? '?')),
                    'user_role' => 'student',
                    'user_role_label' => 'طالب',
                    'direction' => $direction,
                    'amount' => $amt,
                    'balance_before' => $balBefore,
                    'balance_after' => $balAfter,
                    'source_type' => $sourceType,
                    'source_label' => self::SOURCE_LABELS[$sourceType] ?? $sourceType,
                    'cash_status' => $cashStatus,
                    'cash_status_label' => $this->cashStatusLabel($cashStatus),
                    'category' => $tx->category,
                    'category_label' => $tx->category ? (self::CATEGORY_LABELS[$tx->category] ?? $tx->category) : null,
                    'admin_id' => $tx->admin_id,
                    'admin_name' => $tx->admin_name,
                    'description' => $desc,
                    'reason' => $tx->reason,
                    'reference_id' => $tx->reference_id,
                    'reference_label' => $refLabel,
                ];
            }
        }

        // 2. Teacher Payouts & Teacher Ledger Credits
        if ($filterRole !== 'student') {
            $ledgerQuery = MoneyLedger::with(['teacher:id,name', 'student:id,name', 'course:id,title'])
                ->whereNotNull('teacher_id')
                ->whereIn('event_type', array_merge(MoneyLedgerService::CONTENT_EVENT_TYPES, ['subscription_payment']))
                ->orderBy('occurred_at')
                ->orderBy('id');
            if ($filterUserId) {
                $ledgerQuery->where('teacher_id', $filterUserId);
            }
            $ledgerRows = $ledgerQuery->get();
            $fundingMap = (new FinancialReconciliationService())->analyzeFundingSources($ledgerRows)['row_funding'];

            $teacherRunning = [];
            foreach ($ledgerRows as $row) {
                $tid = (int) $row->teacher_id;
                $occurred = $row->occurred_at ? Carbon::parse($row->occurred_at) : Carbon::now();

                if ($row->event_type === 'subscription_payment') {
                    $amt = round((float) $row->amount_paid, 2);
                    $isTest = (bool) ($row->is_test ?? false) || (bool) ($row->is_void ?? false);
                    $isNonCash = ($row->funding_source === 'admin_credit') || ($row->payment_method === 'admin_activation');
                    $isUnclassified = !$isTest && !$isNonCash && empty($row->funding_source) && (empty($row->payment_method) || $row->payment_method === 'subscription');
                    $cs = $isTest ? 'test' : ($isNonCash ? 'non_cash' : ($isUnclassified ? 'unclassified' : 'cash'));

                    $movements[] = [
                        'id' => 'ml-' . $row->id,
                        'numeric_id' => $row->id,
                        'record_kind' => 'money_ledger',
                        'timestamp_iso' => $occurred->toIso8601String(),
                        'timestamp_cairo' => $occurred->copy()->timezone('Africa/Cairo')->format('Y-m-d H:i:s'),
                        'user_id' => $tid,
                        'user_name' => $row->teacher?->name ?? ('معلم #' . $tid),
                        'user_role' => 'teacher',
                        'user_role_label' => 'معلم',
                        'direction' => '-',
                        'amount' => $amt,
                        'balance_before' => null,
                        'balance_after' => null,
                        'source_type' => 'subscription_payment',
                        'source_label' => self::SOURCE_LABELS['subscription_payment'],
                        'cash_status' => $cs,
                        'cash_status_label' => $this->cashStatusLabel($cs),
                        'category' => null,
                        'category_label' => null,
                        'admin_id' => null,
                        'admin_name' => null,
                        'description' => $row->description ?: 'دفعة اشتراك معلم',
                        'reason' => null,
                        'reference_id' => $row->subscription_invoice_id ?: $row->subscription_payment_id,
                        'reference_label' => $row->subscription_invoice_id ? ('فاتورة #' . $row->subscription_invoice_id) : ('اشتراك #' . $row->id),
                    ];
                    continue;
                }

                $share = round((float) $row->teacher_share, 2);
                if ($share == 0.0 && (int) $row->amount_paid_piasters === 0) {
                    continue;
                }

                $meta = $fundingMap[$row->id] ?? null;
                $cs = ($meta && (!empty($meta['is_test']) || !empty($meta['is_void'])))
                    ? 'test'
                    : (($meta && !empty($meta['is_non_cash']))
                        ? 'non_cash'
                        : (($meta && (!empty($meta['is_unclassified']) || ($meta['funding_source'] ?? '') === FinancialReconciliationService::FUNDING_UNKNOWN))
                            ? 'unclassified'
                            : 'cash'));

                $prev = $teacherRunning[$tid] ?? 0.0;
                $after = round($prev + $share, 2);
                $teacherRunning[$tid] = $after;

                $movements[] = [
                    'id' => 'ml-' . $row->id,
                    'numeric_id' => $row->id,
                    'record_kind' => 'money_ledger',
                    'timestamp_iso' => $occurred->toIso8601String(),
                    'timestamp_cairo' => $occurred->copy()->timezone('Africa/Cairo')->format('Y-m-d H:i:s'),
                    'user_id' => $tid,
                    'user_name' => $row->teacher?->name ?? ('معلم #' . $tid),
                    'user_role' => 'teacher',
                    'user_role_label' => 'معلم',
                    'direction' => $share >= 0 ? '+' : '-',
                    'amount' => abs($share),
                    'balance_before' => $prev,
                    'balance_after' => $after,
                    'source_type' => $row->event_type === 'refund' ? 'refund' : 'teacher_earning',
                    'source_label' => $row->event_type === 'refund' ? self::SOURCE_LABELS['refund'] : self::SOURCE_LABELS['teacher_earning'],
                    'cash_status' => $cs,
                    'cash_status_label' => $this->cashStatusLabel($cs),
                    'category' => null,
                    'category_label' => null,
                    'admin_id' => null,
                    'admin_name' => null,
                    'description' => $row->description ?: ('بيع محتوى — ' . ($row->course?->title ?? '')),
                    'reason' => $row->void_reason ?? null,
                    'reference_id' => $row->id,
                    'reference_label' => 'دفتر #' . $row->id,
                ];
            }

            // Teacher Payouts
            $payoutQuery = TeacherPayout::with('teacher:id,name')->whereIn('status', ['completed', 'paid'])->orderBy('payout_date');
            if ($filterUserId) {
                $payoutQuery->where('teacher_id', $filterUserId);
            }
            foreach ($payoutQuery->get() as $po) {
                $occurred = $po->payout_date ? Carbon::parse($po->payout_date) : ($po->created_at ? Carbon::parse($po->created_at) : Carbon::now());
                $tid = (int) $po->teacher_id;
                $amt = round((float) $po->amount, 2);
                $prev = $teacherRunning[$tid] ?? 0.0;
                $after = max(0.0, round($prev - $amt, 2));
                $teacherRunning[$tid] = $after;

                $movements[] = [
                    'id' => 'po-' . $po->id,
                    'numeric_id' => $po->id,
                    'record_kind' => 'teacher_payout',
                    'timestamp_iso' => $occurred->toIso8601String(),
                    'timestamp_cairo' => $occurred->copy()->timezone('Africa/Cairo')->format('Y-m-d H:i:s'),
                    'user_id' => $tid,
                    'user_name' => $po->teacher?->name ?? ('معلم #' . $tid),
                    'user_role' => 'teacher',
                    'user_role_label' => 'معلم',
                    'direction' => '-',
                    'amount' => $amt,
                    'balance_before' => $prev,
                    'balance_after' => $after,
                    'source_type' => 'teacher_payout',
                    'source_label' => self::SOURCE_LABELS['teacher_payout'],
                    'cash_status' => 'cash',
                    'cash_status_label' => $this->cashStatusLabel('cash'),
                    'category' => null,
                    'category_label' => null,
                    'admin_id' => null,
                    'admin_name' => null,
                    'description' => $po->notes ?: 'صرف مستحقات المعلم',
                    'reason' => $po->notes,
                    'reference_id' => $po->id,
                    'reference_label' => 'دفعة #' . $po->id,
                ];
            }
        }

        // Apply filters
        $filtered = array_filter($movements, function ($m) use (
            $filterDirection,
            $filterSource,
            $filterCashStatus,
            $filterAdminId,
            $filterFrom,
            $filterTo,
            $search
        ) {
            if ($filterDirection && $m['direction'] !== $filterDirection) {
                return false;
            }
            if ($filterSource && $m['source_type'] !== $filterSource) {
                return false;
            }
            if ($filterCashStatus && $m['cash_status'] !== $filterCashStatus) {
                return false;
            }
            if ($filterAdminId && (int) ($m['admin_id'] ?? 0) !== $filterAdminId) {
                return false;
            }
            if ($filterFrom && substr($m['timestamp_cairo'], 0, 10) < $filterFrom) {
                return false;
            }
            if ($filterTo && substr($m['timestamp_cairo'], 0, 10) > $filterTo) {
                return false;
            }
            if ($search !== '') {
                $haystack = mb_strtolower(implode(' ', [
                    $m['user_name'] ?? '',
                    $m['description'] ?? '',
                    $m['reason'] ?? '',
                    $m['admin_name'] ?? '',
                    $m['reference_label'] ?? '',
                    $m['source_label'] ?? '',
                ]));
                if (!str_contains($haystack, mb_strtolower($search))) {
                    return false;
                }
            }
            return true;
        });

        // Sort newest first
        usort($filtered, fn ($a, $b) => strcmp($b['timestamp_iso'], $a['timestamp_iso']));

        return array_values($filtered);
    }

    private function cashStatusLabel(string $status): string
    {
        return match ($status) {
            'cash' => 'نقدي',
            'test' => 'تجريبي',
            'unclassified' => 'غير مصنف (سجل قديم)',
            default => 'غير نقدي (إداري)',
        };
    }

    private function computeWalletIntegrityChecks(): array
    {
        $wallets = Wallet::with('student:id,name')->get();
        $mismatches = [];

        foreach ($wallets as $wallet) {
            $recharges = (float) WalletTransaction::where('wallet_id', $wallet->id)
                ->whereIn('type', ['recharge', 'refund'])
                ->sum('amount');
            $purchases = (float) WalletTransaction::where('wallet_id', $wallet->id)
                ->where('type', 'purchase')
                ->sum('amount');
            $computed = max(0.0, round($recharges - $purchases, 2));
            $stored = round((float) $wallet->balance, 2);

            if (abs($stored - $computed) >= 0.01) {
                $mismatches[] = [
                    'wallet_id' => $wallet->id,
                    'student_id' => $wallet->student_id,
                    'student_name' => $wallet->student?->name ?? ('طالب #' . $wallet->student_id),
                    'stored_balance' => $stored,
                    'computed_balance' => $computed,
                    'difference' => round($stored - $computed, 2),
                ];
            }
        }

        return [
            'total_wallets' => $wallets->count(),
            'mismatch_count' => count($mismatches),
            'mismatches' => $mismatches,
        ];
    }
}
