<?php

namespace App\Console\Commands;

use App\Models\AdminActivityLog;
use App\Models\FinancialAuditLog;
use App\Models\MoneyLedger;
use App\Models\PurchaseCode;
use App\Models\SubscriptionPayment;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use App\Services\FinancialReconciliationService;
use App\Services\MoneyLedgerService;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Proposes (or applies with --apply) classification of legacy financial records created
 * before Finance OS migrations 2026_12_16_000001 and 2026_12_16_000002.
 *
 * Default mode is strictly READ-ONLY (--dry-run). Writing requires explicit --apply.
 */
class ClassifyLegacyFinanceCommand extends Command
{
    protected $signature = 'finance:classify-legacy
        {--dry-run : Preview proposed classifications without modifying the database (default)}
        {--apply : Apply proposed classifications to the database (default is read-only dry-run)}
        {--confirm-cash= : Comma-separated subscription_payments IDs to confirm as offline cash (requires --method; dry-run by default)}
        {--method= : Payment method for --confirm-cash (vodafone_cash or bank_transfer)}
        {--csv= : Export proposed changes to a UTF-8 CSV file path}';

    protected $description = 'Classify legacy subscription_payments, money_ledger, and wallet_transactions, or confirm offline cash subscription payments (dry-run by default; requires --apply to write)';

    /** Allowed payment methods when confirming offline cash via --confirm-cash */
    private const ALLOWED_CONFIRM_CASH_METHODS = ['vodafone_cash', 'bank_transfer'];

    /** Owner-identified legacy test subscription_payments (#5 محمد عي 699 EGP, #6 مستر تيست 20 EGP) */
    private const LEGACY_TEST_SUBSCRIPTION_PAYMENT_IDS = [5, 6];

    /** Owner-identified legacy anomalous/test money_ledger rows (#4, #5, #7, #8) */
    private const LEGACY_TEST_LEDGER_IDS = [4, 5, 7, 8];

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $apply = (bool) $this->option('apply');
        $confirmCashOpt = $this->option('confirm-cash');
        $methodOpt = $this->option('method') !== null ? trim((string) $this->option('method')) : null;
        $csvPath = $this->option('csv');

        if ($dryRun && $apply) {
            $this->error('Cannot combine --dry-run and --apply in the same invocation.');
            return self::FAILURE;
        }

        if ($methodOpt !== null && $confirmCashOpt === null) {
            $this->error('--method can only be used together with --confirm-cash=<payment ids>.');
            return self::FAILURE;
        }

        $isConfirmCashMode = $confirmCashOpt !== null;
        $confirmCashIds = [];

        if ($isConfirmCashMode) {
            if (!in_array($methodOpt, self::ALLOWED_CONFIRM_CASH_METHODS, true)) {
                $this->error('Invalid or missing --method. Allowed values for --confirm-cash are: ' . implode(', ', self::ALLOWED_CONFIRM_CASH_METHODS));
                return self::FAILURE;
            }

            $rawParts = array_filter(array_map('trim', explode(',', (string) $confirmCashOpt)), fn ($v) => $v !== '');
            foreach ($rawParts as $part) {
                if (!ctype_digit($part) || (int) $part <= 0) {
                    $this->error("Invalid payment ID in --confirm-cash: '{$part}'. Provide comma-separated positive integers (e.g. --confirm-cash=1,2,7,9,10).");
                    return self::FAILURE;
                }
                $confirmCashIds[] = (int) $part;
            }
            $confirmCashIds = array_values(array_unique($confirmCashIds));
            if (empty($confirmCashIds)) {
                $this->error('--confirm-cash requires at least one subscription_payments ID.');
                return self::FAILURE;
            }
        }

        $modeLabel = $apply ? 'APPLY MODE (WRITING CHANGES)' : 'DRY-RUN MODE (READ-ONLY — NO DB WRITES)';
        $bannerTitle = $isConfirmCashMode
            ? "KHATWTAK OFFLINE CASH CONFIRMATION (--method={$methodOpt})"
            : 'KHATWTAK LEGACY FINANCE CLASSIFICATION';
        $this->info("=== {$bannerTitle} [{$modeLabel}] ===");

        if ($apply) {
            $missing = $this->detectMissingMigrationColumns($isConfirmCashMode);
            if (!empty($missing)) {
                $this->error('Cannot run --apply before migrations 2026_12_16_000001 & 2026_12_16_000002 are executed. Missing: ' . implode(', ', $missing));
                return self::FAILURE;
            }
        }

        $proposals = [];

        if ($isConfirmCashMode) {
            $hasSubCols = Schema::hasTable('subscription_payments')
                && Schema::hasColumn('subscription_payments', 'payment_method')
                && Schema::hasColumn('subscription_payments', 'is_non_cash')
                && Schema::hasColumn('subscription_payments', 'is_test');

            $foundPayments = SubscriptionPayment::with('subscription.teacher:id,name')
                ->whereIn('id', $confirmCashIds)
                ->orderBy('id')
                ->get()
                ->keyBy('id');

            $missingIds = array_values(array_diff($confirmCashIds, $foundPayments->keys()->map(fn ($id) => (int) $id)->all()));
            if (!empty($missingIds)) {
                $this->error('Unknown subscription_payments ID(s): ' . implode(', ', $missingIds));
                return self::FAILURE;
            }

            foreach ($confirmCashIds as $pid) {
                $pmt = $foundPayments->get($pid);
                $tName = $pmt->subscription?->teacher?->name ?? 'معلم';
                $notes = (string) ($pmt->notes ?? '');
                $curMethod = $hasSubCols ? ($pmt->payment_method ?? null) : null;
                $curNonCash = $hasSubCols ? (bool) ($pmt->is_non_cash ?? false) : false;
                $curTest = $hasSubCols ? (bool) ($pmt->is_test ?? false) : false;

                if ($curTest || in_array($pid, self::LEGACY_TEST_SUBSCRIPTION_PAYMENT_IDS, true) || str_contains(mb_strtolower($tName), 'تيست') || str_contains(mb_strtolower($notes), 'تيست')) {
                    $this->error("Refusing to confirm test subscription_payment #{$pid} ({$tName}) as real cash.");
                    return self::FAILURE;
                }

                if ($curMethod !== $methodOpt || $curNonCash || $curTest) {
                    $proposals[] = [
                        'table' => 'subscription_payments',
                        'record_id' => $pmt->id,
                        'subject' => "{$tName} ({$pmt->amount} EGP)",
                        'current_values' => json_encode([
                            'payment_method' => $curMethod,
                            'is_non_cash' => $curNonCash,
                            'is_test' => $curTest,
                        ], JSON_UNESCAPED_UNICODE),
                        'proposed_values' => json_encode([
                            'payment_method' => $methodOpt,
                            'is_non_cash' => false,
                            'is_test' => false,
                        ], JSON_UNESCAPED_UNICODE),
                        'proposed_array' => [
                            'payment_method' => $methodOpt,
                            'is_non_cash' => false,
                            'is_test' => false,
                        ],
                        'reason' => "Owner confirmed offline cash payment via {$methodOpt}",
                        'audit_action' => 'legacy_confirm_cash',
                    ];
                }
            }
        } else {

        // ---------------------------------------------------------------------
        // 1. subscription_payments
        // ---------------------------------------------------------------------
        $hasSubCols = Schema::hasTable('subscription_payments')
            && Schema::hasColumn('subscription_payments', 'payment_method')
            && Schema::hasColumn('subscription_payments', 'is_non_cash')
            && Schema::hasColumn('subscription_payments', 'is_test');

        if (Schema::hasTable('subscription_payments')) {
            $payments = SubscriptionPayment::with('subscription.teacher:id,name')
                ->orderBy('id')
                ->get();

            foreach ($payments as $pmt) {
                $tName = $pmt->subscription?->teacher?->name ?? 'معلم';
                $notes = (string) ($pmt->notes ?? '');
                $curMethod = $hasSubCols ? ($pmt->payment_method ?? null) : null;
                $curNonCash = $hasSubCols ? (bool) ($pmt->is_non_cash ?? false) : false;
                $curTest = $hasSubCols ? (bool) ($pmt->is_test ?? false) : false;

                $isLegacyTest = in_array((int) $pmt->id, self::LEGACY_TEST_SUBSCRIPTION_PAYMENT_IDS, true)
                    || str_contains(mb_strtolower($tName), 'تيست')
                    || str_contains(mb_strtolower($notes), 'تيست');

                if ($isLegacyTest) {
                    if (!$curTest || !$curNonCash || $curMethod !== 'admin_activation') {
                        $proposals[] = [
                            'table' => 'subscription_payments',
                            'record_id' => $pmt->id,
                            'subject' => "{$tName} ({$pmt->amount} EGP)",
                            'current_values' => json_encode([
                                'payment_method' => $curMethod,
                                'is_non_cash' => $curNonCash,
                                'is_test' => $curTest,
                            ], JSON_UNESCAPED_UNICODE),
                            'proposed_values' => json_encode([
                                'payment_method' => 'admin_activation',
                                'is_non_cash' => true,
                                'is_test' => true,
                            ], JSON_UNESCAPED_UNICODE),
                            'proposed_array' => [
                                'payment_method' => 'admin_activation',
                                'is_non_cash' => true,
                                'is_test' => true,
                            ],
                            'reason' => 'Test/placeholder teacher account subscription activation',
                        ];
                    }
                    continue;
                }

                // Other legacy admin-activated payments with NULL payment_method -> non-cash pending owner offline-cash confirmation
                if ($pmt->admin_id !== null && $curMethod === null && !$curNonCash && !$curTest) {
                    $proposals[] = [
                        'table' => 'subscription_payments',
                        'record_id' => $pmt->id,
                        'subject' => "{$tName} ({$pmt->amount} EGP)",
                        'current_values' => json_encode([
                            'payment_method' => $curMethod,
                            'is_non_cash' => $curNonCash,
                            'is_test' => $curTest,
                        ], JSON_UNESCAPED_UNICODE),
                        'proposed_values' => json_encode([
                            'payment_method' => 'admin_activation',
                            'is_non_cash' => true,
                            'is_test' => false,
                        ], JSON_UNESCAPED_UNICODE),
                        'proposed_array' => [
                            'payment_method' => 'admin_activation',
                            'is_non_cash' => true,
                            'is_test' => false,
                        ],
                        'reason' => 'Admin-activated legacy subscription (is_non_cash=true pending owner confirmation of offline cash)',
                    ];
                }
            }
        }

        // ---------------------------------------------------------------------
        // 2. money_ledger (#4, #5, #7, #8 + linked test subscription_payments #5/#6 ledger rows as is_test + is_void)
        // ---------------------------------------------------------------------
        $hasVoidCols = MoneyLedgerService::hasVoidColumns();
        if (Schema::hasTable('money_ledger')) {
            $ledgerRows = MoneyLedger::with(['teacher:id,name', 'student:id,name'])
                ->where(function ($q) {
                    $q->whereIn('id', self::LEGACY_TEST_LEDGER_IDS)
                        ->orWhere(function ($subQ) {
                            $subQ->where('source_table', 'subscription_payments')
                                ->whereIn('source_id', self::LEGACY_TEST_SUBSCRIPTION_PAYMENT_IDS);
                        });
                })
                ->orderBy('id')
                ->get();

            foreach ($ledgerRows as $row) {
                $curVoid = $hasVoidCols ? (bool) ($row->is_void ?? false) : false;
                $curTest = $hasVoidCols ? (bool) ($row->is_test ?? false) : false;

                if (!$curTest || !$curVoid) {
                    $desc = $row->description ?: $row->event_type;
                    $isLinkedTestSub = $row->source_table === 'subscription_payments'
                        && in_array((int) $row->source_id, self::LEGACY_TEST_SUBSCRIPTION_PAYMENT_IDS, true);
                    $reasonText = $isLinkedTestSub
                        ? "Linked money_ledger row for test subscription_payment #{$row->source_id}"
                        : 'Owner-approved exclusion of legacy test/non-cash anomalous ledger row (#4/#5/#7/#8)';
                    $proposals[] = [
                        'table' => 'money_ledger',
                        'record_id' => $row->id,
                        'subject' => "{$desc} ({$row->amount_paid} EGP)",
                        'current_values' => json_encode([
                            'is_test' => $curTest,
                            'is_void' => $curVoid,
                        ], JSON_UNESCAPED_UNICODE),
                        'proposed_values' => json_encode([
                            'is_test' => true,
                            'is_void' => true,
                            'void_reason' => $isLinkedTestSub
                                ? 'Test teacher subscription activation (excluded per owner approval)'
                                : 'Legacy test/anomalous transaction (classified per owner approval)',
                        ], JSON_UNESCAPED_UNICODE),
                        'proposed_array' => [
                            'is_test' => true,
                            'is_void' => true,
                            'void_reason' => $isLinkedTestSub
                                ? 'Test teacher subscription activation (excluded per owner approval)'
                                : 'Legacy test/anomalous transaction (classified per owner approval)',
                            'voided_at' => Carbon::now(),
                        ],
                        'reason' => $reasonText,
                    ];
                }
            }
        }

        // ---------------------------------------------------------------------
        // 3. wallet_transactions with NULL cash_status (derived from origin)
        // ---------------------------------------------------------------------
        $hasWtxAudit = MoneyLedgerService::hasWalletAuditColumns();
        if (Schema::hasTable('wallet_transactions')) {
            $walletsById = Wallet::with('student:id,name')->get()->keyBy('id');
            $allWtx = WalletTransaction::orderBy('wallet_id')->orderBy('id')->get();
            $codeIds = PurchaseCode::pluck('id')->flip()->all();

            // Admin adjustment logs indexed by student_id for heuristic confirmation
            $adminLogStudents = [];
            if (Schema::hasTable('admin_activity_logs')) {
                foreach (AdminActivityLog::where('action_type', 'like', 'Wallet Adjustment%')->get(['action_type']) as $log) {
                    if (preg_match('/Student ID:\s*(\d+)/', (string) $log->action_type, $m)) {
                        $adminLogStudents[(int) $m[1]] = true;
                    }
                }
            }

            // Track per-wallet FIFO credit pools so purchase rows derive cash vs non_cash accurately
            $walletCreditPool = []; // wallet_id => [ ['status' => 'cash'|'non_cash'|'unclassified', 'rem' => float] ]
            $runningBalance = [];

            foreach ($allWtx as $tx) {
                $wid = (int) $tx->wallet_id;
                $wallet = $walletsById->get($wid);
                $studentId = $wallet?->student_id;
                $studentName = $wallet?->student?->name ?? ('طالب #' . ($studentId ?? '?'));
                $amt = round((float) $tx->amount, 2);
                $desc = (string) ($tx->description ?? '');
                $isCredit = in_array($tx->type, ['recharge', 'refund'], true);

                $prevBal = $runningBalance[$wid] ?? 0.0;
                $nextBal = round($isCredit ? ($prevBal + $amt) : max(0.0, $prevBal - $amt), 2);
                $runningBalance[$wid] = $nextBal;

                $existingCashStatus = $hasWtxAudit ? ($tx->cash_status ?? null) : null;
                $existingSourceType = $hasWtxAudit ? ($tx->source_type ?? null) : null;

                // Determine origin classification
                $derivedSource = $existingSourceType;
                $derivedCash = $existingCashStatus;
                $rationale = '';

                if ($tx->type === 'recharge') {
                    $isCodeOrigin = ($tx->reference_id !== null && isset($codeIds[(int) $tx->reference_id]))
                        || str_contains($desc, 'كود');
                    $isAdminOrigin = str_contains($desc, 'بواسطة المسؤول')
                        || str_contains($desc, 'إضافة رصيد')
                        || ($tx->reference_id === null && $studentId && isset($adminLogStudents[$studentId]));

                    if ($isCodeOrigin) {
                        $derivedSource = $derivedSource ?: 'code_redemption';
                        $derivedCash = $derivedCash ?: 'cash';
                        $rationale = 'Derived from prepaid PurchaseCode redemption';
                    } elseif ($isAdminOrigin) {
                        $derivedSource = $derivedSource ?: 'admin_credit';
                        $derivedCash = $derivedCash ?: 'non_cash';
                        $rationale = 'Derived from manual admin wallet credit';
                    } else {
                        $derivedSource = $derivedSource ?: 'adjustment';
                        $derivedCash = $derivedCash ?: 'unclassified';
                        $rationale = 'Ambiguous legacy recharge — kept unclassified for manual review';
                    }

                    $walletCreditPool[$wid][] = ['status' => $derivedCash, 'rem' => $amt];
                } elseif ($tx->type === 'refund') {
                    $derivedSource = $derivedSource ?: 'refund';
                    $derivedCash = $derivedCash ?: 'unclassified';
                    $rationale = 'Legacy refund — kept unclassified unless linked to original sale';
                    $walletCreditPool[$wid][] = ['status' => $derivedCash, 'rem' => $amt];
                } else {
                    // Purchase / debit
                    $isAdminDebit = str_contains($desc, 'بواسطة المسؤول') || str_contains($desc, 'خصم رصيد');
                    if ($isAdminDebit) {
                        $derivedSource = $derivedSource ?: 'admin_debit';
                        $derivedCash = $derivedCash ?: 'non_cash';
                        $rationale = 'Derived from manual admin wallet debit';
                    } else {
                        if (!$derivedSource) {
                            if (str_contains($desc, 'امتحان')) {
                                $derivedSource = 'exam_purchase';
                            } elseif (str_contains($desc, 'باقة')) {
                                $derivedSource = 'package_purchase';
                            } elseif (str_contains($desc, 'محاضرة')) {
                                $derivedSource = 'lesson_purchase';
                            } else {
                                $derivedSource = 'course_purchase';
                            }
                        }

                        // Consume FIFO credit pool to see whether purchase was funded by cash, non_cash, or mixed
                        $need = $amt;
                        $usedCash = 0.0;
                        $usedNonCash = 0.0;
                        $usedUnclassified = 0.0;
                        if (isset($walletCreditPool[$wid])) {
                            foreach ($walletCreditPool[$wid] as &$bucket) {
                                if ($need <= 0.001) break;
                                if ($bucket['rem'] <= 0.001) continue;
                                $take = min($need, $bucket['rem']);
                                $bucket['rem'] = round($bucket['rem'] - $take, 2);
                                $need = round($need - $take, 2);
                                if ($bucket['status'] === 'cash') {
                                    $usedCash += $take;
                                } elseif ($bucket['status'] === 'non_cash') {
                                    $usedNonCash += $take;
                                } else {
                                    $usedUnclassified += $take;
                                }
                            }
                            unset($bucket);
                        }

                        if (!$derivedCash) {
                            if ($usedCash > 0 && $usedNonCash == 0.0 && $usedUnclassified == 0.0 && $need <= 0.01) {
                                $derivedCash = 'cash';
                                $rationale = 'Purchase funded strictly by code-redemption cash balance (FIFO)';
                            } elseif ($usedNonCash > 0 && $usedCash == 0.0 && $usedUnclassified == 0.0 && $need <= 0.01) {
                                $derivedCash = 'non_cash';
                                $rationale = 'Purchase funded strictly by manual admin wallet credit (FIFO)';
                            } else {
                                $derivedCash = 'unclassified';
                                $rationale = 'Purchase funding is mixed or lacks full credit trail — kept unclassified';
                            }
                        }
                    }
                }

                if ($existingCashStatus === null) {
                    $proposedFields = [
                        'source_type' => $derivedSource,
                        'cash_status' => $derivedCash,
                        'balance_before' => $prevBal,
                        'balance_after' => $nextBal,
                    ];

                    $proposals[] = [
                        'table' => 'wallet_transactions',
                        'record_id' => $tx->id,
                        'subject' => "{$studentName} | {$tx->type} {$amt} EGP",
                        'current_values' => json_encode([
                            'source_type' => $existingSourceType,
                            'cash_status' => $existingCashStatus,
                        ], JSON_UNESCAPED_UNICODE),
                        'proposed_values' => json_encode($proposedFields, JSON_UNESCAPED_UNICODE),
                        'proposed_array' => $proposedFields,
                        'reason' => $rationale,
                    ];
                }
            }
        }
        } // end legacy classification vs --confirm-cash mode

        // Display summary counts
        $byTable = collect($proposals)->groupBy('table')->map->count();
        $this->table(
            ['Table', 'Proposed Row Updates'],
            [
                ['subscription_payments', (int) ($byTable['subscription_payments'] ?? 0)],
                ['money_ledger', (int) ($byTable['money_ledger'] ?? 0)],
                ['wallet_transactions', (int) ($byTable['wallet_transactions'] ?? 0)],
                ['TOTAL', count($proposals)],
            ]
        );

        if (!empty($proposals)) {
            $this->table(
                ['Table', 'ID', 'Record', 'Proposed Changes', 'Reason'],
                array_map(fn ($p) => [
                    $p['table'],
                    $p['record_id'],
                    mb_strimwidth($p['subject'], 0, 42, '…'),
                    mb_strimwidth($p['proposed_values'], 0, 72, '…'),
                    mb_strimwidth($p['reason'], 0, 64, '…'),
                ], $proposals)
            );
        } else {
            $this->info('No legacy unclassified rows require updates.');
        }

        // Export CSV if requested
        if ($csvPath) {
            $dir = dirname($csvPath);
            if (!is_dir($dir)) {
                mkdir($dir, 0755, true);
            }
            $fh = fopen($csvPath, 'w');
            fwrite($fh, "\xEF\xBB\xBF");
            fputcsv($fh, ['table', 'record_id', 'subject', 'current_values', 'proposed_values', 'reason', 'applied']);
            foreach ($proposals as $p) {
                fputcsv($fh, [
                    $p['table'],
                    $p['record_id'],
                    $p['subject'],
                    $p['current_values'],
                    $p['proposed_values'],
                    $p['reason'],
                    $apply ? 'yes' : 'dry_run',
                ]);
            }
            fclose($fh);
            $this->info("Proposed classification CSV exported to: {$csvPath}");
        }

        if (!$apply) {
            $this->comment('Dry-run complete. Re-run with --apply ONLY after running migrations and reviewing the CSV.');
            return self::SUCCESS;
        }

        // Apply inside a single DB transaction + write FinancialAuditLog records
        DB::transaction(function () use ($proposals, $isConfirmCashMode, $methodOpt) {
            $hasAuditTable = Schema::hasTable('financial_audit_logs');
            $hasLedgerFunding = MoneyLedgerService::hasFundingSourceColumn();

            foreach ($proposals as $p) {
                if ($p['table'] === 'subscription_payments') {
                    SubscriptionPayment::where('id', $p['record_id'])->update($p['proposed_array']);

                    // Keep matching money_ledger row aligned when confirming offline cash
                    if ($isConfirmCashMode && Schema::hasTable('money_ledger')) {
                        $ledgerUpdates = ['payment_method' => $methodOpt];
                        if ($hasLedgerFunding) {
                            $ledgerUpdates['funding_source'] = FinancialReconciliationService::FUNDING_CASH_CODE;
                        }
                        MoneyLedger::where('source_table', 'subscription_payments')
                            ->where('source_id', $p['record_id'])
                            ->update($ledgerUpdates);
                    }
                } elseif ($p['table'] === 'money_ledger') {
                    MoneyLedger::where('id', $p['record_id'])->update($p['proposed_array']);
                } elseif ($p['table'] === 'wallet_transactions') {
                    WalletTransaction::where('id', $p['record_id'])->update($p['proposed_array']);
                }

                if ($hasAuditTable) {
                    FinancialAuditLog::create([
                        'admin_id' => null,
                        'admin_name' => 'Artisan CLI (Owner)',
                        'action' => $p['audit_action'] ?? 'legacy_classify',
                        'previous_value' => $p['current_values'],
                        'new_value' => $p['proposed_values'],
                        'reason' => "{$p['table']}#{$p['record_id']} — {$p['reason']}",
                        'ip_address' => 'cli',
                    ]);
                }
            }

            if (!empty($proposals) && Schema::hasTable('admin_activity_logs')) {
                $summaryAction = $isConfirmCashMode
                    ? "Finance CLI confirm-cash ({$methodOpt}): " . count($proposals) . ' subscription_payments updated'
                    : 'Finance CLI classify-legacy: ' . count($proposals) . ' legacy records classified';
                AdminActivityLog::create([
                    'admin_name' => 'Artisan CLI (Owner)',
                    'action_type' => $summaryAction,
                    'deleted_count' => 0,
                    'ip_address' => 'cli',
                ]);
            }
        });

        $this->info('Successfully applied ' . count($proposals) . ' update(s) and recorded audit log entries.');
        return self::SUCCESS;
    }

    private function detectMissingMigrationColumns(bool $subscriptionPaymentsOnly = false): array
    {
        $missing = [];
        if (!Schema::hasColumn('subscription_payments', 'is_non_cash') || !Schema::hasColumn('subscription_payments', 'is_test') || !Schema::hasColumn('subscription_payments', 'payment_method')) {
            $missing[] = 'subscription_payments.(payment_method, is_non_cash, is_test)';
        }
        if (!$subscriptionPaymentsOnly) {
            if (!MoneyLedgerService::hasVoidColumns()) {
                $missing[] = 'money_ledger.(is_void, is_test, void_reason, voided_at)';
            }
            if (!MoneyLedgerService::hasWalletAuditColumns()) {
                $missing[] = 'wallet_transactions.(source_type, cash_status, balance_before, balance_after)';
            }
        }
        return $missing;
    }
}
