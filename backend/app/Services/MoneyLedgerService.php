<?php

namespace App\Services;

use App\Models\MoneyLedger;
use App\Models\PlatformSetting;
use App\Models\TeacherSubscription;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

class MoneyLedgerService
{
    public const CONTENT_EVENT_TYPES = [
        'course_sale',
        'package_sale',
        'lesson_sale',
        'exam_sale',
        'student_code_redemption',
        'refund',
    ];

    /**
     * Format piasters (integer) into standard EGP string:
     * Western digits, comma separator, whole without decimals (1,300 ج.م), fractional with 2 decimals (649.95 ج.م).
     */
    public static function formatPiasters(int $piasters): string
    {
        $isNegative = $piasters < 0;
        $abs = abs($piasters);
        $egp = $abs / 100;
        $isWhole = ($abs % 100) === 0;
        $numStr = number_format($egp, $isWhole ? 0 : 2, '.', ',');
        return ($isNegative ? '-' : '') . $numStr . ' ج.م';
    }

    /**
     * Resolve effective platform commission percentage from platform_settings (never hardcoded in UI).
     * If a teacher is on a revenue_sharing plan with an explicit plan commission_percentage, use that;
     * otherwise use platform_settings.platform_commission_percentage.
     */
    public static function resolveCommissionRate(?int $teacherId = null): float
    {
        if ($teacherId) {
            $sub = TeacherSubscription::where('teacher_id', $teacherId)->with('plan')->first();
            if ($sub && $sub->plan && $sub->plan->billing_type === 'revenue_sharing' && $sub->plan->commission_percentage !== null) {
                return max(0.0, min(100.0, (float) $sub->plan->commission_percentage));
            }
        }

        $settings = PlatformSetting::first();
        return $settings ? max(0.0, min(100.0, (float) ($settings->platform_commission_percentage ?? 0.0))) : 0.0;
    }

    /**
     * Record a money event in money_ledger strictly from amount_paid in integer piasters.
     * Guarantees teacher_share + platform_share === amount_paid.
     */
    public static function recordEvent(array $data): MoneyLedger
    {
        $amountPiasters = isset($data['amount_paid_piasters'])
            ? (int) $data['amount_paid_piasters']
            : (int) round(((float) ($data['amount_paid'] ?? 0)) * 100);

        $teacherId = $data['teacher_id'] ?? null;
        $eventType = $data['event_type'];

        if (isset($data['teacher_share_piasters']) && isset($data['platform_share_piasters'])) {
            $teacherPiasters = (int) $data['teacher_share_piasters'];
            $platformPiasters = (int) $data['platform_share_piasters'];
            if ($teacherPiasters + $platformPiasters !== $amountPiasters) {
                $teacherPiasters = $amountPiasters - $platformPiasters;
            }
            $commissionRate = $amountPiasters !== 0
                ? round(($platformPiasters / $amountPiasters) * 100, 2)
                : 0.0;
        } elseif ($eventType === 'subscription_payment' || empty($teacherId)) {
            $teacherPiasters = 0;
            $platformPiasters = $amountPiasters;
            $commissionRate = 100.0;
        } else {
            $commissionRate = isset($data['commission_rate'])
                ? max(0.0, min(100.0, (float) $data['commission_rate']))
                : self::resolveCommissionRate($teacherId);
            $platformPiasters = (int) round($amountPiasters * ($commissionRate / 100));
            $teacherPiasters = $amountPiasters - $platformPiasters;
        }

        $attributes = [
            'event_type' => $eventType,
            'amount_paid_piasters' => $amountPiasters,
            'teacher_share_piasters' => $teacherPiasters,
            'platform_share_piasters' => $platformPiasters,
            'amount_paid' => number_format($amountPiasters / 100, 2, '.', ''),
            'teacher_share' => number_format($teacherPiasters / 100, 2, '.', ''),
            'platform_share' => number_format($platformPiasters / 100, 2, '.', ''),
            'commission_rate' => $commissionRate,
            'teacher_id' => $teacherId,
            'student_id' => $data['student_id'] ?? null,
            'course_id' => $data['course_id'] ?? null,
            'package_id' => $data['package_id'] ?? null,
            'lesson_id' => $data['lesson_id'] ?? null,
            'exam_id' => $data['exam_id'] ?? null,
            'purchase_code_id' => $data['purchase_code_id'] ?? null,
            'subscription_payment_id' => $data['subscription_payment_id'] ?? null,
            'subscription_invoice_id' => $data['subscription_invoice_id'] ?? null,
            'payment_method' => $data['payment_method'] ?? null,
            'source_table' => $data['source_table'] ?? null,
            'source_id' => $data['source_id'] ?? null,
            'idempotency_key' => $data['idempotency_key'] ?? null,
            'description' => $data['description'] ?? null,
            'occurred_at' => $data['occurred_at'] ?? now(),
        ];

        // Idempotent lookup by idempotency_key or (source_table, source_id)
        if (!empty($attributes['idempotency_key'])) {
            $existing = MoneyLedger::where('idempotency_key', $attributes['idempotency_key'])->first();
            if ($existing) {
                return $existing;
            }
        }
        if (!empty($attributes['source_table']) && !empty($attributes['source_id'])) {
            $existing = MoneyLedger::where('source_table', $attributes['source_table'])
                ->where('source_id', $attributes['source_id'])
                ->first();
            if ($existing) {
                return $existing;
            }
        }

        return MoneyLedger::create($attributes);
    }

    /**
     * Apply period/date filter to a MoneyLedger query.
     * Supports: today, yesterday, last_7_days, last_30_days, this_month/month, last_month, this_year/year, all, custom.
     */
    public static function applyPeriodFilter(Builder $query, ?string $range, ?string $startDate = null, ?string $endDate = null, string $column = 'money_ledger.occurred_at'): Builder
    {
        $normalized = strtolower(trim((string) ($range ?? 'all')));

        switch ($normalized) {
            case 'today':
                $query->whereDate($column, Carbon::today());
                break;
            case 'yesterday':
                $query->whereDate($column, Carbon::yesterday());
                break;
            case 'last_7_days':
            case 'week':
            case 'this_week':
                $query->where($column, '>=', Carbon::now()->subDays(7)->startOfDay());
                break;
            case 'last_30_days':
                $query->where($column, '>=', Carbon::now()->subDays(30)->startOfDay());
                break;
            case 'this_month':
            case 'month':
                $query->whereMonth($column, Carbon::now()->month)
                      ->whereYear($column, Carbon::now()->year);
                break;
            case 'last_month':
                $lastMonth = Carbon::now()->subMonth();
                $query->whereMonth($column, $lastMonth->month)
                      ->whereYear($column, $lastMonth->year);
                break;
            case 'this_year':
            case 'year':
                $query->whereYear($column, Carbon::now()->year);
                break;
            case 'custom':
                if ($startDate) {
                    $query->whereDate($column, '>=', Carbon::parse($startDate));
                }
                if ($endDate) {
                    $query->whereDate($column, '<=', Carbon::parse($endDate));
                }
                break;
            case 'all':
            case 'all_time':
            default:
                if ($startDate) {
                    $query->whereDate($column, '>=', Carbon::parse($startDate));
                }
                if ($endDate) {
                    $query->whereDate($column, '<=', Carbon::parse($endDate));
                }
                break;
        }

        return $query;
    }

    /**
     * Apply standard admin filters to a MoneyLedger query.
     */
    public static function applyFilters(Builder $query, Request $request): Builder
    {
        if ($request->filled('teacher_id')) {
            $query->where('money_ledger.teacher_id', $request->query('teacher_id'));
        }
        if ($request->filled('student_id')) {
            $query->where('money_ledger.student_id', $request->query('student_id'));
        }
        if ($request->filled('course_id')) {
            $query->where('money_ledger.course_id', $request->query('course_id'));
        }
        if ($request->filled('package_id')) {
            $query->where('money_ledger.package_id', $request->query('package_id'));
        }
        if ($request->filled('payment_method')) {
            $query->where('money_ledger.payment_method', $request->query('payment_method'));
        }
        if ($request->filled('purchase_type')) {
            $type = $request->query('purchase_type');
            if ($type === 'code') {
                $query->where('money_ledger.event_type', 'student_code_redemption');
            } elseif ($type === 'direct') {
                $query->where('money_ledger.event_type', '!=', 'student_code_redemption');
            }
        }
        if ($request->filled('product_type')) {
            $type = $request->query('product_type');
            if ($type === 'course') {
                $query->where('money_ledger.event_type', 'course_sale');
            } elseif ($type === 'exam') {
                $query->where('money_ledger.event_type', 'exam_sale');
            } elseif ($type === 'lesson') {
                $query->where('money_ledger.event_type', 'lesson_sale');
            } elseif ($type === 'code') {
                $query->where('money_ledger.event_type', 'student_code_redemption');
            } elseif ($type === 'subscription') {
                $query->where('money_ledger.event_type', 'subscription_payment');
            } elseif (in_array($type, ['bundle', 'month', 'revision'], true)) {
                $query->where('money_ledger.event_type', 'package_sale');
            }
        }
        if ($request->filled('min_price')) {
            $query->where('money_ledger.amount_paid', '>=', (float) $request->query('min_price'));
        }
        if ($request->filled('max_price')) {
            $query->where('money_ledger.amount_paid', '<=', (float) $request->query('max_price'));
        }
        if ($request->filled('grade') || $request->filled('subject')) {
            $query->join('courses', 'money_ledger.course_id', '=', 'courses.id');
            if ($request->filled('grade')) {
                $query->where('courses.grade', $request->query('grade'));
            }
            if ($request->filled('subject')) {
                $query->where('courses.subject', $request->query('subject'));
            }
            $query->select('money_ledger.*');
        }

        return $query;
    }
}
