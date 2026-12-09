<?php

namespace App\Services;

use App\Models\Course;
use App\Models\Enrollment;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPlan;
use App\Models\TeacherSubscription;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class TeacherSubscriptionBillingService
{
    /**
     * Format integer piasters to EGP number and formatted Arabic string (e.g. 1,300 ج.م or 649.95 ج.م).
     */
    public static function formatPiasters(int $piasters): string
    {
        return MoneyLedgerService::formatPiasters($piasters);
    }

    public static function piastersToEgp(int $piasters): float
    {
        return round($piasters / 100, 2);
    }

    /**
     * Compute authoritative plan numbers strictly in integer piasters on the server.
     * annual_total = round(price_monthly * 12 * (100 - annual_discount_percent) / 100)
     */
    public static function serializePlan(SubscriptionPlan $plan): array
    {
        $monthlyEgp = (float) ($plan->price ?? $plan->price_egp ?? 0);
        $monthlyPiasters = (int) round($monthlyEgp * 100);
        $discountPercent = max(0, min(100, (int) ($plan->annual_discount_percent ?? 0)));
        $annualGrossPiasters = $monthlyPiasters * 12;
        $annualPiasters = (int) round($annualGrossPiasters * (100 - $discountPercent) / 100);
        $annualSavingsPiasters = max(0, $annualGrossPiasters - $annualPiasters);
        $annualMonthlyEquivalentPiasters = (int) round($annualPiasters / 12);

        $studentCap = (int) ($plan->student_cap ?: $plan->student_codes ?: $plan->included_codes ?: $plan->max_codes_limit ?: 0);
        $extraStudentPiasters = (int) ($plan->extra_student_price_piasters ?? 0);
        $videoGbLimit = (float) ($plan->video_gb_limit ?: $plan->video_storage_gb ?: $plan->max_storage_gb ?: 0);
        $storageGbLimit = (float) ($plan->storage_gb_limit ?: $plan->video_storage_gb ?: $plan->max_storage_gb ?: 0);

        $features = is_array($plan->features) ? array_values(array_filter($plan->features, fn ($f) => trim((string) $f) !== '')) : [];
        $isRecommended = (bool) ($plan->is_recommended ?? $plan->recommended ?? false);

        return [
            'id' => $plan->id,
            'name' => $plan->name,
            'slug' => $plan->slug,
            'description' => $plan->description,
            'badge_text' => $plan->badge_text,
            'color_theme' => $plan->color_theme,
            'sort_order' => (int) ($plan->sort_order ?? 0),
            'active' => (bool) ($plan->active && $plan->isActive),
            'is_active' => (bool) ($plan->active && $plan->isActive),
            'is_recommended' => $isRecommended,
            'student_cap' => $studentCap,
            'price_monthly_piasters' => $monthlyPiasters,
            'price_monthly' => self::piastersToEgp($monthlyPiasters),
            'price_monthly_formatted' => self::formatPiasters($monthlyPiasters),
            'price_annual_piasters' => $annualPiasters,
            'price_annual' => self::piastersToEgp($annualPiasters),
            'price_annual_formatted' => self::formatPiasters($annualPiasters),
            'annual_monthly_equivalent_piasters' => $annualMonthlyEquivalentPiasters,
            'annual_monthly_equivalent' => self::piastersToEgp($annualMonthlyEquivalentPiasters),
            'annual_monthly_equivalent_formatted' => self::formatPiasters($annualMonthlyEquivalentPiasters),
            'annual_savings_piasters' => $annualSavingsPiasters,
            'annual_savings' => self::piastersToEgp($annualSavingsPiasters),
            'annual_savings_formatted' => self::formatPiasters($annualSavingsPiasters),
            'annual_discount_percent' => $discountPercent,
            'extra_student_price_piasters' => $extraStudentPiasters,
            'extra_student_price' => self::piastersToEgp($extraStudentPiasters),
            'extra_student_price_formatted' => self::formatPiasters($extraStudentPiasters),
            'video_gb' => $videoGbLimit,
            'storage_gb' => $storageGbLimit,
            'features' => $features,
            // Legacy compatibility fields
            'price_egp' => self::piastersToEgp($monthlyPiasters),
            'video_storage_gb' => $storageGbLimit,
            'student_codes' => $studentCap,
            'billing_type' => $plan->billing_type ?: 'monthly',
            'commission_percentage' => $plan->commission_percentage !== null ? (float) $plan->commission_percentage : null,
        ];
    }

    /**
     * Compute active students and per-course breakdown for a teacher.
     */
    public static function getStudentBreakdown(int $teacherId): array
    {
        $courses = Course::where('teacher_id', $teacherId)
            ->select(['id', 'title', 'grade', 'subject'])
            ->orderBy('id')
            ->get();

        $courseIds = $courses->pluck('id');
        if ($courseIds->isEmpty()) {
            return [
                'active_students' => 0,
                'breakdown' => [],
            ];
        }

        // Distinct active students across all teacher courses
        $activeStudentsTotal = (int) Enrollment::whereIn('enrollments.course_id', $courseIds)
            ->join('users', 'enrollments.student_id', '=', 'users.id')
            ->where('users.role', 'student')
            ->where('users.status', 'active')
            ->distinct('enrollments.student_id')
            ->count('enrollments.student_id');

        // Active students per course
        $countsPerCourse = Enrollment::whereIn('enrollments.course_id', $courseIds)
            ->join('users', 'enrollments.student_id', '=', 'users.id')
            ->where('users.role', 'student')
            ->where('users.status', 'active')
            ->selectRaw('enrollments.course_id, COUNT(DISTINCT enrollments.student_id) as cnt')
            ->groupBy('enrollments.course_id')
            ->pluck('cnt', 'course_id');

        $sumCourseEnrollments = (int) $countsPerCourse->sum();

        $breakdown = $courses->map(function ($course) use ($countsPerCourse, $sumCourseEnrollments) {
            $cnt = (int) ($countsPerCourse->get($course->id) ?? 0);
            $share = $sumCourseEnrollments > 0 ? round(($cnt / $sumCourseEnrollments) * 100, 1) : 0.0;
            return [
                'course_id' => $course->id,
                'title' => $course->title,
                'grade' => $course->grade,
                'active_students' => $cnt,
                'share_percent' => $share,
            ];
        })->sortByDesc('active_students')->values()->all();

        return [
            'active_students' => $activeStudentsTotal,
            'breakdown' => $breakdown,
        ];
    }

    /**
     * Build the full authoritative server-side subscription billing payload for a teacher.
     * Supports optional ?cycle=monthly|annual preview without mutating DB.
     */
    public static function buildTeacherSubscriptionPayload(User $teacher, TeacherSubscription $subscription, ?string $requestedCycle = null): array
    {
        $plan = $subscription->plan ?: SubscriptionPlan::orderBy('sort_order')->firstOrFail();
        $planData = self::serializePlan($plan);

        $rawCycle = strtolower(trim((string) ($requestedCycle ?: $subscription->billing_cycle ?: $subscription->billing_period ?: 'monthly')));
        $cycle = in_array($rawCycle, ['annual', 'yearly'], true) ? 'annual' : 'monthly';

        $periodStart = $subscription->start_date ? Carbon::parse($subscription->start_date) : Carbon::today();
        $periodEnd = $subscription->end_date
            ? Carbon::parse($subscription->end_date)
            : ($cycle === 'annual' ? $periodStart->copy()->addYear() : $periodStart->copy()->addMonth());

        $periodKey = $periodStart->toDateString() . '_' . $periodEnd->toDateString();

        // Active students & overage math in integer piasters
        $studentStats = self::getStudentBreakdown($teacher->id);
        $activeStudents = $studentStats['active_students'];
        $cap = $planData['student_cap'];
        $overageStudents = max(0, $activeStudents - $cap);
        $extraStudentPricePiasters = $planData['extra_student_price_piasters'];

        // Server-side piaster formulas:
        // annual_total = round(monthly * 12 * (100 - discount) / 100)
        // total = base + max(0, active_students - cap) * extra_student_price
        $basePiasters = $cycle === 'annual'
            ? $planData['price_annual_piasters']
            : $planData['price_monthly_piasters'];
        $overagePiasters = $overageStudents * $extraStudentPricePiasters;
        $totalPiasters = $basePiasters + $overagePiasters;

        // Calculate paid amount for the current period from subscription_payments (Paid) + subscription_invoices (Paid)
        $paidFromPaymentsEgp = (float) SubscriptionPayment::where('teacher_subscription_id', $subscription->id)
            ->where('payment_status', 'Paid')
            ->whereDate('payment_date', '>=', $periodStart->toDateString())
            ->whereDate('payment_date', '<=', $periodEnd->copy()->addDays(1)->toDateString())
            ->sum('amount');
        $paidFromInvoicesPiasters = (int) SubscriptionInvoice::where('teacher_id', $teacher->id)
            ->where('period', $periodKey)
            ->where('status', 'Paid')
            ->sum('paid_amount_piasters');

        // Avoid double counting if both exist: take max of confirmed payments for this period
        $paidPiasters = max((int) round($paidFromPaymentsEgp * 100), $paidFromInvoicesPiasters);
        $duePiasters = max(0, $totalPiasters - $paidPiasters);

        $today = Carbon::today();
        $remainingDays = (int) $today->diffInDays($periodEnd, false);
        $isExpired = $today->gt($periodEnd) || strtolower((string) $subscription->status) === 'expired';
        $requiresAttention = ($duePiasters > 0) || $isExpired;

        // Check pending invoice for current period
        $pendingInvoice = SubscriptionInvoice::where('teacher_id', $teacher->id)
            ->where('period', $periodKey)
            ->where('status', 'Pending')
            ->latest()
            ->first();

        // Storage and Video GB usage
        $storageGbUsed = round(((int) ($subscription->used_storage_bytes ?? 0)) / (1024 * 1024 * 1024), 2);
        $storageGbLimit = max(0.0, (float) $planData['storage_gb'] + (float) ($subscription->extra_storage_gb ?? 0));
        $storagePercent = $storageGbLimit > 0 ? round(min(999, ($storageGbUsed / $storageGbLimit) * 100), 1) : 0.0;

        $videoGbUsed = round((float) ($subscription->video_gb_used ?? 0), 2);
        $videoGbLimit = max(0.0, (float) $planData['video_gb']);
        $videoPercent = $videoGbLimit > 0 ? round(min(999, ($videoGbUsed / $videoGbLimit) * 100), 1) : 0.0;

        $usageStatus = function (float $percent): string {
            if ($percent >= 100) return 'over';
            if ($percent >= 80) return 'warning';
            return 'ok';
        };

        // Billing history: merge subscription_invoices + legacy subscription_payments
        $invoices = SubscriptionInvoice::where('teacher_id', $teacher->id)
            ->orderByDesc('created_at')
            ->get()
            ->map(function (SubscriptionInvoice $inv) {
                return [
                    'id' => 'inv-' . $inv->id,
                    'invoice_id' => $inv->id,
                    'date' => ($inv->paid_at ?: $inv->created_at)?->toDateString(),
                    'amount_piasters' => (int) $inv->total_amount_piasters,
                    'amount' => self::piastersToEgp((int) $inv->total_amount_piasters),
                    'amount_formatted' => self::formatPiasters((int) $inv->total_amount_piasters),
                    'period' => $inv->period_start->toDateString() . ' - ' . $inv->period_end->toDateString(),
                    'cycle' => $inv->cycle,
                    'kind' => $inv->kind,
                    'status' => $inv->status,
                    'notes' => $inv->notes,
                ];
            });

        $legacyPayments = SubscriptionPayment::where('teacher_subscription_id', $subscription->id)
            ->orderByDesc('payment_date')
            ->get()
            ->map(function (SubscriptionPayment $pmt) {
                $piasters = (int) round(((float) $pmt->amount) * 100);
                return [
                    'id' => 'pmt-' . $pmt->id,
                    'payment_id' => $pmt->id,
                    'date' => ($pmt->payment_date ?: $pmt->created_at)?->toDateString(),
                    'amount_piasters' => $piasters,
                    'amount' => self::piastersToEgp($piasters),
                    'amount_formatted' => self::formatPiasters($piasters),
                    'period' => $pmt->notes ?: 'دورة الاشتراك',
                    'cycle' => 'monthly',
                    'kind' => 'payment',
                    'status' => $pmt->payment_status ?: 'Paid',
                    'notes' => $pmt->notes,
                ];
            });

        $billingHistory = $invoices->concat($legacyPayments)
            ->sortByDesc('date')
            ->values()
            ->all();

        // Warnings list
        $warnings = [];
        if ($isExpired) {
            $warnings[] = 'انتهت فترة اشتراكك الحالية. يرجى سداد الفاتورة أو تجديد الباقة للاستمرار دون انقطاع.';
        } elseif ($remainingDays <= 7) {
            $warnings[] = "متبقي {$remainingDays} أيام على موعد التجديد القادم ({$periodEnd->toDateString()}).";
        }
        if ($overageStudents > 0) {
            $warnings[] = "تجاوز عدد الطلاب النشطين حد الباقة بـ {$overageStudents} طالب إضافي بتكلفة " . self::formatPiasters($overagePiasters) . '.';
        }
        if ($storagePercent >= 100) {
            $warnings[] = 'تجاوزت الحد الأقصى لمساحة التخزين المتاحة في باقتك.';
        } elseif ($storagePercent >= 80) {
            $warnings[] = "اقتربت من الحد الأقصى لمساحة التخزين ({$storagePercent}%).";
        }
        if ($videoPercent >= 100) {
            $warnings[] = 'تجاوزت الحد الأقصى لاستهلاك الفيديو المتاح في باقتك.';
        } elseif ($videoPercent >= 80) {
            $warnings[] = "اقتربت من الحد الأقصى لاستهلاك الفيديو ({$videoPercent}%).";
        }

        return [
            'plan' => $planData,
            'cycle' => $cycle,
            'status' => $isExpired ? 'Expired' : ($remainingDays <= 7 ? 'Expiring Soon' : $subscription->status),
            'period_key' => $periodKey,
            'period_start' => $periodStart->toDateString(),
            'period_end' => $periodEnd->toDateString(),
            'remaining_days' => max(0, $remainingDays),
            'is_expired' => $isExpired,
            'requires_attention' => $requiresAttention,
            'active_students' => $activeStudents,
            'overage_students' => $overageStudents,
            'base_amount_piasters' => $basePiasters,
            'base_amount' => self::piastersToEgp($basePiasters),
            'base_amount_formatted' => self::formatPiasters($basePiasters),
            'overage_amount_piasters' => $overagePiasters,
            'overage_amount' => self::piastersToEgp($overagePiasters),
            'overage_amount_formatted' => self::formatPiasters($overagePiasters),
            'total_amount_piasters' => $totalPiasters,
            'total_amount' => self::piastersToEgp($totalPiasters),
            'total_amount_formatted' => self::formatPiasters($totalPiasters),
            'paid_amount_piasters' => $paidPiasters,
            'paid_amount' => self::piastersToEgp($paidPiasters),
            'paid_amount_formatted' => self::formatPiasters($paidPiasters),
            'due_amount_piasters' => $duePiasters,
            'due_amount' => self::piastersToEgp($duePiasters),
            'due_amount_formatted' => self::formatPiasters($duePiasters),
            'next_due_date' => $periodEnd->toDateString(),
            'pending_invoice' => $pendingInvoice ? [
                'id' => $pendingInvoice->id,
                'status' => $pendingInvoice->status,
                'cycle' => $pendingInvoice->cycle,
                'due_amount' => self::piastersToEgp((int) $pendingInvoice->due_amount_piasters),
                'due_amount_formatted' => self::formatPiasters((int) $pendingInvoice->due_amount_piasters),
                'created_at' => $pendingInvoice->created_at?->toDateTimeString(),
            ] : null,
            'usage' => [
                'video_gb_used' => $videoGbUsed,
                'video_gb_limit' => $videoGbLimit,
                'video_percent' => min(100, $videoPercent),
                'video_raw_percent' => $videoPercent,
                'video_status' => $usageStatus($videoPercent),
                'storage_gb_used' => $storageGbUsed,
                'storage_gb_limit' => $storageGbLimit,
                'storage_percent' => min(100, $storagePercent),
                'storage_raw_percent' => $storagePercent,
                'storage_status' => $usageStatus($storagePercent),
            ],
            'breakdown' => $studentStats['breakdown'],
            'billing_history' => $billingHistory,
            'warnings' => $warnings,
        ];
    }

    /**
     * Idempotent creation of a Pending subscription invoice awaiting admin confirmation.
     * Requires Idempotency-Key and enforces unique (teacher_id, period, kind).
     * Never marks Paid automatically and never deducts any balance.
     */
    public static function createPendingPaymentInvoice(
        User $teacher,
        TeacherSubscription $subscription,
        string $idempotencyKey,
        string $cycle = 'monthly',
        string $kind = 'subscription',
        ?string $notes = null
    ): array {
        return DB::transaction(function () use ($teacher, $subscription, $idempotencyKey, $cycle, $kind, $notes) {
            // 1. Check exact idempotency key first
            $existingByKey = SubscriptionInvoice::where('idempotency_key', $idempotencyKey)->first();
            if ($existingByKey) {
                return ['invoice' => $existingByKey, 'reused' => true];
            }

            $payload = self::buildTeacherSubscriptionPayload($teacher, $subscription, $cycle);
            $periodKey = $payload['period_key'];

            // 2. Check unique (teacher_id, period, kind)
            $existingByPeriod = SubscriptionInvoice::where('teacher_id', $teacher->id)
                ->where('period', $periodKey)
                ->where('kind', $kind)
                ->lockForUpdate()
                ->first();

            if ($existingByPeriod) {
                return ['invoice' => $existingByPeriod, 'reused' => true];
            }

            $invoice = SubscriptionInvoice::create([
                'teacher_id' => $teacher->id,
                'teacher_subscription_id' => $subscription->id,
                'plan_id' => $subscription->plan_id,
                'period' => $periodKey,
                'kind' => $kind,
                'cycle' => $payload['cycle'],
                'period_start' => $payload['period_start'],
                'period_end' => $payload['period_end'],
                'active_students' => $payload['active_students'],
                'overage_students' => $payload['overage_students'],
                'base_amount_piasters' => $payload['base_amount_piasters'],
                'overage_amount_piasters' => $payload['overage_amount_piasters'],
                'total_amount_piasters' => $payload['total_amount_piasters'],
                'paid_amount_piasters' => $payload['paid_amount_piasters'],
                'due_amount_piasters' => $payload['due_amount_piasters'],
                'status' => 'Pending',
                'idempotency_key' => $idempotencyKey,
                'notes' => $notes ?: "طلب سداد فاتورة اشتراك ({$payload['plan']['name']} - {$payload['cycle']}) بانتظار تأكيد الإدارة",
            ]);

            return ['invoice' => $invoice, 'reused' => false];
        });
    }
}
