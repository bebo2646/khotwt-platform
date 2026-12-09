<?php

namespace App\Services;

use App\Models\MoneyLedger;
use Illuminate\Support\Facades\DB;

class ReportService
{
    /**
     * Compile general sales and revenue reports strictly from money_ledger.
     */
    public function getAdminSalesReport(?string $range = 'all', ?string $startDate = null, ?string $endDate = null): array
    {
        $baseQuery = MoneyLedger::whereIn('event_type', MoneyLedgerService::CONTENT_EVENT_TYPES);
        MoneyLedgerService::applyPeriodFilter($baseQuery, $range, $startDate, $endDate);

        $rows = (clone $baseQuery)
            ->with(['student:id,name', 'teacher:id,name', 'course:id,title', 'exam:id,title'])
            ->orderByDesc('occurred_at')
            ->get();

        $sales = $rows->map(function (MoneyLedger $row) {
            return [
                'id' => $row->id,
                'event_type' => $row->event_type,
                'amount' => (float) $row->amount_paid,
                'amount_paid' => (float) $row->amount_paid,
                'teacher_share' => (float) $row->teacher_share,
                'platform_share' => (float) $row->platform_share,
                'description' => $row->description ?: $row->event_type,
                'payment_method' => $row->payment_method,
                'created_at' => $row->occurred_at ? $row->occurred_at->toDateTimeString() : $row->created_at?->toDateTimeString(),
                'wallet' => [
                    'student' => [
                        'name' => $row->student?->name ?? 'طالب غير محدد',
                    ],
                ],
                'teacher_name' => $row->teacher?->name ?? 'المنصة',
            ];
        })->values();

        $driver = DB::connection()->getDriverName();
        $monthExpr = $driver === 'pgsql'
            ? "TO_CHAR(occurred_at, 'YYYY-MM')"
            : "DATE_FORMAT(occurred_at, '%Y-%m')";

        $monthlySales = (clone $baseQuery)
            ->select(
                DB::raw('COALESCE(SUM(amount_paid), 0) as total'),
                DB::raw("{$monthExpr} as month")
            )
            ->groupBy('month')
            ->orderBy('month', 'desc')
            ->get();

        $totals = (clone $baseQuery)->selectRaw('
            COALESCE(SUM(amount_paid_piasters), 0) as paid_p,
            COALESCE(SUM(teacher_share_piasters), 0) as teacher_p,
            COALESCE(SUM(platform_share_piasters), 0) as platform_p
        ')->first();

        $totalRevenue = round(((int) ($totals->paid_p ?? 0)) / 100, 2);
        $teacherShareTotal = round(((int) ($totals->teacher_p ?? 0)) / 100, 2);
        $platformShareTotal = round(((int) ($totals->platform_p ?? 0)) / 100, 2);

        return [
            'sales' => $sales,
            'monthlySales' => $monthlySales,
            'total_revenue' => $totalRevenue,
            'teacher_share_total' => $teacherShareTotal,
            'platform_share_total' => $platformShareTotal,
        ];
    }

    /**
     * Compile teacher financial share report strictly from money_ledger (no hardcoded commission %).
     */
    public function getTeacherRevenueReport(int $teacherId, ?string $range = 'all', ?string $startDate = null, ?string $endDate = null): array
    {
        $query = MoneyLedger::where('teacher_id', $teacherId)
            ->whereIn('event_type', MoneyLedgerService::CONTENT_EVENT_TYPES);
        MoneyLedgerService::applyPeriodFilter($query, $range, $startDate, $endDate);

        $rows = (clone $query)
            ->with(['student:id,name', 'course:id,title', 'exam:id,title'])
            ->orderByDesc('occurred_at')
            ->get();

        $grossPiasters = 0;
        $refundPiasters = 0;
        $teacherSharePiasters = 0;
        $platformSharePiasters = 0;

        foreach ($rows as $row) {
            if ($row->event_type === 'refund' || $row->amount_paid_piasters < 0) {
                $refundPiasters += abs((int) $row->amount_paid_piasters);
            } else {
                $grossPiasters += (int) $row->amount_paid_piasters;
            }
            $teacherSharePiasters += (int) $row->teacher_share_piasters;
            $platformSharePiasters += (int) $row->platform_share_piasters;
        }

        $netPiasters = $grossPiasters - $refundPiasters;

        $transactions = $rows->map(function (MoneyLedger $row) {
            return [
                'id' => $row->id,
                'event_type' => $row->event_type,
                'amount' => (float) $row->amount_paid,
                'teacher_share' => (float) $row->teacher_share,
                'platform_share' => (float) $row->platform_share,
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
            'transactions' => $transactions,
        ];
    }
}
