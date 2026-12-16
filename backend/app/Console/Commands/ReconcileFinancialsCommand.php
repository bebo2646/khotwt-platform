<?php

namespace App\Console\Commands;

use App\Services\FinancialReconciliationService;
use Illuminate\Console\Command;

class ReconcileFinancialsCommand extends Command
{
    protected $signature = 'finance:reconcile
                            {--csv= : Optional file path to export per-teacher reconciliation & anomalies CSV}
                            {--json : Output full reconciliation payload as JSON}';

    protected $description = 'Read-only financial reconciliation across money_ledger, legacy tables, payouts, funding sources, and anomalies.';

    public function handle(FinancialReconciliationService $service): int
    {
        $report = $service->buildFullReconciliationReport();

        if ($this->option('json')) {
            $this->line(json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        } else {
            $t = $report['totals'];
            $f = $report['funding_breakdown'];

            $this->info('=== KHATWTAK FINANCIAL RECONCILIATION (READ-ONLY) ===');
            $this->table(
                ['Metric', 'Value (EGP / Count)'],
                [
                    ['Content Gross Sales (GMV)', number_format($t['content_gross_sales'], 2) . ' EGP'],
                    ['Teachers Share Total (money_ledger)', number_format($t['teachers_share_total'], 2) . ' EGP'],
                    ['Platform Commission Total (money_ledger)', number_format($t['platform_commission_total'], 2) . ' EGP'],
                    ['Identity Check (Sales - Teacher - Platform)', number_format($t['identity_difference'], 2) . ' EGP (' . ($t['identity_holds'] ? 'OK' : 'MISMATCH') . ')'],
                    ['Teacher Subscription Revenue', number_format($t['subscription_revenue_total'], 2) . ' EGP'],
                    ['Platform Total Income (Commissions + Subscriptions)', number_format($t['platform_total_income'], 2) . ' EGP'],
                    ['Completed Teacher Payouts', number_format($t['completed_payouts_total'], 2) . ' EGP'],
                    ['Pending Teacher Payouts', number_format($t['pending_teacher_payouts_total'], 2) . ' EGP'],
                    ['Unassigned Teacher Sales (teacher_id IS NULL)', number_format($t['unassigned_teacher_total'], 2) . ' EGP'],
                    ['Zero-Value (0 EGP) Historical Ledger Rows', (string) $t['zero_value_ledger_rows_count']],
                ]
            );

            $this->info('=== FUNDING SOURCE BREAKDOWN (CASH vs NON-CASH) ===');
            $this->table(
                ['Funding Source', 'Amount (EGP)', 'Count'],
                [
                    ['Cash / Purchase Codes', number_format($f['cash_revenue'], 2), (string) $f['cash_sales_count']],
                    ['Non-Cash (Manual Admin Wallet Credit)', number_format($f['non_cash_admin_credit_revenue'], 2), (string) $f['non_cash_sales_count']],
                    ['Unknown / Mixed Residual', number_format($f['unknown_funding_revenue'], 2), (string) $f['mixed_sales_count']],
                    ['Free Enrollments (0 EGP)', '0.00', (string) $f['free_enrollments_count']],
                ]
            );

            $this->info('=== PER-TEACHER RECONCILIATION ===');
            $this->table(
                ['ID', 'Teacher', 'Plan', 'Exp %', 'Gross Sales', 'Teacher Share', 'Platform Share', 'Paid Out', 'Pending Dues', 'Legacy TE', 'Diff (Ledger-TE)', 'Paid#', 'Free#'],
                array_map(fn ($r) => [
                    $r['teacher_id'],
                    $r['teacher_name'],
                    $r['plan_name'] . ' (' . $r['plan_billing_type'] . ')',
                    number_format($r['expected_commission_rate'], 1) . '%',
                    number_format($r['ledger_gross_sales'], 2),
                    number_format($r['ledger_teacher_share'], 2),
                    number_format($r['ledger_platform_share'], 2),
                    number_format($r['completed_payouts'], 2),
                    number_format($r['pending_dues'], 2),
                    number_format($r['legacy_teacher_earnings'], 2),
                    number_format($r['diff_ledger_vs_legacy_teacher_earnings'], 2),
                    $r['paid_sales_count'],
                    $r['free_enrollments_count'],
                ], $report['teachers'])
            );

            if (!empty($report['anomalies'])) {
                $this->warn('=== DETECTED ANOMALIES (' . count($report['anomalies']) . ') ===');
                $this->table(
                    ['Type', 'Ledger #', 'Amount', 'Platform Share', 'Details'],
                    array_map(fn ($a) => [
                        $a['type'],
                        $a['ledger_id'],
                        number_format($a['amount_paid'], 2),
                        number_format($a['platform_share'] ?? ($a['recorded_platform_share'] ?? 0), 2),
                        ($a['teacher_name'] ?? 'UNASSIGNED') . ' — ' . ($a['description'] ?? ''),
                    ], $report['anomalies'])
                );
            }
        }

        $csvPath = $this->option('csv');
        if (!empty($csvPath)) {
            $dir = dirname($csvPath);
            if (!is_dir($dir)) {
                mkdir($dir, 0775, true);
            }

            $fh = fopen($csvPath, 'w');
            // UTF-8 BOM for Excel Arabic compatibility
            fwrite($fh, "\xEF\xBB\xBF");
            fputcsv($fh, [
                'row_type',
                'teacher_id',
                'teacher_name',
                'plan',
                'expected_commission_pct',
                'ledger_gross_sales',
                'ledger_teacher_share',
                'ledger_platform_share',
                'completed_payouts',
                'pending_dues',
                'legacy_teacher_earnings',
                'diff_ledger_vs_legacy_te',
                'paid_sales_count',
                'free_enrollments_count',
                'notes',
            ]);

            foreach ($report['teachers'] as $r) {
                fputcsv($fh, [
                    'teacher',
                    $r['teacher_id'],
                    $r['teacher_name'],
                    $r['plan_name'] . ' (' . $r['plan_billing_type'] . ')',
                    $r['expected_commission_rate'],
                    $r['ledger_gross_sales'],
                    $r['ledger_teacher_share'],
                    $r['ledger_platform_share'],
                    $r['completed_payouts'],
                    $r['pending_dues'],
                    $r['legacy_teacher_earnings'],
                    $r['diff_ledger_vs_legacy_teacher_earnings'],
                    $r['paid_sales_count'],
                    $r['free_enrollments_count'],
                    '',
                ]);
            }

            foreach ($report['anomalies'] as $a) {
                fputcsv($fh, [
                    'anomaly:' . $a['type'],
                    $a['teacher_id'] ?? '',
                    $a['teacher_name'] ?? 'UNASSIGNED',
                    '',
                    $a['expected_plan_rate'] ?? '',
                    $a['amount_paid'] ?? '',
                    '',
                    $a['platform_share'] ?? ($a['recorded_platform_share'] ?? ''),
                    '',
                    '',
                    '',
                    '',
                    '',
                    '',
                    'ledger#' . $a['ledger_id'] . ' ' . ($a['description'] ?? ''),
                ]);
            }

            fclose($fh);
            $this->info("Reconciliation CSV exported to: {$csvPath}");
        }

        return self::SUCCESS;
    }
}
