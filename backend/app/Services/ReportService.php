<?php

namespace App\Services;

use App\Models\MoneyLedger;
use Illuminate\Support\Facades\DB;

class ReportService
{
    /**
     * Compile general sales and revenue reports strictly from money_ledger.
     *
     * - Separates paid invoices (amount_paid_piasters != 0) from historical zero-value free enrollments.
     * - Classifies every invoice by funding source (cash_code vs admin_credit vs mixed vs free).
     * - Supports excluding non-cash (manual admin wallet credit) sales when $excludeNonCash is true.
     */
    public function getAdminSalesReport(
        ?string $range = 'all',
        ?string $startDate = null,
        ?string $endDate = null,
        bool $excludeNonCash = false
    ): array {
        $baseQuery = MoneyLedger::whereIn('event_type', MoneyLedgerService::CONTENT_EVENT_TYPES);
        MoneyLedgerService::applyPeriodFilter($baseQuery, $range, $startDate, $endDate);

        $allRows = (clone $baseQuery)
            ->with(['student:id,name', 'teacher:id,name', 'course:id,title', 'exam:id,title'])
            ->orderByDesc('occurred_at')
            ->orderByDesc('id')
            ->get();

        // Analyze funding sources using chronological student wallet history across all content rows
        // (need full history for accurate FIFO wallet credit attribution, then project onto $allRows)
        $reconciliation = new FinancialReconciliationService();
        $fullContentRows = MoneyLedger::whereIn('event_type', MoneyLedgerService::CONTENT_EVENT_TYPES)
            ->orderBy('occurred_at')
            ->orderBy('id')
            ->get();
        $fullFunding = $reconciliation->analyzeFundingSources($fullContentRows);
        $rowFundingMap = $fullFunding['row_funding'];

        // Build period-scoped funding summary & separate free (0 EGP) rows from paid invoices
        $paidRows = collect();
        $freeRows = collect();

        $periodCashP = 0;
        $periodNonCashP = 0;
        $periodUnknownP = 0;
        $periodVoidTestP = 0;
        $periodCashCount = 0;
        $periodNonCashCount = 0;
        $periodMixedCount = 0;
        $periodUnknownCount = 0;
        $periodVoidTestCount = 0;

        foreach ($allRows as $row) {
            $meta = $rowFundingMap[$row->id] ?? [
                'funding_source' => ((int) $row->amount_paid_piasters === 0)
                    ? FinancialReconciliationService::FUNDING_FREE
                    : FinancialReconciliationService::FUNDING_UNKNOWN,
                'funding_label' => ((int) $row->amount_paid_piasters === 0)
                    ? 'تسجيل مجاني (0 ج.م)'
                    : 'غير مصنف (سجل قديم)',
                'cash_piasters' => 0,
                'non_cash_piasters' => 0,
                'unknown_piasters' => (int) $row->amount_paid_piasters,
                'is_non_cash' => false,
                'is_unclassified' => ((int) $row->amount_paid_piasters !== 0),
                'is_free' => ((int) $row->amount_paid_piasters === 0),
                'is_void' => (bool) ($row->is_void ?? false),
                'is_test' => (bool) ($row->is_test ?? false),
            ];

            if ($meta['is_free'] || (int) $row->amount_paid_piasters === 0) {
                $freeRows->push([$row, $meta]);
                continue;
            }

            $isVoidOrTest = !empty($meta['is_void']) || !empty($meta['is_test']) || (bool) ($row->is_void ?? false) || (bool) ($row->is_test ?? false);
            if ($isVoidOrTest) {
                $periodVoidTestP += (int) $row->amount_paid_piasters;
                $periodVoidTestCount++;
                // Voided/test rows stay visible & clearly labeled in the default report list,
                // excluded from exclude_non_cash cash-only view and ALWAYS excluded from revenue/earnings totals.
                if (!$excludeNonCash) {
                    $paidRows->push([$row, $meta]);
                }
                continue;
            }

            $periodCashP += (int) ($meta['cash_piasters'] ?? 0);
            $periodNonCashP += (int) ($meta['non_cash_piasters'] ?? 0);
            $periodUnknownP += (int) ($meta['unknown_piasters'] ?? 0);

            if ($meta['funding_source'] === FinancialReconciliationService::FUNDING_CASH_CODE) {
                $periodCashCount++;
            } elseif ($meta['funding_source'] === FinancialReconciliationService::FUNDING_ADMIN_CREDIT) {
                $periodNonCashCount++;
            } elseif ($meta['funding_source'] === FinancialReconciliationService::FUNDING_MIXED) {
                $periodMixedCount++;
            } elseif ($meta['funding_source'] === FinancialReconciliationService::FUNDING_UNKNOWN) {
                $periodUnknownCount++;
            }

            if ($excludeNonCash && ($meta['is_non_cash'] || !empty($meta['is_unclassified']) || $meta['funding_source'] === FinancialReconciliationService::FUNDING_UNKNOWN)) {
                continue;
            }

            $paidRows->push([$row, $meta]);
        }

        $formatRow = function (MoneyLedger $row, array $meta): array {
            $isVoid = (bool) ($row->is_void ?? $meta['is_void'] ?? false);
            $isTest = (bool) ($row->is_test ?? $meta['is_test'] ?? false);
            $isUnclassified = (bool) ($meta['is_unclassified'] ?? ($meta['funding_source'] === FinancialReconciliationService::FUNDING_UNKNOWN));
            return [
                'id' => $row->id,
                'event_type' => $row->event_type,
                'amount' => (float) $row->amount_paid,
                'amount_paid' => (float) $row->amount_paid,
                'teacher_share' => (float) $row->teacher_share,
                'platform_share' => (float) $row->platform_share,
                'commission_rate' => (float) $row->commission_rate,
                'description' => $meta['is_free']
                    ? ('تسجيل مجاني: ' . ($row->course?->title ?? 'كورس مجاني') . ' (0 ج.م)')
                    : ($row->description ?: $row->event_type),
                'payment_method' => $row->payment_method,
                'funding_source' => $meta['funding_source'],
                'funding_label' => $meta['funding_label'],
                'is_non_cash' => (bool) $meta['is_non_cash'],
                'is_unclassified' => $isUnclassified,
                'is_void' => $isVoid,
                'is_test' => $isTest,
                'void_reason' => $row->void_reason ?? null,
                'is_free' => (bool) $meta['is_free'],
                'cash_amount' => round(((int) ($meta['cash_piasters'] ?? 0)) / 100, 2),
                'non_cash_amount' => round(((int) ($meta['non_cash_piasters'] ?? 0)) / 100, 2),
                'created_at' => $row->occurred_at ? $row->occurred_at->toDateTimeString() : $row->created_at?->toDateTimeString(),
                'wallet' => [
                    'student' => [
                        'name' => $row->student?->name ?? 'طالب غير محدد',
                    ],
                ],
                'teacher_name' => $row->teacher?->name ?? 'المنصة',
            ];
        };

        $sales = $paidRows->map(fn ($pair) => $formatRow($pair[0], $pair[1]))->values();
        $freeEnrollments = $freeRows->map(fn ($pair) => $formatRow($pair[0], $pair[1]))->values();

        // Compute totals strictly in integer piasters from active (non-void, non-test) rows
        $paidP = 0;
        $teacherP = 0;
        $platformP = 0;
        $activePaidCount = 0;
        $monthlyBuckets = [];

        foreach ($paidRows as [$row, $meta]) {
            if (!empty($meta['is_void']) || !empty($meta['is_test']) || (bool) ($row->is_void ?? false) || (bool) ($row->is_test ?? false)) {
                continue;
            }
            $activePaidCount++;
            $paidP += (int) $row->amount_paid_piasters;
            $teacherP += (int) $row->teacher_share_piasters;
            $platformP += (int) $row->platform_share_piasters;

            $monthKey = $row->occurred_at
                ? $row->occurred_at->copy()->timezone('Africa/Cairo')->format('Y-m')
                : now('Africa/Cairo')->format('Y-m');
            $monthlyBuckets[$monthKey] = ($monthlyBuckets[$monthKey] ?? 0) + (int) $row->amount_paid_piasters;
        }

        krsort($monthlyBuckets);
        $monthlySales = collect($monthlyBuckets)->map(fn ($piasters, $month) => [
            'month' => $month,
            'total' => round($piasters / 100, 2),
        ])->values();

        $totalRevenue = round($paidP / 100, 2);
        $teacherShareTotal = round($teacherP / 100, 2);
        $platformShareTotal = round($platformP / 100, 2);

        return [
            'sales' => $sales,
            'free_enrollments' => $freeEnrollments,
            'monthlySales' => $monthlySales,
            'total_revenue' => $totalRevenue,
            'teacher_share_total' => $teacherShareTotal,
            'platform_share_total' => $platformShareTotal,
            'paid_sales_count' => $activePaidCount,
            'void_test_count' => $periodVoidTestCount,
            'free_enrollments_count' => $freeEnrollments->count(),
            'exclude_non_cash' => $excludeNonCash,
            'funding_summary' => [
                'total_paid_revenue' => round(($periodCashP + $periodNonCashP + $periodUnknownP) / 100, 2),
                'cash_revenue' => round($periodCashP / 100, 2),
                'non_cash_admin_credit_revenue' => round($periodNonCashP / 100, 2),
                'unknown_funding_revenue' => round($periodUnknownP / 100, 2),
                'unclassified_revenue' => round($periodUnknownP / 100, 2),
                'void_test_revenue' => round($periodVoidTestP / 100, 2),
                'paid_sales_count' => $periodCashCount + $periodNonCashCount + $periodMixedCount + $periodUnknownCount,
                'free_enrollments_count' => $freeEnrollments->count(),
                'cash_sales_count' => $periodCashCount,
                'non_cash_sales_count' => $periodNonCashCount,
                'mixed_sales_count' => $periodMixedCount,
                'unclassified_sales_count' => $periodUnknownCount,
                'void_test_count' => $periodVoidTestCount,
            ],
            'row_funding_map' => $rowFundingMap,
        ];
    }

    /**
     * Compile teacher financial share report strictly from money_ledger (no hardcoded commission %).
     */
    public function getTeacherRevenueReport(
        int $teacherId,
        ?string $range = 'all',
        ?string $startDate = null,
        ?string $endDate = null,
        bool $excludeNonCash = false,
        ?array $precomputedRowFunding = null
    ): array {
        $query = MoneyLedger::where('teacher_id', $teacherId)
            ->whereIn('event_type', MoneyLedgerService::CONTENT_EVENT_TYPES);
        MoneyLedgerService::applyPeriodFilter($query, $range, $startDate, $endDate);

        $rows = (clone $query)
            ->with(['student:id,name', 'course:id,title', 'exam:id,title'])
            ->orderByDesc('occurred_at')
            ->orderByDesc('id')
            ->get();

        $rowFunding = $precomputedRowFunding;
        if ($rowFunding === null && $excludeNonCash) {
            $reconciliation = new FinancialReconciliationService();
            $allTeacherRows = MoneyLedger::where('teacher_id', $teacherId)
                ->whereIn('event_type', MoneyLedgerService::CONTENT_EVENT_TYPES)
                ->orderBy('occurred_at')
                ->orderBy('id')
                ->get();
            $rowFunding = $reconciliation->analyzeFundingSources($allTeacherRows)['row_funding'];
        }

        $grossPiasters = 0;
        $refundPiasters = 0;
        $teacherSharePiasters = 0;
        $platformSharePiasters = 0;
        $paidSalesCount = 0;
        $freeEnrollmentsCount = 0;
        $filteredRows = collect();

        foreach ($rows as $row) {
            $amtP = (int) $row->amount_paid_piasters;
            if ($amtP === 0) {
                $freeEnrollmentsCount++;
                continue;
            }

            if ((bool) ($row->is_void ?? false) || (bool) ($row->is_test ?? false)) {
                continue;
            }

            if ($excludeNonCash && isset($rowFunding[$row->id]) && (!empty($rowFunding[$row->id]['is_non_cash']) || !empty($rowFunding[$row->id]['is_unclassified']))) {
                continue;
            }

            $filteredRows->push($row);
            if ($row->event_type === 'refund' || $amtP < 0) {
                $refundPiasters += abs($amtP);
            } else {
                $grossPiasters += $amtP;
                $paidSalesCount++;
            }
            $teacherSharePiasters += (int) $row->teacher_share_piasters;
            $platformSharePiasters += (int) $row->platform_share_piasters;
        }

        $netPiasters = $grossPiasters - $refundPiasters;

        $transactions = $filteredRows->map(function (MoneyLedger $row) use ($rowFunding) {
            $meta = $rowFunding[$row->id] ?? null;
            return [
                'id' => $row->id,
                'event_type' => $row->event_type,
                'amount' => (float) $row->amount_paid,
                'teacher_share' => (float) $row->teacher_share,
                'platform_share' => (float) $row->platform_share,
                'commission_rate' => (float) $row->commission_rate,
                'funding_source' => $meta['funding_source'] ?? null,
                'funding_label' => $meta['funding_label'] ?? null,
                'is_non_cash' => (bool) ($meta['is_non_cash'] ?? false),
                'description' => $row->description ?: $row->event_type,
                'created_at' => $row->occurred_at ? $row->occurred_at->toDateTimeString() : $row->created_at?->toDateTimeString(),
                'wallet' => [
                    'student' => [
                        'name' => $row->student?->name ?? 'طالب',
                    ],
                ],
            ];
        })->values();

        return [
            'gross_revenue' => round($grossPiasters / 100, 2),
            'refunded_revenue' => round($refundPiasters / 100, 2),
            'net_revenue' => round($netPiasters / 100, 2),
            'teacher_share' => round($teacherSharePiasters / 100, 2),
            'system_share' => round($platformSharePiasters / 100, 2),
            'platform_share' => round($platformSharePiasters / 100, 2),
            'paid_sales_count' => $paidSalesCount,
            'free_enrollments_count' => $freeEnrollmentsCount,
            'transactions' => $transactions,
        ];
    }
}
