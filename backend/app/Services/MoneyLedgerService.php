<?php

namespace App\Services;

use App\Models\Course;
use App\Models\MoneyLedger;
use App\Models\PlatformSetting;
use App\Models\TeacherResourceOverride;
use App\Models\TeacherSubscription;
use App\Models\WalletTransaction;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

class MoneyLedgerService
{
    private static ?bool $hasFundingSourceColumn = null;
    private static ?bool $hasVoidColumns = null;
    private static ?bool $hasOverrideCommissionColumn = null;
    private static ?bool $hasWalletAuditColumns = null;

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
     * Resolve effective platform commission percentage using strict precedence:
     *   1. Per-teacher override (teacher_resource_overrides.commission_percentage if set)
     *   2. Active teacher plan (Model B revenue_sharing -> plan.commission_percentage; Model A monthly -> plan.commission_percentage ?? 0.0)
     *   3. Global platform default (platform_settings.platform_commission_percentage)
     */
    public static function resolveCommissionRate(?int $teacherId = null): float
    {
        if ($teacherId) {
            // 1. Per-teacher override takes highest precedence
            if (self::hasOverrideCommissionColumn()) {
                $override = TeacherResourceOverride::where('teacher_id', $teacherId)->first();
                if ($override && $override->commission_percentage !== null) {
                    return max(0.0, min(100.0, (float) $override->commission_percentage));
                }
            }

            // 2. Plan-level commission
            $sub = TeacherSubscription::where('teacher_id', $teacherId)->with('plan')->first();
            if ($sub && $sub->plan) {
                if ($sub->plan->billing_type === 'revenue_sharing' && $sub->plan->commission_percentage !== null) {
                    return max(0.0, min(100.0, (float) $sub->plan->commission_percentage));
                }
                if ($sub->plan->billing_type === 'monthly') {
                    // Model A (fixed monthly package) defaults to 0% commission unless explicitly configured on the plan
                    return $sub->plan->commission_percentage !== null
                        ? max(0.0, min(100.0, (float) $sub->plan->commission_percentage))
                        : 0.0;
                }
            }
        }

        // 3. Global default
        $settings = PlatformSetting::first();
        return $settings ? max(0.0, min(100.0, (float) ($settings->platform_commission_percentage ?? 0.0))) : 0.0;
    }

    /**
     * Record a money event in money_ledger strictly from amount_paid in integer piasters.
     * Guarantees teacher_share + platform_share === amount_paid and preserves teacher_id/course_id at purchase time.
     */
    public static function recordEvent(array $data): MoneyLedger
    {
        $amountPiasters = isset($data['amount_paid_piasters'])
            ? (int) $data['amount_paid_piasters']
            : (int) round(((float) ($data['amount_paid'] ?? 0)) * 100);

        $courseId = $data['course_id'] ?? null;
        $teacherId = $data['teacher_id'] ?? null;
        if (empty($teacherId) && !empty($courseId)) {
            $course = Course::find($courseId);
            if ($course && !empty($course->teacher_id)) {
                $teacherId = $course->teacher_id;
            }
        }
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

        if (self::hasFundingSourceColumn() && array_key_exists('funding_source', $data)) {
            $attributes['funding_source'] = $data['funding_source'];
        }
        if (self::hasVoidColumns()) {
            if (array_key_exists('is_test', $data)) {
                $attributes['is_test'] = (bool) $data['is_test'];
            }
            if (array_key_exists('is_void', $data)) {
                $attributes['is_void'] = (bool) $data['is_void'];
            }
            if (array_key_exists('void_reason', $data)) {
                $attributes['void_reason'] = $data['void_reason'];
            }
        }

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

    public static function hasFundingSourceColumn(): bool
    {
        if (self::$hasFundingSourceColumn === null) {
            self::$hasFundingSourceColumn = Schema::hasTable('money_ledger')
                && Schema::hasColumn('money_ledger', 'funding_source');
        }
        return self::$hasFundingSourceColumn;
    }

    public static function hasVoidColumns(): bool
    {
        if (self::$hasVoidColumns === null) {
            self::$hasVoidColumns = Schema::hasTable('money_ledger')
                && Schema::hasColumn('money_ledger', 'is_void')
                && Schema::hasColumn('money_ledger', 'is_test');
        }
        return self::$hasVoidColumns;
    }

    public static function hasOverrideCommissionColumn(): bool
    {
        if (self::$hasOverrideCommissionColumn === null) {
            self::$hasOverrideCommissionColumn = Schema::hasTable('teacher_resource_overrides')
                && Schema::hasColumn('teacher_resource_overrides', 'commission_percentage');
        }
        return self::$hasOverrideCommissionColumn;
    }

    public static function hasWalletAuditColumns(): bool
    {
        if (self::$hasWalletAuditColumns === null) {
            self::$hasWalletAuditColumns = Schema::hasTable('wallet_transactions')
                && Schema::hasColumn('wallet_transactions', 'balance_before')
                && Schema::hasColumn('wallet_transactions', 'source_type');
        }
        return self::$hasWalletAuditColumns;
    }

    public static function resetSchemaCache(): void
    {
        self::$hasFundingSourceColumn = null;
        self::$hasVoidColumns = null;
        self::$hasOverrideCommissionColumn = null;
        self::$hasWalletAuditColumns = null;
    }

    /**
     * Exclude explicitly voided or test-flagged ledger rows from revenue/earnings totals
     * (safe before migration 2026_12_16_000002 via hasVoidColumns() guard).
     */
    public static function excludeVoidOrTest(Builder $query, string $table = 'money_ledger'): Builder
    {
        if (self::hasVoidColumns()) {
            $query->where("{$table}.is_void", false)
                ->where("{$table}.is_test", false);
        }
        return $query;
    }

    /**
     * Create an immutable WalletTransaction with balance_before/after and source/cash metadata when columns exist.
     */
    public static function createWalletMovement(array $data): WalletTransaction
    {
        $payload = [
            'wallet_id' => $data['wallet_id'],
            'type' => $data['type'],
            'amount' => $data['amount'],
            'description' => $data['description'] ?? '',
            'reference_id' => $data['reference_id'] ?? null,
        ];

        if (self::hasWalletAuditColumns()) {
            foreach ([
                'source_type',
                'cash_status',
                'category',
                'balance_before',
                'balance_after',
                'reason',
                'receipt_reference',
                'admin_id',
                'admin_name',
                'related_transaction_id',
            ] as $col) {
                if (array_key_exists($col, $data)) {
                    $payload[$col] = $data[$col];
                }
            }
        }

        return WalletTransaction::create($payload);
    }

    /**
     * Apply period/date filter to a MoneyLedger query using Africa/Cairo calendar boundaries.
     * Supports: today, yesterday, last_7_days, last_30_days, this_month/month, last_month, this_year/year, all, custom.
     */
    public static function applyPeriodFilter(Builder $query, ?string $range, ?string $startDate = null, ?string $endDate = null, string $column = 'money_ledger.occurred_at'): Builder
    {
        $normalized = strtolower(trim((string) ($range ?? 'all')));
        $cairoNow = Carbon::now('Africa/Cairo');

        switch ($normalized) {
            case 'today':
                $query->whereBetween($column, [
                    $cairoNow->copy()->startOfDay()->utc(),
                    $cairoNow->copy()->endOfDay()->utc(),
                ]);
                break;
            case 'yesterday':
                $yesterday = $cairoNow->copy()->subDay();
                $query->whereBetween($column, [
                    $yesterday->copy()->startOfDay()->utc(),
                    $yesterday->copy()->endOfDay()->utc(),
                ]);
                break;
            case 'last_7_days':
            case 'week':
            case 'this_week':
                $query->where($column, '>=', $cairoNow->copy()->subDays(7)->startOfDay()->utc());
                break;
            case 'last_30_days':
                $query->where($column, '>=', $cairoNow->copy()->subDays(30)->startOfDay()->utc());
                break;
            case 'this_month':
            case 'month':
                $query->whereBetween($column, [
                    $cairoNow->copy()->startOfMonth()->utc(),
                    $cairoNow->copy()->endOfMonth()->utc(),
                ]);
                break;
            case 'last_month':
                $lastMonth = $cairoNow->copy()->subMonthNoOverflow();
                $query->whereBetween($column, [
                    $lastMonth->copy()->startOfMonth()->utc(),
                    $lastMonth->copy()->endOfMonth()->utc(),
                ]);
                break;
            case 'this_year':
            case 'year':
                $query->whereBetween($column, [
                    $cairoNow->copy()->startOfYear()->utc(),
                    $cairoNow->copy()->endOfYear()->utc(),
                ]);
                break;
            case 'custom':
                if ($startDate) {
                    $query->where($column, '>=', Carbon::parse($startDate, 'Africa/Cairo')->startOfDay()->utc());
                }
                if ($endDate) {
                    $query->where($column, '<=', Carbon::parse($endDate, 'Africa/Cairo')->endOfDay()->utc());
                }
                break;
            case 'all':
            case 'all_time':
            default:
                if ($startDate) {
                    $query->where($column, '>=', Carbon::parse($startDate, 'Africa/Cairo')->startOfDay()->utc());
                }
                if ($endDate) {
                    $query->where($column, '<=', Carbon::parse($endDate, 'Africa/Cairo')->endOfDay()->utc());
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
