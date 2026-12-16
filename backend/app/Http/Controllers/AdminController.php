<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use App\Models\PurchaseCode;
use App\Models\AdminActivityLog;
use App\Models\Package;
use App\Models\Unit;
use App\Models\Lesson;
use App\Services\ReportService;
use App\Services\CourseService;
use App\Services\AcademicYearResetService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;

class AdminController extends Controller
{
    protected $reportService;
    protected $courseService;

    public function __construct(ReportService $reportService, CourseService $courseService)
    {
        $this->reportService = $reportService;
        $this->courseService = $courseService;
    }

    /**
     * Get admin analytics dashboard.
     */
    public function dashboard()
    {
        $totalTeachers = User::where('role', 'teacher')->count();
        $totalStudents = User::where('role', 'student')->count();
        $totalCourses = Course::count();
        $totalEnrollments = Enrollment::count();

        // Revenue calculations strictly from money_ledger (courses + exams + student-code redemptions + packages + lessons)
        $contentTypes = \App\Services\MoneyLedgerService::CONTENT_EVENT_TYPES;
        $cairoNow = Carbon::now('Africa/Cairo');
        $todayStart = $cairoNow->copy()->startOfDay()->utc();
        $todayEnd = $cairoNow->copy()->endOfDay()->utc();
        $monthStart = $cairoNow->copy()->startOfMonth()->utc();
        $monthEnd = $cairoNow->copy()->endOfMonth()->utc();
        $prevMonthStart = $cairoNow->copy()->subMonthNoOverflow()->startOfMonth()->utc();
        $prevMonthEnd = $cairoNow->copy()->subMonthNoOverflow()->endOfMonth()->utc();

        $grossRevenue = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::whereIn('event_type', $contentTypes)->where('amount_paid_piasters', '>', 0))->sum('amount_paid_piasters')) / 100, 2);
        $refundedRevenue = round(abs((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::where('event_type', 'refund'))->sum('amount_paid_piasters')) / 100, 2);
        $netRevenue = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::whereIn('event_type', $contentTypes))->sum('amount_paid_piasters')) / 100, 2);

        $examRevenue = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::where('event_type', 'exam_sale'))->sum('amount_paid_piasters')) / 100, 2);
        $studentCodeRevenue = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::where('event_type', 'student_code_redemption'))->sum('amount_paid_piasters')) / 100, 2);
        $courseRevenue = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::where('event_type', 'course_sale'))->sum('amount_paid_piasters')) / 100, 2);

        $grossMonthlyRevenue = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::whereIn('event_type', $contentTypes)
            ->where('amount_paid_piasters', '>', 0)
            ->whereBetween('occurred_at', [$monthStart, $monthEnd]))->sum('amount_paid_piasters')) / 100, 2);
        $refundedMonthlyRevenue = round(abs((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::where('event_type', 'refund')
            ->whereBetween('occurred_at', [$monthStart, $monthEnd]))->sum('amount_paid_piasters')) / 100, 2);
        $netMonthlyRevenue = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::whereIn('event_type', $contentTypes)
            ->whereBetween('occurred_at', [$monthStart, $monthEnd]))->sum('amount_paid_piasters')) / 100, 2);

        // Funding source analysis (cash/code vs non-cash manual admin wallet credits vs free enrollments)
        $allContentLedger = \App\Models\MoneyLedger::whereIn('event_type', $contentTypes)
            ->orderBy('occurred_at')
            ->orderBy('id')
            ->get();
        $fundingAnalysis = (new \App\Services\FinancialReconciliationService())->analyzeFundingSources($allContentLedger);
        $fundingSummary = $fundingAnalysis['summary'];
        $rowFundingMap = $fundingAnalysis['row_funding'];

        // Recent PAID transactions from money_ledger (exclude 0 EGP free enrollments from sales feed)
        $recentTransactions = \App\Models\MoneyLedger::with(['student:id,name', 'teacher:id,name'])
            ->whereIn('event_type', $contentTypes)
            ->where('amount_paid_piasters', '!=', 0)
            ->orderByDesc('occurred_at')
            ->take(10)
            ->get()
            ->map(function ($row) use ($rowFundingMap) {
                $meta = $rowFundingMap[$row->id] ?? null;
                return [
                    'id' => $row->id,
                    'type' => $row->event_type,
                    'amount' => (float) $row->amount_paid,
                    'teacher_share' => (float) $row->teacher_share,
                    'platform_share' => (float) $row->platform_share,
                    'funding_source' => $meta['funding_source'] ?? 'unknown',
                    'funding_label' => $meta['funding_label'] ?? 'محفظة',
                    'is_non_cash' => (bool) ($meta['is_non_cash'] ?? false),
                    'description' => $row->description ?: $row->event_type,
                    'created_at' => $row->occurred_at ? $row->occurred_at->toDateTimeString() : $row->created_at?->toDateTimeString(),
                    'wallet' => ['student' => ['name' => $row->student?->name ?? 'طالب']],
                ];
            });

        // Monthly sales for chart (NET sales from money_ledger)
        $driver = DB::connection()->getDriverName();
        $monthExpr = $driver === 'sqlite'
            ? "strftime('%Y-%m', occurred_at) as month"
            : ($driver === 'pgsql'
                ? "TO_CHAR(occurred_at, 'YYYY-MM') as month"
                : "DATE_FORMAT(occurred_at, '%Y-%m') as month");

        $monthlyChart = \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::whereIn('event_type', $contentTypes)
            ->where('amount_paid_piasters', '!=', 0))
            ->select(
                DB::raw('COALESCE(SUM(amount_paid), 0) as total'),
                DB::raw($monthExpr)
            )
            ->groupBy('month')
            ->orderBy('month', 'asc')
            ->get();

        // Calculate Teacher Subscription Revenue Metrics from money_ledger (Africa/Cairo boundaries, excluding void/test)
        $subLifetimeRevenue = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::where('event_type', 'subscription_payment'))->sum('amount_paid_piasters')) / 100, 2);
        $subCurrentMonthRevenue = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::where('event_type', 'subscription_payment')
            ->whereBetween('occurred_at', [$monthStart, $monthEnd]))->sum('amount_paid_piasters')) / 100, 2);
        $subPreviousMonthRevenue = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::where('event_type', 'subscription_payment')
            ->whereBetween('occurred_at', [$prevMonthStart, $prevMonthEnd]))->sum('amount_paid_piasters')) / 100, 2);
        $subTodayRevenue = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::where('event_type', 'subscription_payment')
            ->whereBetween('occurred_at', [$todayStart, $todayEnd]))->sum('amount_paid_piasters')) / 100, 2);
        $subPendingRevenue = round(((int) \App\Models\SubscriptionInvoice::where('status', 'Pending')->sum('due_amount_piasters')) / 100, 2);
        $subRefundedRevenue = (float) \App\Models\SubscriptionPayment::where('payment_status', 'Refunded')->sum('amount');

        $subGrowth = 0.0;
        if ($subPreviousMonthRevenue > 0) {
            $subGrowth = (($subCurrentMonthRevenue - $subPreviousMonthRevenue) / $subPreviousMonthRevenue) * 100;
        } elseif ($subCurrentMonthRevenue > 0) {
            $subGrowth = 100.0;
        }

        // Platform Commission Calculations strictly from money_ledger (Africa/Cairo boundaries, excluding void/test)
        $commissionLifetime = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::whereIn('event_type', $contentTypes))->sum('platform_share_piasters')) / 100, 2);
        $commissionCurrentMonth = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::whereIn('event_type', $contentTypes)
            ->whereBetween('occurred_at', [$monthStart, $monthEnd]))->sum('platform_share_piasters')) / 100, 2);
        $commissionPreviousMonth = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::whereIn('event_type', $contentTypes)
            ->whereBetween('occurred_at', [$prevMonthStart, $prevMonthEnd]))->sum('platform_share_piasters')) / 100, 2);
        $commissionToday = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::whereIn('event_type', $contentTypes)
            ->whereBetween('occurred_at', [$todayStart, $todayEnd]))->sum('platform_share_piasters')) / 100, 2);

        // Teacher Earning Payouts Calculations strictly from money_ledger + funding breakdown
        $payoutBreakdown = (new \App\Services\FinancialReconciliationService())->computeTeacherPayableBreakdown();
        $lifetimeTeacherRevenue = round(((int) \App\Services\MoneyLedgerService::excludeVoidOrTest(\App\Models\MoneyLedger::whereIn('event_type', $contentTypes))->sum('teacher_share_piasters')) / 100, 2);
        $paidPayouts = $payoutBreakdown['totals']['completed_payouts'];
        $pendingPayouts = $payoutBreakdown['totals']['payable_pending_payouts'];
        $nonCashTeacherEarnings = $payoutBreakdown['totals']['non_cash_unpayable_earnings'];
        $cashPlatformCommission = $payoutBreakdown['totals']['cash_platform_commission'];
        $nonCashPlatformCommission = $payoutBreakdown['totals']['non_cash_platform_commission'];

        // Platform total income = platform share of sales + teacher subscription revenue (excludes teachers' share)
        $platformTotalIncome = round($commissionLifetime + $subLifetimeRevenue, 2);
        $platformMonthlyIncome = round($commissionCurrentMonth + $subCurrentMonthRevenue, 2);
        $realPlatformTotalIncome = round($cashPlatformCommission + $subLifetimeRevenue, 2);

        // System analytics logs
        $analytics = [
            'total_teachers' => $totalTeachers,
            'total_students' => $totalStudents,
            'total_courses' => $totalCourses,
            'total_enrollments' => $totalEnrollments,
            'total_revenue' => $netRevenue,
            'monthly_revenue' => $netMonthlyRevenue,
            'gross_revenue' => $grossRevenue,
            'refunded_revenue' => $refundedRevenue,
            'net_revenue' => $netRevenue,
            'course_revenue' => $courseRevenue,
            'exam_revenue' => $examRevenue,
            'student_code_revenue' => $studentCodeRevenue,
            'gross_monthly_revenue' => $grossMonthlyRevenue,
            'refunded_monthly_revenue' => $refundedMonthlyRevenue,
            'net_monthly_revenue' => $netMonthlyRevenue,
            'recent_transactions' => $recentTransactions,
            'monthly_chart' => $monthlyChart,

            // Platform actual profit / income (distinct from GMV total sales)
            'platform_total_income' => $platformTotalIncome,
            'platform_monthly_income' => $platformMonthlyIncome,

            // Funding source & free-enrollment breakdown
            'funding_summary' => $fundingSummary,
            'cash_revenue' => $fundingSummary['cash_revenue'],
            'non_cash_admin_credit_revenue' => $fundingSummary['non_cash_admin_credit_revenue'],
            'unclassified_revenue' => $fundingSummary['unclassified_revenue'] ?? 0.0,
            'void_test_revenue' => $fundingSummary['void_test_revenue'] ?? 0.0,
            'paid_sales_count' => $fundingSummary['paid_sales_count'],
            'free_enrollments_count' => $fundingSummary['free_enrollments_count'],

            // Teacher Subscription metrics
            'sub_lifetime_revenue' => $subLifetimeRevenue,
            'sub_current_month_revenue' => $subCurrentMonthRevenue,
            'sub_previous_month_revenue' => $subPreviousMonthRevenue,
            'sub_today_revenue' => $subTodayRevenue,
            'sub_pending_revenue' => $subPendingRevenue,
            'sub_refunded_revenue' => $subRefundedRevenue,
            'sub_growth_percentage' => $subGrowth,

            // Revenue Split Metrics (canonical + frontend-compatible aliases so Dashboard & Reports always match)
            'commission_lifetime' => $commissionLifetime,
            'commission_current_month' => $commissionCurrentMonth,
            'commission_previous_month' => $commissionPreviousMonth,
            'commission_today' => $commissionToday,
            'platform_commission_lifetime' => $commissionLifetime,
            'platform_commission_this_month' => $commissionCurrentMonth,
            'platform_commission_prev_month' => $commissionPreviousMonth,
            'platform_commission_today' => $commissionToday,
            'pending_teacher_payouts' => $pendingPayouts,
            'payable_teacher_payouts' => $pendingPayouts,
            'non_cash_teacher_earnings' => $nonCashTeacherEarnings,
            'cash_platform_commission' => $cashPlatformCommission,
            'non_cash_platform_commission' => $nonCashPlatformCommission,
            'real_platform_total_income' => $realPlatformTotalIncome,
            'paid_teacher_payouts' => $paidPayouts,
            'lifetime_teacher_revenue' => $lifetimeTeacherRevenue,
            'teachers_share_total' => $lifetimeTeacherRevenue,
        ];

        return response()->json($analytics);
    }

    /**
     * List all teachers.
     */
    public function listTeachers()
    {
        $teachers = User::where('role', 'teacher')
            ->with([
                'teacherSubscription.plan',
                'teacherSubscription.addons',
                'teacherSubscription.payments',
                'teacherSubscription.resourceOverride'
            ])
            ->withCount('courses')
            ->withCount(['courses as students_count' => function ($query) {
                $query->join('enrollments', 'courses.id', '=', 'enrollments.course_id');
            }])
            ->withCount(['courses as discounted_courses_count' => function ($query) {
                $query->where('enable_discount', true);
            }])
            ->latest()
            ->get();

        foreach ($teachers as $t) {
            if ($t->teacherSubscription) {
                $sub = $t->teacherSubscription;
                
                // Expiration days remaining
                $today = \Carbon\Carbon::today();
                $endDate = $sub->end_date ? \Carbon\Carbon::parse($sub->end_date) : $today;
                $remainingDays = $today->diffInDays($endDate, false);

                // Retrieve payment status (in-memory from eager-loaded payments)
                $payment = $sub->payments ? $sub->payments->sortByDesc('created_at')->first() : null;
                $paymentStatus = $payment ? $payment->payment_status : 'Pending';

                $sub->remaining_days = max(0, $remainingDays);
                $sub->payment_status = $paymentStatus;
            }
        }

        return response()->json($teachers);
    }

    /**
     * Create Teacher (Admin Flow).
     */
    public function createTeacher(Request $request)
    {
        if ($request->has('phone') && is_string($request->phone)) {
            $normalizedPhone = preg_replace('/\s+/', '', $request->phone);
            if (preg_match('/^(?:\+?20|0020)(1[0125][0-9]{8})$/', $normalizedPhone, $m)) {
                $normalizedPhone = '0' . $m[1];
            }
            $request->merge(['phone' => $normalizedPhone]);
        }

        $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:255', 'regex:/^[\p{L}\s\.\'\-]+$/u'],
            'phone' => ['required', 'string', 'regex:/^01[0125][0-9]{8}$/'],
            'subject' => 'required|string',
            'category' => 'nullable|string',
            'bio' => 'nullable|string',
            'experience' => 'required|string',
            'grades' => 'nullable|array',
            'avatar' => 'nullable|string',
            'email' => 'nullable|string|email|unique:users,email',
            'password' => 'nullable|string|min:6',
            'status' => 'nullable|string|in:active,disabled',
            'plan_id' => 'nullable|exists:subscription_plans,id',
            'billing_cycle' => 'nullable|string|in:monthly,quarterly,semi_annual,annual',
            'extra_storage_gb' => 'nullable|integer|min:0',
            'extra_codes' => 'nullable|integer|min:0',
            'teaching_mode' => 'nullable|string|in:online,center,both',
        ], [
            'name.regex' => 'اسم المعلم يجب أن يتكون من أحرف فقط ولا يمكن أن يحتوي على أرقام.',
            'phone.regex' => 'رقم الهاتف يجب أن يكون رقم هاتف مصري صحيح مكون من 11 رقماً يبدأ بـ 010 أو 011 أو 012 أو 015.',
        ]);

        if (!empty($request->grades) && is_array($request->grades)) {
            $invalidGrades = [];
            foreach ($request->grades as $gSlug) {
                if ($gSlug === 'all') continue;
                $gExists = \App\Models\AcademicGrade::where('slug', $gSlug)->where('is_active', true)->exists();
                if (!$gExists) {
                    $invalidGrades[] = $gSlug;
                }
            }
            if (!empty($invalidGrades)) {
                return response()->json([
                    'message' => 'عذراً، بعض الصفوف أو الفرق الدراسية المحددة معطلة أو غير متوفرة في النظام.',
                    'invalid_grades' => $invalidGrades,
                ], 422);
            }
        }

        $status = $request->status ?? 'active';
        $email = $request->email;
        
        if (empty($email)) {
            // Auto generate email
            $safeName = Str::slug($request->name, '_');
            if (empty($safeName)) {
                $safeName = 'teacher';
            }
            $randomNum = mt_rand(100, 999);
            $email = $safeName . '_' . $randomNum . '@teacher.com';

            // Check uniqueness
            while (User::where('email', $email)->exists()) {
                $randomNum = mt_rand(100, 999);
                $email = $safeName . '_' . $randomNum . '@teacher.com';
            }
        }

        // Auto generate temporary password if empty
        $tempPassword = $request->password;
        $mustChange = empty($tempPassword);
        if (empty($tempPassword)) {
            $tempPassword = Str::random(8);
        }

        $teacher = null;
        DB::beginTransaction();
        try {
            $initialAvatar = $request->avatar;
            if ($initialAvatar && (str_contains($initialAvatar, 'images.unsplash.com') || str_contains($initialAvatar, 'api.dicebear.com'))) {
                $initialAvatar = null;
            }

            $teacher = new User([
                'name' => $request->name,
                'email' => $email,
                'password' => Hash::make($tempPassword),
                'role' => 'teacher',
                'phone' => $request->phone,
                'subject' => $request->subject,
                'category' => $request->category ?? 'school',
                'bio' => $request->bio,
                'experience' => $request->experience,
                'grades' => $request->grades ?? [],
                'avatar' => $initialAvatar,
                'must_change_password' => $mustChange,
                'teaching_mode' => $request->teaching_mode ?? 'both',
            ]);
            \App\Services\UserApprovalService::setApprovalStatus($teacher, $status === 'disabled' ? 'disabled' : 'approved');

            // Initialize subscription if plan is provided
            if ($request->plan_id) {
                $plan = \App\Models\SubscriptionPlan::findOrFail($request->plan_id);
                $billingCycle = $request->billing_cycle ?? $request->billing_period ?? 'monthly';
                
                $settings = DB::table('subscription_settings')->pluck('value', 'key')->toArray();
                $semiDiscount = isset($settings['discount_semi_annually']) ? (float)$settings['discount_semi_annually'] : 10.0;
                $annualDiscount = isset($settings['discount_annually']) ? (float)$settings['discount_annually'] : 20.0;

                $months = 1;
                $discountPercent = 0;
                if ($billingCycle === 'quarterly') {
                    $months = 3;
                    $discountPercent = 0;
                } elseif ($billingCycle === 'semi_annual') {
                    $months = 6;
                    $discountPercent = $semiDiscount;
                } elseif ($billingCycle === 'annual') {
                    $months = 12;
                    $discountPercent = $annualDiscount;
                }

                $basePrice = (float)($plan->price_egp * $months);
                $discountAmount = round($basePrice * ($discountPercent / 100), 2);
                $finalPrice = round($basePrice - $discountAmount, 2);

                $sub = \App\Models\TeacherSubscription::create([
                    'teacher_id' => $teacher->id,
                    'plan_id' => $plan->id,
                    'billing_period' => $billingCycle,
                    'billing_cycle' => $billingCycle,
                    'discount_percentage' => $discountPercent,
                    'discount_amount' => $discountAmount,
                    'final_price' => $finalPrice,
                    'start_date' => Carbon::now()->toDateString(),
                    'end_date' => Carbon::now()->addMonths($months)->toDateString(),
                    'status' => 'Active',
                    'used_storage_bytes' => 0,
                    'used_codes' => 0,
                ]);

                // Add extra storage (15 EGP per GB)
                if ($request->extra_storage_gb > 0) {
                    \App\Models\SubscriptionAddon::create([
                        'teacher_subscription_id' => $sub->id,
                        'type' => 'storage',
                        'amount' => $request->extra_storage_gb,
                        'price_egp' => $request->extra_storage_gb * 15,
                    ]);

                    \App\Models\SubscriptionPayment::create([
                        'teacher_subscription_id' => $sub->id,
                        'amount' => $request->extra_storage_gb * 15,
                        'payment_status' => 'Paid',
                        'notes' => "دفع مساحة إضافية (+{$request->extra_storage_gb} جيجا) عند إنشاء الحساب",
                        'payment_date' => Carbon::now(),
                        'admin_name' => $request->user()->name,
                        'admin_id' => $request->user()->id,
                    ]);
                }

                // Add extra student codes (5 EGP per code)
                if ($request->extra_codes > 0) {
                    \App\Models\SubscriptionAddon::create([
                        'teacher_subscription_id' => $sub->id,
                        'type' => 'codes',
                        'amount' => $request->extra_codes,
                        'price_egp' => $request->extra_codes * 5, // Pricing updated to 5 EGP
                    ]);

                    \App\Models\SubscriptionPayment::create([
                        'teacher_subscription_id' => $sub->id,
                        'amount' => $request->extra_codes * 5,
                        'payment_status' => 'Paid',
                        'notes' => "دفع أكواد إضافية (+{$request->extra_codes} كود) عند إنشاء الحساب",
                        'payment_date' => Carbon::now(),
                        'admin_name' => $request->user()->name,
                        'admin_id' => $request->user()->id,
                    ]);
                }

                // Create payment log for basic plan
                \App\Models\SubscriptionPayment::create([
                    'teacher_subscription_id' => $sub->id,
                    'amount' => $finalPrice,
                    'payment_status' => 'Paid',
                    'notes' => "قيمة الباقة الأساسية ({$plan->name}) - دورة {$billingCycle}",
                    'payment_date' => Carbon::now(),
                    'admin_name' => $request->user()->name,
                    'admin_id' => $request->user()->id,
                ]);
            }
            DB::commit();
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'حدث خطأ أثناء إنشاء حساب المعلم أو تفعيل الاشتراك.',
                'errors' => ['error' => [$e->getMessage()]],
            ], 422);
        }

        // Save Admin Activity log (wrapped to not block execution)
        try {
            $logPlanName = isset($plan) ? $plan->name : 'N/A';
            $logExtraStorage = $request->extra_storage_gb ?? 0;
            $logExtraCodes = $request->extra_codes ?? 0;
            \App\Models\AdminActivityLog::create([
                'admin_name' => $request->user()->name,
                'action_type' => "إنشاء حساب للمعلم {$teacher->name} بباقة {$logPlanName} ومساحة إضافية {$logExtraStorage} جيجا وأكواد إضافية {$logExtraCodes}",
                'ip_address' => $request->ip(),
            ]);
        } catch (\Exception $e) {
            \Log::warning("Failing to create AdminActivityLog upon teacher creation: " . $e->getMessage());
        }

        return response()->json([
            'teacher' => $teacher,
            'generated_email' => $email,
            'temporary_password' => $tempPassword,
            'message' => 'تم إنشاء حساب المعلم واشتراكه بنجاح.',
        ], 201);
    }

    /**
     * Edit Teacher.
     */
    public function updateTeacher(Request $request, $id)
    {
        $teacher = User::where('id', $id)->where('role', 'teacher')->firstOrFail();

        if ($request->has('phone') && is_string($request->phone)) {
            $normalizedPhone = preg_replace('/\s+/', '', $request->phone);
            if (preg_match('/^(?:\+?20|0020)(1[0125][0-9]{8})$/', $normalizedPhone, $m)) {
                $normalizedPhone = '0' . $m[1];
            }
            $request->merge(['phone' => $normalizedPhone]);
        }

        $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:255', 'regex:/^[\p{L}\s\.\'\-]+$/u'],
            'phone' => ['required', 'string', 'regex:/^01[0125][0-9]{8}$/'],
            'subject' => 'required|string',
            'category' => 'nullable|string',
            'bio' => 'nullable|string',
            'experience' => 'required|string',
            'grades' => 'nullable|array',
            'status' => 'required|string|in:active,disabled',
            'avatar' => 'nullable|string',
            'teaching_mode' => 'nullable|string|in:online,center,both',
        ], [
            'name.regex' => 'اسم المعلم يجب أن يتكون من أحرف فقط ولا يمكن أن يحتوي على أرقام.',
            'phone.regex' => 'رقم الهاتف يجب أن يكون رقم هاتف مصري صحيح مكون من 11 رقماً يبدأ بـ 010 أو 011 أو 012 أو 015.',
        ]);

        if (!empty($request->grades) && is_array($request->grades)) {
            $invalidGrades = [];
            foreach ($request->grades as $gSlug) {
                if ($gSlug === 'all') continue;
                $gExists = \App\Models\AcademicGrade::where('slug', $gSlug)->where('is_active', true)->exists();
                if (!$gExists) {
                    $invalidGrades[] = $gSlug;
                }
            }
            if (!empty($invalidGrades)) {
                return response()->json([
                    'message' => 'عذراً، بعض الصفوف أو الفرق الدراسية المحددة معطلة أو غير متوفرة في النظام.',
                    'invalid_grades' => $invalidGrades,
                ], 422);
            }
        }

        $existingRawAvatar = $teacher->getRawOriginal('avatar');
        $inputAvatar = $request->input('avatar');

        $isFallbackAvatar = !empty($inputAvatar) && (
            str_contains($inputAvatar, 'images.unsplash.com') ||
            str_contains($inputAvatar, 'api.dicebear.com')
        );

        if ($isFallbackAvatar) {
            $finalAvatar = empty($existingRawAvatar) || str_contains($existingRawAvatar, 'images.unsplash.com') || str_contains($existingRawAvatar, 'api.dicebear.com')
                ? null
                : $existingRawAvatar;
        } elseif ($request->has('avatar') && !empty($inputAvatar)) {
            $finalAvatar = $inputAvatar;
        } elseif ($request->has('avatar') && ($inputAvatar === '' || $inputAvatar === null)) {
            // Intentionally cleared
            $finalAvatar = null;
        } else {
            // Omitted, preserve existing avatar
            $finalAvatar = $existingRawAvatar;
        }

        $updateData = $request->only([
            'name', 'phone', 'subject', 'category', 'bio', 'experience', 'grades', 'teaching_mode'
        ]);
        $updateData['avatar'] = $finalAvatar;

        $teacher->fill($updateData);
        \App\Services\UserApprovalService::setApprovalStatus(
            $teacher,
            $request->status === 'disabled' ? 'disabled' : 'approved'
        );

        return response()->json([
            'teacher' => $teacher,
            'message' => 'تم تحديث بيانات المعلم بنجاح.',
        ]);
    }

    /**
     * List all students.
     */
    public function listStudents()
    {
        $students = User::where('role', 'student')
            ->with('wallet')
            ->withCount('enrollments')
            ->latest()
            ->get();

        return response()->json($students);
    }

    /**
     * List all courses.
     */
    public function listCourses()
    {
        $courses = Course::with('teacher')
            ->withCount('students')
            ->latest()
            ->get();

        return response()->json($courses);
    }

    /**
     * Generate Purchase Codes.
     */
    public function generatePurchaseCodes(Request $request)
    {
        $request->validate([
            'type' => 'required|string|in:wallet,course,teacher',
            'quantity' => 'required|integer|min:1|max:10000',
            'amount' => 'nullable|numeric|min:0', // required if type is wallet or teacher
            'course_id' => 'nullable|exists:courses,id', // optional course link
            'package_id' => 'nullable|exists:packages,id', // optional package link
            'teacher_id' => 'nullable|exists:users,id', // optional teacher link
            'expires_at' => 'nullable|date|after:today',
        ]);

        if ($request->type === 'wallet' && !$request->amount) {
            return response()->json(['message' => 'القيمة مطلوبة لشحن المحفظة.'], 422);
        }

        if ($request->type === 'teacher') {
            if (!$request->teacher_id) {
                return response()->json(['message' => 'يجب اختيار معلم محدد لتقييد الكود به.'], 422);
            }
            if (!$request->amount) {
                return response()->json(['message' => 'يجب إدخال رصيد المعلم المستهدف الكود.'], 422);
            }
        }

        if ($request->type === 'course' && !$request->course_id && !$request->package_id) {
            return response()->json(['message' => 'يجب تحديد الكورس أو الباقة لإنشاء كود الاشتراك.'], 422);
        }

        $expires = $request->expires_at ? Carbon::parse($request->expires_at) : null;
        $quantity = (int) $request->quantity;

        // Fetch course or package selling price if type is course
        $amount = 0.00;
        if ($request->type === 'wallet' || $request->type === 'teacher') {
            $amount = (float) $request->amount;
        } elseif ($request->type === 'course') {
            if ($request->course_id) {
                $course = Course::findOrFail($request->course_id);
                $amount = (float) $course->final_price;
            } elseif ($request->package_id) {
                $package = Package::findOrFail($request->package_id);
                $amount = (float) $package->price;
            }
        }

        // Generate unique codes in memory
        $codes = [];
        while (count($codes) < $quantity) {
            $codeStr = 'ELM-' . strtoupper(Str::random(8));
            $codes[$codeStr] = true;
        }
        $codeList = array_keys($codes);

        // Check if any of these codes already exist in the database
        $existingCodes = PurchaseCode::whereIn('code', $codeList)->pluck('code')->toArray();
        
        while (!empty($existingCodes)) {
            $newCodesNeeded = count($existingCodes);
            $newCodes = [];
            while (count($newCodes) < $newCodesNeeded) {
                $codeStr = 'ELM-' . strtoupper(Str::random(8));
                if (!isset($codes[$codeStr])) {
                    $newCodes[$codeStr] = true;
                }
            }
            // Remove colliding codes from our main list
            foreach ($existingCodes as $collideCode) {
                unset($codes[$collideCode]);
            }
            // Add new codes
            foreach (array_keys($newCodes) as $newCodeStr) {
                $codes[$newCodeStr] = true;
            }
            $codeList = array_keys($codes);
            // Re-check only the newly added codes
            $existingCodes = PurchaseCode::whereIn('code', array_keys($newCodes))->pluck('code')->toArray();
        }

        // Prepare records for insertion
        $now = now();
        $records = [];
        foreach ($codeList as $codeStr) {
            $records[] = [
                'code' => $codeStr,
                'type' => $request->type,
                'code_type' => $request->type,
                'amount' => $amount,
                'credit_amount' => $request->type === 'teacher' ? $amount : 0.00,
                'course_id' => $request->type === 'course' ? $request->course_id : null,
                'package_id' => $request->type === 'course' ? $request->package_id : null,
                'teacher_id' => ($request->type === 'teacher' || $request->teacher_id) ? $request->teacher_id : null,
                'is_redeemed' => false,
                'expires_at' => $expires,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        // Write generation inside a database transaction
        DB::transaction(function () use ($records) {
            foreach (array_chunk($records, 1000) as $chunk) {
                PurchaseCode::insert($chunk);
            }
        });

        // Retrieve the generated codes to return them to the client
        $generatedCodes = [];
        foreach (array_chunk($codeList, 1000) as $chunk) {
            $chunkCodes = PurchaseCode::whereIn('code', $chunk)->get();
            foreach ($chunkCodes as $c) {
                $generatedCodes[] = $c;
            }
        }

        return response()->json([
            'codes' => $generatedCodes,
            'message' => 'تم إنشاء ' . $quantity . ' كود بنجاح.',
        ], 201);
    }

    /**
     * List purchase codes.
     */
    public function listPurchaseCodes(Request $request)
    {
        $query = PurchaseCode::with(['course', 'package', 'teacher', 'redeemedBy']);

        if ($request->has('type') && $request->type) {
            $query->where('type', $request->type);
        }

        if ($request->has('status') && $request->status) {
            if ($request->status === 'redeemed') {
                $query->where('is_redeemed', true);
            } elseif ($request->status === 'active') {
                $query->where('is_redeemed', false)->where(function($q) {
                    $q->whereNull('expires_at')->orWhere('expires_at', '>', Carbon::now());
                });
            } elseif ($request->status === 'expired') {
                $query->where('is_redeemed', false)->where('expires_at', '<=', Carbon::now());
            }
        }

        $codes = $query->latest()->get();

        return response()->json($codes);
    }

    /**
     * View reports details strictly from money_ledger with period filtering.
     */
    public function reports(Request $request)
    {
        $range = $request->query('range', 'all');
        $startDate = $request->query('start_date');
        $endDate = $request->query('end_date');
        $excludeNonCash = filter_var($request->query('exclude_non_cash', false), FILTER_VALIDATE_BOOLEAN);

        $reportData = $this->reportService->getAdminSalesReport($range, $startDate, $endDate, $excludeNonCash);
        $rowFundingMap = $reportData['row_funding_map'] ?? [];

        // Subscription revenue in the same period from money_ledger (excluding void/test)
        $subQuery = \App\Services\MoneyLedgerService::excludeVoidOrTest(
            \App\Models\MoneyLedger::where('event_type', 'subscription_payment')
        );
        \App\Services\MoneyLedgerService::applyPeriodFilter($subQuery, $range, $startDate, $endDate);
        $subscriptionRevenueTotal = round(((int) $subQuery->sum('amount_paid_piasters')) / 100, 2);
        $platformTotalIncome = round($reportData['platform_share_total'] + $subscriptionRevenueTotal, 2);

        // Completed payouts per teacher for pending dues reconciliation
        $completedPayoutsByTeacher = \App\Models\TeacherPayout::whereIn('status', ['completed', 'paid'])
            ->selectRaw('teacher_id, SUM(amount) as total_paid')
            ->groupBy('teacher_id')
            ->pluck('total_paid', 'teacher_id');

        // Lifetime teacher_share per teacher strictly from money_ledger (excluding void/test)
        $lifetimeTeacherShares = \App\Services\MoneyLedgerService::excludeVoidOrTest(
            \App\Models\MoneyLedger::whereNotNull('teacher_id')
                ->whereIn('event_type', \App\Services\MoneyLedgerService::CONTENT_EVENT_TYPES)
        )
            ->selectRaw('teacher_id, SUM(teacher_share_piasters) as total_p')
            ->groupBy('teacher_id')
            ->pluck('total_p', 'teacher_id');

        // Compute teacher revenue dynamically from money_ledger
        $teachers = User::where('role', 'teacher')->get();
        $teacherRevenue = [];
        foreach ($teachers as $t) {
            $tReport = $this->reportService->getTeacherRevenueReport(
                $t->id,
                $range,
                $startDate,
                $endDate,
                $excludeNonCash,
                $rowFundingMap
            );
            if ($tReport['net_revenue'] != 0 || $tReport['teacher_share'] != 0 || $tReport['free_enrollments_count'] > 0) {
                $lifetimeEarned = round(((int) ($lifetimeTeacherShares[$t->id] ?? 0)) / 100, 2);
                $lifetimePaid = round((float) ($completedPayoutsByTeacher[$t->id] ?? 0.0), 2);
                $teacherRevenue[] = [
                    'teacher_id' => $t->id,
                    'teacher_name' => $t->name,
                    'total_revenue' => $tReport['net_revenue'],
                    'teacher_share' => $tReport['teacher_share'],
                    'platform_share' => $tReport['system_share'],
                    'paid_sales_count' => $tReport['paid_sales_count'],
                    'free_enrollments_count' => $tReport['free_enrollments_count'],
                    'completed_payouts' => $lifetimePaid,
                    'pending_dues' => max(0.0, round($lifetimeEarned - $lifetimePaid, 2)),
                ];
            }
        }

        $refundLogs = \App\Models\RefundLog::with(['student', 'course', 'package', 'lesson', 'admin'])
            ->latest()
            ->get();

        $walletAdjustments = \App\Models\AdminActivityLog::where('action_type', 'like', '%Wallet Adjustment%')
            ->latest()
            ->get();

        $codeUsages = PurchaseCode::where('is_redeemed', true)
            ->with(['redeemedBy', 'course', 'package'])
            ->latest()
            ->get();

        $data = [
            'sales' => $reportData['sales'],
            'free_enrollments' => $reportData['free_enrollments'],
            'paid_sales_count' => $reportData['paid_sales_count'],
            'void_test_count' => $reportData['void_test_count'] ?? 0,
            'free_enrollments_count' => $reportData['free_enrollments_count'],
            'exclude_non_cash' => $excludeNonCash,
            'funding_summary' => $reportData['funding_summary'],
            'monthly_sales' => $reportData['monthlySales'],
            'total_revenue' => $reportData['total_revenue'],
            'teacher_share_total' => $reportData['teacher_share_total'],
            'platform_share_total' => $reportData['platform_share_total'],
            'subscription_revenue_total' => $subscriptionRevenueTotal,
            'platform_total_income' => $platformTotalIncome,
            'range' => $range,
            'teacher_revenue' => $teacherRevenue,
            'refund_logs' => $refundLogs,
            'wallet_adjustments' => $walletAdjustments,
            'code_usages' => $codeUsages,
        ];

        return response()->json([
            'success' => true,
            'message' => 'تم تحميل التقارير بنجاح',
            'data' => $data,
        ]);
    }

    /**
     * Disable a user account (Teacher or Student).
     */
    public function disableUser(Request $request, $id)
    {
        $user = User::findOrFail($id);
        \App\Services\UserApprovalService::setApprovalStatus($user, 'disabled');
        
        return response()->json([
            'user' => $user,
            'message' => 'تم تعطيل الحساب بنجاح.',
        ]);
    }

    /**
     * Enable a user account (Teacher or Student).
     */
    public function enableUser(Request $request, $id)
    {
        $user = User::findOrFail($id);
        \App\Services\UserApprovalService::setApprovalStatus($user, 'approved');
        
        return response()->json([
            'user' => $user,
            'message' => 'تم تفعيل الحساب بنجاح.',
        ]);
    }

    /**
     * Admin reset student password.
     */
    public function resetStudentPassword(Request $request, $id)
    {
        $request->validate([
            'password' => 'required|string|min:6',
        ]);

        $student = User::where('id', $id)->where('role', 'student')->firstOrFail();
        
        $student->password = Hash::make($request->password);
        $student->must_change_password = true;
        $student->save();

        return response()->json([
            'student' => $student,
            'message' => 'تم إعادة تعيين كلمة مرور الطالب بنجاح وتفعيل تغيير كلمة المرور إجبارياً عند تسجيل الدخول القادم.',
        ]);
    }

    /**
     * Admin reset teacher password (overwriting previous random implementation with specified password input).
     */
    public function resetTeacherPassword(Request $request, $id)
    {
        $request->validate([
            'password' => 'required|string|min:6',
        ]);

        $teacher = User::where('id', $id)->where('role', 'teacher')->firstOrFail();
        
        $teacher->password = Hash::make($request->password);
        $teacher->must_change_password = true;
        $teacher->save();

        return response()->json([
            'teacher' => $teacher,
            'message' => 'تم إعادة تعيين كلمة مرور المعلم بنجاح وتفعيل تغيير كلمة المرور إجبارياً عند تسجيل الدخول القادم.',
        ]);
    }

    /**
     * Delete a student account.
     */
    public function deleteStudent(Request $request, $id)
    {
        $student = User::where('id', $id)->where('role', 'student')->firstOrFail();
        
        $adminName = $request->user()->name;
        $studentEmail = $student->email;
        $ipAddress = $request->ip();

        $student->delete();
        
        // Log activity
        \App\Models\AdminActivityLog::create([
            'admin_name' => $adminName,
            'action_type' => "Deleted Student: {$studentEmail}",
            'deleted_count' => 1,
            'ip_address' => $ipAddress,
        ]);
        
        return response()->json([
            'message' => 'تم حذف حساب الطالب بنجاح.',
        ]);
    }

    /**
     * Delete a teacher account with course warnings and options to delete or transfer.
     */
    public function deleteTeacher(Request $request, $id)
    {
        $teacher = User::where('id', $id)->where('role', 'teacher')->firstOrFail();
        
        $coursesCount = Course::where('teacher_id', $id)->count();
        
        if ($coursesCount > 0) {
            $action = $request->input('action'); // 'delete_all' or 'transfer'
            
            if (!$action) {
                return response()->json([
                    'has_courses' => true,
                    'courses_count' => $coursesCount,
                    'message' => 'هذا المعلم لديه كورسات مرتبطة به. يرجى اختيار إجراء للتعامل مع هذه الكورسات.',
                ], 422);
            }
            
            if ($action === 'transfer') {
                $request->validate([
                    'transfer_to_teacher_id' => 'required|exists:users,id',
                ]);
                
                $transferToId = $request->transfer_to_teacher_id;
                // Transfer courses
                Course::where('teacher_id', $id)->update(['teacher_id' => $transferToId]);
            }
        }
        
        $adminName = $request->user()->name;
        $teacherEmail = $teacher->email;
        $ipAddress = $request->ip();

        // Delete the teacher
        $teacher->delete();
        
        // Log activity
        \App\Models\AdminActivityLog::create([
            'admin_name' => $adminName,
            'action_type' => "Deleted Teacher: {$teacherEmail}",
            'deleted_count' => 1,
            'ip_address' => $ipAddress,
        ]);
        
        return response()->json([
            'message' => 'تم حذف حساب المعلم بنجاح.',
        ]);
    }

    /**
     * Get analytics statistics for a single student.
     */
    public function studentAnalytics(Request $request, $studentId)
    {
        $student = User::where('id', $studentId)->where('role', 'student')->firstOrFail();
        
        // Student Course Progress: Completed Videos count vs Total Videos count
        $totalVideos = \App\Models\Video::count();
        $completedVideos = \App\Models\VideoProgress::where('student_id', $studentId)
            ->where('completed', true)
            ->count();

        $watchTimeSeconds = \App\Models\VideoProgress::where('student_id', $studentId)
            ->sum('watched_seconds');

        // Exam and homework scores
        $attempts = \App\Models\StudentExam::with('exam')
            ->where('student_id', $studentId)
            ->get();

        $lastProgress = \App\Models\VideoProgress::where('student_id', $studentId)->latest('updated_at')->first();
        $lastExam = \App\Models\StudentExam::where('student_id', $studentId)->latest('updated_at')->first();
        
        $lastActivityDate = null;
        if ($lastProgress && $lastExam) {
            $lastActivityDate = $lastProgress->updated_at->gt($lastExam->updated_at) ? $lastProgress->updated_at : $lastExam->updated_at;
        } elseif ($lastProgress) {
            $lastActivityDate = $lastProgress->updated_at;
        } elseif ($lastExam) {
            $lastActivityDate = $lastExam->updated_at;
        }

        return response()->json([
            'student' => $student,
            'progress' => [
                'total_videos' => $totalVideos,
                'completed_videos' => $completedVideos,
                'completion_rate' => $totalVideos > 0 ? round(($completedVideos / $totalVideos) * 100, 2) : 0,
                'watch_time_minutes' => round($watchTimeSeconds / 60, 2),
            ],
            'exam_attempts' => $attempts,
            'last_activity' => $lastActivityDate ? $lastActivityDate->diffForHumans() : 'لا يوجد نشاط مؤخراً',
        ]);
    }

    /**
     * List all packages.
     */
    public function listPackages()
    {
        $packages = \App\Models\Package::with(['course.teacher', 'lessons'])
            ->withCount('enrollments')
            ->latest()
            ->get();

        return response()->json($packages);
    }

    /**
     * Update a package.
     */
    public function updatePackage(Request $request, $packageId)
    {
        $package = \App\Models\Package::findOrFail($packageId);

        $request->validate([
            'title' => 'required|string|max:255',
            'price' => 'required|numeric|min:0',
            'description' => 'nullable|string',
            'cover_image' => 'nullable|string',
            'package_thumbnail' => 'nullable|string',
            'lesson_ids' => 'required|array',
            'lesson_ids.*' => 'exists:lessons,id',
            'type' => 'required|string|in:bundle,month,revision',
        ]);

        return DB::transaction(function () use ($request, $package) {
            $package->update([
                'title' => $request->title,
                'price' => $request->price,
                'description' => $request->description,
                'cover_image' => $request->cover_image,
                'package_thumbnail' => $request->package_thumbnail,
                'type' => $request->type,
            ]);

            $package->lessons()->sync($request->lesson_ids);

            return response()->json($package->load('lessons'), 200);
        });
    }

    /**
     * Delete a package.
     */
    public function deletePackage(Request $request, $packageId)
    {
        \Log::info('DELETE PACKAGE REQUEST', [
            'package_id' => $packageId
        ]);

        try {
            $package = \App\Models\Package::find($packageId);

            \Log::info('PACKAGE FOUND', [
                'package' => $package
            ]);

            if (!$package) {
                return response()->json([
                    'success' => false,
                    'message' => 'Package not found'
                ], 404);
            }

            \Log::info('STARTING DELETE');

            \DB::beginTransaction();
            
            // Delete dependent records
            \DB::table('package_lessons')->where('package_id', $packageId)->delete();
            \DB::table('purchase_codes')->where('package_id', $packageId)->update(['package_id' => null]);
            \DB::table('enrollments')->where('package_id', $packageId)->update(['package_id' => null]);
            \DB::table('refund_logs')->where('package_id', $packageId)->update(['package_id' => null]);
            
            $package->delete();
            
            \DB::commit();

            \Log::info('DELETE SUCCESS');

            return response()->json(['message' => 'تم حذف الباقة المجمعة بنجاح'], 200);
        } catch (\Throwable $e) {
            if (\DB::transactionLevel() > 0) {
                \DB::rollBack();
            }
            \Log::error('DELETE FAILED', [
                'message' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);
            throw $e;
        }
    }

    /**
     * Get all available permissions dynamically.
     */
    public function listAllPermissions(Request $request)
    {
        // Enforce Super Admin check
        if (!$request->user()->is_super_admin && !$request->user()->hasPermission('admins.manage')) {
            return response()->json(['message' => 'عذراً، هذا الإجراء متاح فقط للمشرف العام.'], 403);
        }

        // Sync permissions from config
        $config = require base_path('config/permissions.php');
        $groups = $config['groups'] ?? [];
        $permissionsConfig = $config['permissions'] ?? [];
        
        foreach ($permissionsConfig as $key => $details) {
            $groupKey = $details['group'];
            \App\Models\Permission::updateOrCreate(
                ['key' => $key],
                [
                    'group_key' => $groupKey,
                    'group_label' => $groups[$groupKey] ?? $groupKey,
                    'label_ar' => $details['label'],
                ]
            );
        }
        
        // Clean up legacy permissions not in config
        \App\Models\Permission::whereNotIn('key', array_keys($permissionsConfig))->delete();

        $permissions = \App\Models\Permission::orderBy('group_key')->get();
        return response()->json($permissions);
    }

    /**
     * List all administrator users.
     */
    public function listAdmins(Request $request)
    {
        // Enforce Super Admin or admins.manage permission check
        if (!$request->user()->is_super_admin && !$request->user()->hasPermission('admins.manage')) {
            return response()->json(['message' => 'عذراً، هذا الإجراء متاح فقط للمشرف العام.'], 403);
        }

        $admins = User::where('role', 'admin')
            ->orderBy('is_super_admin', 'desc')
            ->latest()
            ->get();

        return response()->json($admins);
    }

    /**
     * Create a new administrator.
     */
    public function createAdmin(Request $request)
    {
        // Enforce Super Admin check
        if (!$request->user()->is_super_admin) {
            return response()->json(['message' => 'عذراً، هذا الإجراء متاح فقط للمشرف العام.'], 403);
        }

        $availablePermissionKeys = \App\Models\Permission::pluck('key')->toArray();
        if (empty($availablePermissionKeys)) {
            $config = require base_path('config/permissions.php');
            $availablePermissionKeys = array_keys($config['permissions'] ?? []);
        }

        $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users,email',
            'password' => 'required|string|min:6',
            'permissions' => 'required|array',
            'permissions.*' => 'string|in:' . implode(',', $availablePermissionKeys),
        ]);

        $admin = new User([
            'name' => $request->name,
            'email' => $request->email,
            'password' => Hash::make($request->password),
            'role' => 'admin',
            'is_super' => false,
            'is_super_admin' => false,
            'permissions' => $request->permissions,
            'must_change_password' => false,
        ]);
        \App\Services\UserApprovalService::setApprovalStatus($admin, 'approved');

        $adminName = $request->user()->name;
        $ipAddress = $request->ip();

        // Log activity
        \App\Models\AdminActivityLog::create([
            'admin_name' => $adminName,
            'action_type' => "Created Admin: {$admin->email}",
            'deleted_count' => 0,
            'ip_address' => $ipAddress,
        ]);

        return response()->json([
            'admin' => $admin,
            'message' => 'تم إنشاء حساب المشرف بنجاح.',
        ], 201);
    }

    /**
     * Update an administrator permissions/details.
     */
    public function updateAdmin(Request $request, $id)
    {
        // Enforce Super Admin check
        if (!$request->user()->is_super_admin) {
            return response()->json(['message' => 'عذراً، هذا الإجراء متاح فقط للمشرف العام.'], 403);
        }

        $admin = User::where('id', $id)->where('role', 'admin')->firstOrFail();

        // Prevent modifying Super Admin
        if ($admin->is_super_admin && $admin->id !== $request->user()->id) {
            return response()->json(['message' => 'لا يمكن تعديل صلاحيات المشرف العام الرئيسي.'], 403);
        }

        $availablePermissionKeys = \App\Models\Permission::pluck('key')->toArray();
        if (empty($availablePermissionKeys)) {
            $config = require base_path('config/permissions.php');
            $availablePermissionKeys = array_keys($config['permissions'] ?? []);
        }

        $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users,email,' . $id,
            'password' => 'nullable|string|min:6',
            'permissions' => 'required|array',
            'permissions.*' => 'string|in:' . implode(',', $availablePermissionKeys),
        ]);

        $admin->name = $request->name;
        $admin->email = $request->email;
        if ($request->filled('password')) {
            $admin->password = Hash::make($request->password);
        }
        
        // Only allow editing permissions if it is not the main super admin editing themselves
        if (!$admin->is_super_admin) {
            $admin->permissions = $request->permissions;
        }
        
        $admin->save();

        $adminName = $request->user()->name;
        $ipAddress = $request->ip();

        // Log activity
        \App\Models\AdminActivityLog::create([
            'admin_name' => $adminName,
            'action_type' => "Updated Admin: {$admin->email}",
            'deleted_count' => 0,
            'ip_address' => $ipAddress,
        ]);

        return response()->json([
            'admin' => $admin,
            'message' => 'تم تحديث بيانات المشرف بنجاح.',
        ]);
    }

    /**
     * Delete an administrator.
     */
    public function deleteAdmin(Request $request, $id)
    {
        // Enforce Super Admin check
        if (!$request->user()->is_super_admin) {
            return response()->json(['message' => 'عذراً، هذا الإجراء متاح فقط للمشرف العام.'], 403);
        }

        $admin = User::where('id', $id)->where('role', 'admin')->firstOrFail();

        if ($admin->is_super_admin) {
            return response()->json(['message' => 'لا يمكن حذف حساب المشرف العام الرئيسي.'], 403);
        }

        $adminName = $request->user()->name;
        $adminEmail = $admin->email;
        $ipAddress = $request->ip();

        $admin->delete();

        // Log activity
        \App\Models\AdminActivityLog::create([
            'admin_name' => $adminName,
            'action_type' => "Deleted Admin: {$adminEmail}",
            'deleted_count' => 1,
            'ip_address' => $ipAddress,
        ]);

        return response()->json([
            'message' => 'تم حذف حساب المشرف بنجاح.',
        ]);
    }

    /**
     * Toggle active/disabled status of an administrator.
     */
    public function toggleAdminStatus(Request $request, $id)
    {
        // Enforce Super Admin check
        if (!$request->user()->is_super_admin) {
            return response()->json(['message' => 'عذراً، هذا الإجراء متاح فقط للمشرف العام.'], 403);
        }

        $admin = User::where('id', $id)->where('role', 'admin')->firstOrFail();

        if ($admin->is_super_admin) {
            return response()->json(['message' => 'لا يمكن تعطيل حساب المشرف العام الرئيسي.'], 403);
        }

        $isActivating = $admin->approval_status !== 'approved';
        \App\Services\UserApprovalService::setApprovalStatus($admin, $isActivating ? 'approved' : 'disabled');

        $adminName = $request->user()->name;
        $ipAddress = $request->ip();

        // Log activity
        \App\Models\AdminActivityLog::create([
            'admin_name' => $adminName,
            'action_type' => ($isActivating ? 'Activated' : 'Deactivated') . " Admin: {$admin->email}",
            'deleted_count' => 0,
            'ip_address' => $ipAddress,
        ]);

        return response()->json([
            'admin' => $admin,
            'message' => $isActivating ? 'تم تفعيل حساب المشرف بنجاح.' : 'تم تعطيل حساب المشرف بنجاح.',
        ]);
    }

    /**
     * Reset the platform for a new academic year (Canonical Service).
     */
    public function resetYear(Request $request, AcademicYearResetService $resetService)
    {
        $confirmation = $request->input('confirmation', '');
        $result = $resetService->executeReset($request->user(), $confirmation, $request->ip());

        return response()->json([
            'success' => $result['success'],
            'message' => $result['message'],
            'archive_file' => $result['archive_file'] ?? null,
            'affected_counts' => $result['affected_counts'] ?? null,
            'audit_report' => $result['audit_report'] ?? null,
        ], $result['status']);
    }

    /**
     * Bulk delete all students with safety protections.
     */
    public function bulkDeleteStudents(Request $request)
    {
        if (!$request->user() || !$request->user()->is_super_admin) {
            return response()->json(['message' => 'عذراً، هذا الإجراء متاح فقط للمشرف العام الرئيسي.'], 403);
        }

        $adminName = $request->user()->name;
        $ipAddress = $request->ip();

        return DB::transaction(function () use ($request, $adminName, $ipAddress) {
            $studentIds = User::where('role', 'student')->pluck('id')->toArray();
            $deletedCount = count($studentIds);

            if ($deletedCount > 0) {
                // Delete student answers
                DB::table('student_answers')
                    ->whereIn('student_exam_id', function ($query) use ($studentIds) {
                        $query->select('id')->from('student_exams')->whereIn('student_id', $studentIds);
                    })->delete();

                // Delete student exams
                DB::table('student_exams')->whereIn('student_id', $studentIds)->delete();

                // Delete exam purchases
                DB::table('exam_purchases')->whereIn('student_id', $studentIds)->delete();

                // Delete enrollments
                DB::table('enrollments')->whereIn('student_id', $studentIds)->delete();

                // Delete watch history
                DB::table('video_progresses')->whereIn('student_id', $studentIds)->delete();

                // Delete wallet transactions
                DB::table('wallet_transactions')
                    ->whereIn('wallet_id', function ($query) use ($studentIds) {
                        $query->select('id')->from('wallets')->whereIn('student_id', $studentIds);
                    })->delete();

                // Delete wallets
                DB::table('wallets')->whereIn('student_id', $studentIds)->delete();

                // Delete notifications if table exists
                if (\Illuminate\Support\Facades\Schema::hasTable('notifications')) {
                    DB::table('notifications')
                        ->where('notifiable_type', 'App\Models\User')
                        ->whereIn('notifiable_id', $studentIds)
                        ->delete();
                }

                // Delete tokens
                DB::table('personal_access_tokens')
                    ->where('tokenable_type', 'App\Models\User')
                    ->whereIn('tokenable_id', $studentIds)
                    ->delete();

                // Delete student accounts
                User::whereIn('id', $studentIds)->delete();
            }

            // Log activity
            \App\Models\AdminActivityLog::create([
                'admin_name' => $adminName,
                'action_type' => 'Deleted Students',
                'deleted_count' => $deletedCount,
                'ip_address' => $ipAddress,
            ]);

            return response()->json([
                'message' => 'تم حذف جميع الطلاب بنجاح وبشكل نهائي.',
                'deleted_count' => $deletedCount,
            ]);
        });
    }

    /**
     * Bulk delete all teachers with safety protections.
     */
    public function bulkDeleteTeachers(Request $request)
    {
        if (!$request->user() || !$request->user()->is_super_admin) {
            return response()->json(['message' => 'عذراً، هذا الإجراء متاح فقط للمشرف العام الرئيسي.'], 403);
        }

        $coursesCount = Course::count();
        if ($coursesCount > 0) {
            $courses = Course::with('teacher')->get();
            $courseDetails = $courses->map(function ($course) {
                return [
                    'id' => $course->id,
                    'title' => $course->title,
                    'teacher_name' => $course->teacher ? $course->teacher->name : 'غير محدد'
                ];
            });

            return response()->json([
                'error_type' => 'courses_exist',
                'message' => 'لا يمكن حذف المعلمين لوجود كورسات نشطة مرتبطة بهم. يرجى حذف الكورسات أولاً.',
                'courses' => $courseDetails
            ], 422);
        }

        $adminName = $request->user()->name;
        $ipAddress = $request->ip();

        return DB::transaction(function () use ($request, $adminName, $ipAddress) {
            $teacherIds = User::where('role', 'teacher')->pluck('id')->toArray();
            $deletedCount = count($teacherIds);

            if ($deletedCount > 0) {
                // Delete tokens
                DB::table('personal_access_tokens')
                    ->where('tokenable_type', 'App\Models\User')
                    ->whereIn('tokenable_id', $teacherIds)
                    ->delete();

                // Delete teacher accounts (this deletes profiles and permissions since they are on the users table)
                User::whereIn('id', $teacherIds)->delete();
            }

            // Log activity
            \App\Models\AdminActivityLog::create([
                'admin_name' => $adminName,
                'action_type' => 'Deleted Teachers',
                'deleted_count' => $deletedCount,
                'ip_address' => $ipAddress,
            ]);

            return response()->json([
                'message' => 'تم حذف جميع المعلمين بنجاح وبشكل نهائي.',
                'deleted_count' => $deletedCount,
            ]);
        });
    }

    /**
     * Bulk delete all codes with safety protections.
     */
    public function bulkDeleteCodes(Request $request)
    {
        if (!$request->user() || !$request->user()->is_super_admin) {
            return response()->json(['message' => 'عذراً، هذا الإجراء متاح فقط للمشرف العام الرئيسي.'], 403);
        }

        $adminName = $request->user()->name;
        $ipAddress = $request->ip();

        return DB::transaction(function () use ($request, $adminName, $ipAddress) {
            $deletedCount = DB::table('purchase_codes')->count();

            // Delete all codes
            DB::table('purchase_codes')->delete();

            // Log activity
            \App\Models\AdminActivityLog::create([
                'admin_name' => $adminName,
                'action_type' => 'Deleted Codes',
                'deleted_count' => $deletedCount,
                'ip_address' => $ipAddress,
            ]);

            return response()->json([
                'message' => 'تم حذف جميع الأكواد بنجاح وبشكل نهائي.',
                'deleted_count' => $deletedCount,
            ]);
        });
    }

    /**
     * Delete Course (Admin Flow).
     */
    public function deleteCourse(Request $request, $id)
    {
        $course = Course::findOrFail($id);

        $isLinked = \DB::table('course_bundle_items')->where('child_id', $id)->exists();
        if ($isLinked) {
            return response()->json([
                'message' => "هذا الكورس مستخدم داخل كورس مجمع.\nلا يمكن حذفه قبل إزالة الربط."
            ], 400);
        }

        $hasFinancialRecords = \App\Models\MoneyLedger::where('course_id', $id)->exists()
            || \App\Models\PaymentHistory::where('course_id', $id)->exists()
            || Enrollment::where('course_id', $id)->exists();

        if ($hasFinancialRecords) {
            if ($request->boolean('archive') && \Illuminate\Support\Facades\Schema::hasColumn('courses', 'deleted_at')) {
                $course->is_published = false;
                $course->deleted_at = now();
                $course->save();

                \App\Models\AdminActivityLog::create([
                    'admin_name' => $request->user()->name,
                    'action_type' => "Archived Course (Soft Delete): {$course->title}",
                    'deleted_count' => 1,
                    'ip_address' => $request->ip(),
                ]);

                return response()->json([
                    'message' => 'تمت أرشفة الكورس (حذف ناعم) مع الحفاظ على كافة السجلات المالية المرتبطة به.',
                    'archived' => true,
                ]);
            }

            return response()->json([
                'message' => 'لا يمكن حذف هذا الكورس نهائياً لوجود مبيعات أو سجلات مالية أو اشتراكات مرتبطة به. يمكنك إلغاء نشره أو أرشفته بدلاً من الحذف للحفاظ على السجل المالي.',
                'has_financial_records' => true,
            ], 422);
        }

        $adminName = $request->user()->name;
        $courseTitle = $course->title;
        $ipAddress = $request->ip();

        $course->delete();

        // Log activity
        \App\Models\AdminActivityLog::create([
            'admin_name' => $adminName,
            'action_type' => "Deleted Course: {$courseTitle}",
            'deleted_count' => 1,
            'ip_address' => $ipAddress,
        ]);

        return response()->json([
            'message' => 'تم حذف الكورس بنجاح.',
        ]);
    }

    /**
     * View all activity logs (Super Admin only).
     */
    public function activityLogs(Request $request)
    {
        if (!$request->user()->is_super_admin) {
            return response()->json(['message' => 'عذراً، هذا الإجراء متاح فقط للمشرف العام.'], 403);
        }

        $logs = \App\Models\AdminActivityLog::latest()->get();
        return response()->json($logs);
    }

    /**
     * Get student enrollments for refund management.
     */
    public function studentEnrollments($studentId)
    {
        $enrollments = Enrollment::with(['course.teacher', 'package', 'lesson'])
            ->where('student_id', $studentId)
            ->latest()
            ->get();
        return response()->json($enrollments);
    }

    /**
     * Refund student enrollment (Purchase Reversal System).
     */
    public function refundEnrollment(Request $request, $enrollmentId)
    {
        $enrollment = Enrollment::with(['course', 'package', 'lesson'])->findOrFail($enrollmentId);
        $studentId = $enrollment->student_id;
        $admin = $request->user();

        return DB::transaction(function () use ($enrollment, $studentId, $admin, $request) {
            $wallet = Wallet::firstOrCreate(['student_id' => $studentId], ['balance' => 0.00]);
            
            $amount = 0.00;
            if ($enrollment->package_id) {
                // Refund package
                $amount = $enrollment->package->price;
                // Try to find exact transaction amount
                $tx = WalletTransaction::where('wallet_id', $wallet->id)
                    ->where('type', 'purchase')
                    ->where('reference_id', $enrollment->package_id)
                    ->where('description', 'like', '%باقة%')
                    ->latest()
                    ->first();
                if ($tx) {
                    $amount = $tx->amount;
                }
            } elseif ($enrollment->lesson_id) {
                // Refund lesson
                $amount = $enrollment->lesson->price ?: 0.00;
                // Try to find exact transaction amount
                $tx = WalletTransaction::where('wallet_id', $wallet->id)
                    ->where('type', 'purchase')
                    ->where('reference_id', $enrollment->lesson_id)
                    ->where(function($q) {
                        $q->where('description', 'like', '%محاضرة%')
                          ->orWhere('description', 'like', '%درس%');
                    })
                    ->latest()
                    ->first();
                if ($tx) {
                    $amount = $tx->amount;
                }
            } else {
                // Refund course
                $amount = $enrollment->course->final_price;
                $tx = WalletTransaction::where('wallet_id', $wallet->id)
                    ->where('type', 'purchase')
                    ->where('reference_id', $enrollment->course_id)
                    ->where('description', 'like', '%كورس%')
                    ->latest()
                    ->first();
                if ($tx) {
                    $amount = $tx->amount;
                }
            }

            // Remove student access by deleting enrollment
            $enrollment->delete();

            // Create Wallet Transaction
            $desc = $enrollment->package_id 
                ? 'إرجاع قيمة باقة: ' . $enrollment->package->title 
                : ($enrollment->lesson_id 
                    ? 'إرجاع قيمة درس: ' . $enrollment->lesson->title 
                    : 'إرجاع قيمة كورس: ' . $enrollment->course->title);

            $refId = $enrollment->package_id ?: ($enrollment->lesson_id ?: $enrollment->course_id);
            
            WalletTransaction::create([
                'wallet_id' => $wallet->id,
                'type' => 'refund',
                'amount' => $amount,
                'description' => $desc . ' بواسطة المسؤول (استرجاع إداري)',
                'reference_id' => $refId,
            ]);

            // Create Reversing Financial Entries for Audit Trail
            $teacherId = $enrollment->course 
                ? $enrollment->course->teacher_id 
                : ($enrollment->package && $enrollment->package->course 
                    ? $enrollment->package->course->teacher_id 
                    : ($enrollment->lesson ? $enrollment->lesson->teacher_id : null));

            if ($teacherId) {
                $ph = \App\Models\PaymentHistory::where('student_id', $studentId)
                    ->where('teacher_id', $teacherId)
                    ->where('course_id', $enrollment->course_id)
                    ->where('package_id', $enrollment->package_id)
                    ->where('lesson_id', $enrollment->lesson_id)
                    ->where('status', 'paid')
                    ->latest()
                    ->first();

                if ($ph) {
                    $ph->update(['status' => 'refunded']);

                    $te = \App\Models\TeacherEarning::where('student_id', $studentId)
                        ->where('teacher_id', $teacherId)
                        ->where('course_id', $enrollment->course_id)
                        ->where('package_id', $enrollment->package_id)
                        ->where('lesson_id', $enrollment->lesson_id)
                        ->latest()
                        ->first();

                    $pe = \App\Models\PlatformEarning::where('student_id', $studentId)
                        ->where('teacher_id', $teacherId)
                        ->where('course_id', $enrollment->course_id)
                        ->where('package_id', $enrollment->package_id)
                        ->where('lesson_id', $enrollment->lesson_id)
                        ->latest()
                        ->first();

                    $origLedger = \App\Models\MoneyLedger::where('source_table', 'payment_histories')
                        ->where('source_id', $ph->id)
                        ->first();

                    $amountPiasters = (int) round(((float) $amount) * 100);
                    if ($origLedger) {
                        $teacherPiasters = (int) $origLedger->teacher_share_piasters;
                        $platformPiasters = (int) $origLedger->platform_share_piasters;
                        $teacherAmount = round($teacherPiasters / 100, 2);
                        $platformAmount = round($platformPiasters / 100, 2);
                    } else {
                        $rate = $ph->commission_rate !== null
                            ? (float) $ph->commission_rate
                            : \App\Services\MoneyLedgerService::resolveCommissionRate((int) $teacherId);
                        $platformPiasters = $pe
                            ? (int) round(((float) $pe->amount) * 100)
                            : (int) round($amountPiasters * ($rate / 100));
                        $teacherPiasters = $te
                            ? (int) round(((float) $te->amount) * 100)
                            : ($amountPiasters - $platformPiasters);
                        $teacherAmount = round($teacherPiasters / 100, 2);
                        $platformAmount = round($platformPiasters / 100, 2);
                    }

                    // Reversing Payment History
                    $revPh = \App\Models\PaymentHistory::create([
                        'student_id' => $studentId,
                        'teacher_id' => $teacherId,
                        'amount' => -$amount,
                        'commission_rate' => $ph->commission_rate ?? 0,
                        'course_id' => $enrollment->course_id,
                        'package_id' => $enrollment->package_id,
                        'lesson_id' => $enrollment->lesson_id,
                        'purchase_code_id' => $ph->purchase_code_id,
                        'payment_method' => $ph->payment_method,
                        'status' => 'refunded',
                    ]);

                    // Reversing Money Ledger entry (keeps single source of truth exact on refunds)
                    if ($amountPiasters > 0) {
                        \App\Services\MoneyLedgerService::recordEvent([
                            'event_type' => 'refund',
                            'amount_paid_piasters' => -$amountPiasters,
                            'teacher_share_piasters' => -$teacherPiasters,
                            'platform_share_piasters' => -$platformPiasters,
                            'teacher_id' => $teacherId,
                            'student_id' => $studentId,
                            'course_id' => $enrollment->course_id,
                            'package_id' => $enrollment->package_id,
                            'lesson_id' => $enrollment->lesson_id,
                            'purchase_code_id' => $ph->purchase_code_id,
                            'payment_method' => $ph->payment_method,
                            'funding_source' => $origLedger?->funding_source,
                            'source_table' => 'payment_histories',
                            'source_id' => $revPh->id,
                            'description' => 'إلغاء واسترجاع عملية شراء ورصيد المحفظة',
                            'occurred_at' => now(),
                        ]);
                    }

                    // Reversing Teacher Earning
                    \App\Models\TeacherEarning::create([
                        'teacher_id' => $teacherId,
                        'amount' => -$teacherAmount,
                        'course_id' => $enrollment->course_id,
                        'package_id' => $enrollment->package_id,
                        'lesson_id' => $enrollment->lesson_id,
                        'purchase_code_id' => $ph->purchase_code_id,
                        'student_id' => $studentId,
                        'source' => 'reversal',
                        'status' => 'completed',
                        'description' => 'إلغاء واسترجاع عملية شراء ورصيد المحفظة',
                    ]);

                    // Reversing Platform Earning
                    \App\Models\PlatformEarning::create([
                        'teacher_id' => $teacherId,
                        'amount' => -$platformAmount,
                        'course_id' => $enrollment->course_id,
                        'package_id' => $enrollment->package_id,
                        'lesson_id' => $enrollment->lesson_id,
                        'purchase_code_id' => $ph->purchase_code_id,
                        'student_id' => $studentId,
                        'source' => 'reversal',
                        'description' => 'إلغاء واسترجاع عملية شراء ورصيد المحفظة',
                    ]);
                }
            }

            // Save Refund Log
            \App\Models\RefundLog::create([
                'student_id' => $studentId,
                'course_id' => $enrollment->course_id,
                'package_id' => $enrollment->package_id,
                'lesson_id' => $enrollment->lesson_id,
                'amount' => $amount,
                'admin_id' => $admin->id,
            ]);

            // Create Financial Audit Log Entry
            \App\Models\FinancialAuditLog::create([
                'admin_id' => $admin->id,
                'admin_name' => $admin->name,
                'action' => "Refund Enrollment (Student ID: {$studentId})",
                'previous_value' => "Paid Amount: {$amount} EGP",
                'new_value' => "Reversing transaction written: -{$amount} EGP",
                'reason' => "إلغاء اشتراك واسترجاع مالي للمحفظة",
                'ip_address' => $request->ip(),
            ]);

            // Save Admin Activity Log
            \App\Models\AdminActivityLog::create([
                'admin_name' => $admin->name,
                'action_type' => "Wallet Adjustment (Refund/Cancel: {$amount} ج.م) to Student ID: {$studentId}",
                'deleted_count' => 0,
                'ip_address' => $request->ip(),
            ]);

            // Recalculate balance using dynamic transaction ledger and save it
            $wallet->balance = $wallet->getBalanceAttribute(null);
            $wallet->save();

            return response()->json([
                'message' => 'تم إلغاء الاشتراك وإعادة المبلغ إلى محفظة الطالب بنجاح.',
                'balance' => $wallet->balance,
            ]);
        });
    }

    /**
     * Adjust student wallet balance (Admin Wallet Control).
     */
    public function adjustStudentWallet(Request $request, $studentId)
    {
        $validated = $request->validate([
            'action' => 'required|string|in:increase,decrease',
            'amount' => 'required|numeric|min:0.01',
            'reason' => 'required|string|min:3|max:500',
            'category' => 'required|string|in:gift,compensation,cash_received,test,correction',
            'receipt_reference' => 'nullable|string|max:128',
            'description' => 'nullable|string|max:500',
        ], [
            'reason.required' => 'يرجى إدخال سبب التعديل المالي للمحفظة (إلزامي لأغراض الشفافية والمراجعة).',
            'reason.min' => 'سبب التعديل يجب ألا يقل عن 3 أحرف.',
            'category.required' => 'يرجى تحديد تصنيف التعديل (هدية، تعويض، إيداع نقدي مستلم، اختبار، تصحيح).',
            'category.in' => 'تصنيف التعديل غير صالح.',
            'amount.min' => 'يجب إدخال مبلغ موجب أكبر من صفر.',
        ]);

        $action = $validated['action'];
        $amount = round((float) $validated['amount'], 2);
        $reason = trim((string) $validated['reason']);
        $category = $validated['category'];
        $receiptRef = isset($validated['receipt_reference']) ? trim((string) $validated['receipt_reference']) : null;
        $admin = $request->user();

        $categoryLabels = [
            'gift' => 'هدية',
            'compensation' => 'تعويض',
            'cash_received' => 'إيداع نقدي مستلم',
            'test' => 'اختبار',
            'correction' => 'تصحيح',
        ];
        $cashStatus = match ($category) {
            'cash_received' => 'cash',
            'test' => 'test',
            default => 'non_cash',
        };
        $catLabel = $categoryLabels[$category] ?? $category;

        return DB::transaction(function () use ($studentId, $action, $amount, $reason, $category, $catLabel, $cashStatus, $receiptRef, $admin, $request) {
            $wallet = Wallet::where('student_id', $studentId)->lockForUpdate()->first();
            if (!$wallet) {
                $wallet = Wallet::create(['student_id' => $studentId, 'balance' => 0.00]);
            }

            $balanceBefore = round((float) $wallet->balance, 2);

            if ($action === 'increase') {
                $balanceAfter = round($balanceBefore + $amount, 2);
                $wallet->balance = $balanceAfter;
                $wallet->save();

                $desc = $request->description
                    ?: "إضافة رصيد إداري ({$catLabel}): {$reason} — بواسطة المسؤول {$admin->name}";

                $tx = \App\Services\MoneyLedgerService::createWalletMovement([
                    'wallet_id' => $wallet->id,
                    'type' => 'recharge',
                    'source_type' => 'admin_credit',
                    'cash_status' => $cashStatus,
                    'category' => $category,
                    'amount' => $amount,
                    'balance_before' => $balanceBefore,
                    'balance_after' => $balanceAfter,
                    'description' => $desc,
                    'reason' => $reason,
                    'receipt_reference' => $receiptRef,
                    'admin_id' => $admin->id,
                    'admin_name' => $admin->name,
                    'reference_id' => null,
                ]);
            } else {
                if ($balanceBefore < $amount) {
                    return response()->json(['message' => 'رصيد المحفظة الحالي (' . $balanceBefore . ' ج.م) أقل من القيمة المراد خصمها.'], 422);
                }

                $balanceAfter = round($balanceBefore - $amount, 2);
                $wallet->balance = $balanceAfter;
                $wallet->save();

                $desc = $request->description
                    ?: "خصم رصيد إداري ({$catLabel}): {$reason} — بواسطة المسؤول {$admin->name}";

                $tx = \App\Services\MoneyLedgerService::createWalletMovement([
                    'wallet_id' => $wallet->id,
                    'type' => 'purchase',
                    'source_type' => 'admin_debit',
                    'cash_status' => $cashStatus,
                    'category' => $category,
                    'amount' => $amount,
                    'balance_before' => $balanceBefore,
                    'balance_after' => $balanceAfter,
                    'description' => $desc,
                    'reason' => $reason,
                    'receipt_reference' => $receiptRef,
                    'admin_id' => $admin->id,
                    'admin_name' => $admin->name,
                    'reference_id' => null,
                ]);
            }

            // Log activity
            \App\Models\FinancialAuditLog::create([
                'admin_id' => $admin->id,
                'admin_name' => $admin->name,
                'action' => "Student Wallet Adjustment ({$action} / {$category}) (Student ID: {$studentId})",
                'previous_value' => "Balance: {$balanceBefore} EGP",
                'new_value' => "Balance: {$balanceAfter} EGP (Adjustment: " . ($action === 'increase' ? "+{$amount}" : "-{$amount}") . " EGP, CashStatus: {$cashStatus})",
                'reason' => $reason,
                'ip_address' => $request->ip(),
            ]);

            \App\Models\AdminActivityLog::create([
                'admin_name' => $admin->name,
                'action_type' => "Wallet Adjustment ({$action}: {$amount} ج.م | {$catLabel}: {$reason}) for Student ID: {$studentId}",
                'deleted_count' => 0,
                'ip_address' => $request->ip(),
            ]);

            return response()->json([
                'message' => 'تم تعديل محفظة الطالب بنجاح.',
                'balance' => $wallet->balance,
                'balance_before' => $balanceBefore,
                'balance_after' => $balanceAfter,
                'transaction' => $tx,
            ]);
        });
    }

    /**
     * Refund a paid exam purchase (Purchase Reversal System for Exams).
     */
    public function refundExamPurchase(Request $request, $examPurchaseId)
    {
        $purchase = \App\Models\ExamPurchase::with(['exam.lesson.unit.course'])->findOrFail($examPurchaseId);
        $studentId = $purchase->student_id;
        $exam = $purchase->exam;
        $admin = $request->user();

        return DB::transaction(function () use ($purchase, $studentId, $exam, $admin, $request) {
            $wallet = Wallet::firstOrCreate(['student_id' => $studentId], ['balance' => 0.00]);
            
            $amount = (float)$exam->price;
            $tx = WalletTransaction::where('wallet_id', $wallet->id)
                ->where('type', 'purchase')
                ->where('reference_id', $exam->id)
                ->where('description', 'like', '%امتحان%')
                ->latest()
                ->first();
            if ($tx) {
                $amount = (float)$tx->amount;
            }

            // Remove exam purchase
            $purchase->delete();

            // Create Wallet Transaction
            WalletTransaction::create([
                'wallet_id' => $wallet->id,
                'type' => 'refund',
                'amount' => $amount,
                'description' => 'إرجاع قيمة امتحان: ' . $exam->title . ' بواسطة المسؤول (استرجاع إداري)',
                'reference_id' => $exam->id,
            ]);

            // Teacher ID
            $lesson = $exam->lesson;
            $courseId = ($lesson && $lesson->unit) ? $lesson->unit->course_id : null;
            $teacherId = ($lesson && $lesson->unit && $lesson->unit->course) ? $lesson->unit->course->teacher_id : null;

            if ($teacherId) {
                $ph = \App\Models\PaymentHistory::where('student_id', $studentId)
                    ->where('teacher_id', $teacherId)
                    ->where('exam_id', $exam->id)
                    ->where('status', 'paid')
                    ->latest()
                    ->first();

                if ($ph) {
                    $ph->update(['status' => 'refunded']);

                    $te = \App\Models\TeacherEarning::where('student_id', $studentId)
                        ->where('teacher_id', $teacherId)
                        ->where('exam_id', $exam->id)
                        ->latest()
                        ->first();

                    $pe = \App\Models\PlatformEarning::where('student_id', $studentId)
                        ->where('teacher_id', $teacherId)
                        ->where('exam_id', $exam->id)
                        ->latest()
                        ->first();

                    $origLedger = \App\Models\MoneyLedger::where('source_table', 'payment_histories')
                        ->where('source_id', $ph->id)
                        ->first();
                    if (!$origLedger) {
                        $origLedger = \App\Models\MoneyLedger::where('source_table', 'exam_purchases')
                            ->where('source_id', $purchase->id)
                            ->first();
                    }

                    $amountPiasters = (int) round(((float) $amount) * 100);
                    if ($origLedger) {
                        $teacherPiasters = (int) $origLedger->teacher_share_piasters;
                        $platformPiasters = (int) $origLedger->platform_share_piasters;
                        $teacherAmount = round($teacherPiasters / 100, 2);
                        $platformAmount = round($platformPiasters / 100, 2);
                    } else {
                        $rate = $ph->commission_rate !== null
                            ? (float) $ph->commission_rate
                            : \App\Services\MoneyLedgerService::resolveCommissionRate((int) $teacherId);
                        $platformPiasters = $pe
                            ? (int) round(((float) $pe->amount) * 100)
                            : (int) round($amountPiasters * ($rate / 100));
                        $teacherPiasters = $te
                            ? (int) round(((float) $te->amount) * 100)
                            : ($amountPiasters - $platformPiasters);
                        $teacherAmount = round($teacherPiasters / 100, 2);
                        $platformAmount = round($platformPiasters / 100, 2);
                    }

                    // Reversing Payment History
                    $revPh = \App\Models\PaymentHistory::create([
                        'student_id' => $studentId,
                        'teacher_id' => $teacherId,
                        'amount' => -$amount,
                        'commission_rate' => $ph->commission_rate ?? 0,
                        'course_id' => $courseId,
                        'package_id' => null,
                        'lesson_id' => $lesson ? $lesson->id : null,
                        'exam_id' => $exam->id,
                        'purchase_code_id' => $ph->purchase_code_id,
                        'payment_method' => $ph->payment_method,
                        'status' => 'refunded',
                    ]);

                    if ($amountPiasters > 0) {
                        \App\Services\MoneyLedgerService::recordEvent([
                            'event_type' => 'refund',
                            'amount_paid_piasters' => -$amountPiasters,
                            'teacher_share_piasters' => -$teacherPiasters,
                            'platform_share_piasters' => -$platformPiasters,
                            'teacher_id' => $teacherId,
                            'student_id' => $studentId,
                            'course_id' => $courseId,
                            'lesson_id' => $lesson ? $lesson->id : null,
                            'exam_id' => $exam->id,
                            'purchase_code_id' => $ph->purchase_code_id,
                            'payment_method' => $ph->payment_method,
                            'funding_source' => $origLedger?->funding_source,
                            'source_table' => 'payment_histories',
                            'source_id' => $revPh->id,
                            'description' => 'إلغاء واسترجاع عملية شراء امتحان مدفوع ورصيد المحفظة',
                            'occurred_at' => now(),
                        ]);
                    }

                    // Reversing Teacher Earning
                    \App\Models\TeacherEarning::create([
                        'teacher_id' => $teacherId,
                        'amount' => -$teacherAmount,
                        'course_id' => $courseId,
                        'package_id' => null,
                        'lesson_id' => $lesson ? $lesson->id : null,
                        'exam_id' => $exam->id,
                        'purchase_code_id' => $ph->purchase_code_id,
                        'student_id' => $studentId,
                        'source' => 'reversal',
                        'status' => 'completed',
                        'description' => 'إلغاء واسترجاع عملية شراء امتحان مدفوع ورصيد المحفظة',
                    ]);

                    // Reversing Platform Earning
                    \App\Models\PlatformEarning::create([
                        'teacher_id' => $teacherId,
                        'amount' => -$platformAmount,
                        'course_id' => $courseId,
                        'package_id' => null,
                        'lesson_id' => $lesson ? $lesson->id : null,
                        'exam_id' => $exam->id,
                        'purchase_code_id' => $ph->purchase_code_id,
                        'student_id' => $studentId,
                        'source' => 'reversal',
                        'description' => 'إلغاء واسترجاع عملية شراء امتحان مدفوع ورصيد المحفظة',
                    ]);
                }
            }

            // Save Refund Log
            \App\Models\RefundLog::create([
                'student_id' => $studentId,
                'course_id' => $courseId,
                'package_id' => null,
                'lesson_id' => $lesson ? $lesson->id : null,
                'exam_id' => $exam->id,
                'amount' => $amount,
                'admin_id' => $admin->id,
            ]);

            // Create Financial Audit Log Entry
            \App\Models\FinancialAuditLog::create([
                'admin_id' => $admin->id,
                'admin_name' => $admin->name,
                'action' => "Refund Exam Purchase (Student ID: {$studentId}, Exam ID: {$exam->id})",
                'previous_value' => "Paid Amount: {$amount} EGP",
                'new_value' => "Reversing transaction written: -{$amount} EGP",
                'reason' => "إلغاء شراء امتحان واسترجاع مالي للمحفظة",
                'ip_address' => $request->ip(),
            ]);

            // Save Admin Activity Log
            \App\Models\AdminActivityLog::create([
                'admin_name' => $admin->name,
                'action_type' => "Wallet Adjustment (Refund/Cancel Exam: {$amount} ج.م) to Student ID: {$studentId}",
                'deleted_count' => 0,
                'ip_address' => $request->ip(),
            ]);

            // Recalculate balance using dynamic transaction ledger and save it
            $wallet->balance = $wallet->getBalanceAttribute(null);
            $wallet->save();

            return response()->json([
                'message' => 'تم إلغاء شراء الامتحان وإعادة المبلغ إلى محفظة الطالب بنجاح.',
                'balance' => $wallet->balance,
            ]);
        });
    }

    /**
     * Get refund logs (Refund history).
     */
    public function refundLogs()
    {
        $logs = \App\Models\RefundLog::with(['student', 'course', 'package', 'lesson', 'exam', 'admin'])
            ->latest()
            ->get();
        return response()->json($logs);
    }

    /**
     * List all users with active sessions.
     */
    public function listActiveSessions(\Illuminate\Http\Request $request)
    {
        $users = User::whereNotNull('session_token')
            ->select('id', 'name', 'email', 'role', 'device_id', 'last_activity')
            ->orderBy('last_activity', 'desc')
            ->get();
        return response()->json($users);
    }

    /**
     * Force logout of a specific user.
     */
    public function forceLogoutSession(\Illuminate\Http\Request $request, $id)
    {
        $user = User::findOrFail($id);
        
        // Delete all Sanctum tokens
        $user->tokens()->delete();
        
        // Clear session token
        $user->update([
            'session_token' => null,
            'device_id' => null,
            'last_activity' => null,
        ]);

        return response()->json(['message' => "تم إنهاء الجلسة وتسجيل خروج المستخدم {$user->name} بنجاح."]);
    }

    /**
     * Force logout of all active sessions except current admin.
     */
    public function forceLogoutAllSessions(\Illuminate\Http\Request $request)
    {
        $currentAdminId = $request->user()->id;

        // Fetch all users with session tokens except the current admin
        $users = User::whereNotNull('session_token')
            ->where('id', '!=', $currentAdminId)
            ->get();

        foreach ($users as $user) {
            $user->tokens()->delete();
            $user->update([
                'session_token' => null,
                'device_id' => null,
                'last_activity' => null,
            ]);
        }

        return response()->json(['message' => 'تم إنهاء جميع الجلسات النشطة بنجاح (باستثنائك).']);
    }

    /**
     * Get Bunny Stream dashboard stats for administrators.
     */
    public function bunnyDashboard(Request $request)
    {
        // 1. Fetch total Bunny storage usage (sum of all videos size)
        $totalBytes = \App\Models\Video::sum('bunny_size_bytes');
        $totalGb = round($totalBytes / (1024 * 1024 * 1024), 4);

        // 2. Fetch usage per teacher
        $teachers = User::where('role', 'teacher')
            ->with(['teacherSubscription.plan'])
            ->get()
            ->map(function ($teacher) {
                // Ensure storage metrics are populated
                $usedGb = (float) ($teacher->bunny_storage_used_gb ?? 0.00);
                
                // Let's retrieve limits from subscription or default
                $subscription = $teacher->teacherSubscription;
                $limitGb = 10.00;
                if ($subscription) {
                    $planLimit = 10.00;
                    if ($subscription->plan) {
                        $planSlug = strtolower($subscription->plan->slug ?? '');
                        $planLimit = match($planSlug) {
                            'starter' => 10.00,
                            'basic' => 25.00,
                            'pro' => 50.00,
                            'academy' => 100.00,
                            default => floatval($subscription->plan->video_storage_gb ?? $subscription->plan->max_storage_gb ?? 10.00)
                        };
                    }
                    $overrideStorage = \DB::table('teacher_resource_overrides')->where('teacher_id', $teacher->id)->value('extra_storage_gb') ?? 0;
                    $limitGb = $planLimit + $overrideStorage;
                }
                
                // Keep DB aligned
                if ($teacher->bunny_storage_limit_gb != $limitGb) {
                    $teacher->update(['bunny_storage_limit_gb' => $limitGb]);
                }

                $planName = $subscription && $subscription->plan ? $subscription->plan->name : 'Starter';
                
                $videoCount = \App\Models\Video::whereHas('lesson.unit.course', function ($q) use ($teacher) {
                    $q->where('teacher_id', $teacher->id);
                })->count();

                return [
                    'id' => $teacher->id,
                    'name' => $teacher->name,
                    'email' => $teacher->email,
                    'plan_name' => $planName,
                    'bunny_storage_used_gb' => $usedGb,
                    'bunny_storage_limit_gb' => $limitGb,
                    'used_percentage' => $limitGb > 0 ? min(100, round(($usedGb / $limitGb) * 100, 2)) : 0,
                    'video_count' => $videoCount,
                ];
            });

        // 3. Top storage consumers
        $topConsumers = $teachers->sortByDesc('bunny_storage_used_gb')->values()->take(5);

        // 4. Largest videos
        $largestVideos = \App\Models\Video::with(['lesson.unit.course.teacher'])
            ->orderBy('bunny_size_bytes', 'desc')
            ->take(10)
            ->get()
            ->map(function ($video) {
                $course = $video->lesson->unit->course ?? null;
                $teacher = $course->teacher ?? null;
                return [
                    'id' => $video->id,
                    'title' => $video->title,
                    'bunny_video_id' => $video->bunny_video_id,
                    'bunny_size_bytes' => $video->bunny_size_bytes,
                    'bunny_size_gb' => round($video->bunny_size_bytes / (1024 * 1024 * 1024), 4),
                    'bunny_status' => $video->bunny_status,
                    'course_title' => $course ? $course->title : 'N/A',
                    'teacher_name' => $teacher ? $teacher->name : 'N/A',
                ];
            });

        return response()->json([
            'total_storage_bytes' => $totalBytes,
            'total_storage_gb' => $totalGb,
            'teachers_usage' => $teachers,
            'top_consumers' => $topConsumers,
            'largest_videos' => $largestVideos,
        ]);
    }

    /**
     * Purge orphaned/abandoned 0-byte video objects from Bunny Stream library.
     */
    public function cleanOrphanedBunnyVideos(Request $request)
    {
        $bunnyService = app(\App\Services\BunnyStreamService::class);
        $result = $bunnyService->cleanOrphanedVideos();
        return response()->json($result);
    }

    /**
     * Read system logs for production debugging.
     */
    public function getSystemLogs(Request $request)
    {
        $logPath = storage_path('logs/laravel.log');
        if (!file_exists($logPath)) {
            return response()->json(['lines' => []]);
        }
        $content = file_get_contents($logPath);
        $lines = explode("\n", $content);
        $tail = array_slice($lines, -300);
        return response()->json(['lines' => $tail]);
    }

    /**
     * Get maintenance mode settings (Super Admin only).
     */
    public function getMaintenanceSettings(Request $request)
    {
        if (!$request->user() || !$request->user()->is_super_admin) {
            return response()->json(['message' => 'عذراً، هذا الإجراء متاح فقط للمشرف العام.'], 403);
        }

        $settings = \App\Models\PlatformSetting::first();
        return response()->json($settings);
    }

    /**
     * Update maintenance mode settings (Super Admin only).
     */
    public function updateMaintenanceSettings(Request $request)
    {
        if (!$request->user() || (!$request->user()->is_super_admin && !$request->user()->is_super)) {
            return response()->json(['message' => 'عذراً، هذا الإجراء متاح فقط للمشرف العام.'], 403);
        }

        $request->validate([
            'maintenance_mode' => 'required|boolean',
            'maintenance_message' => 'nullable|string',
            'maintenance_eta' => 'nullable|string',
        ]);

        $settings = \App\Models\PlatformSetting::first();
        $oldMaintenanceMode = $settings ? $settings->maintenance_mode : false;

        if (!$settings) {
            $settings = new \App\Models\PlatformSetting();
        }

        $settings->maintenance_mode = $request->maintenance_mode;
        $settings->maintenance_message = $request->maintenance_message;
        $settings->maintenance_eta = $request->maintenance_eta;
        $settings->save();

        // Maintenance History logging
        $isTurningOn = $request->maintenance_mode && !$oldMaintenanceMode;
        $isTurningOff = !$request->maintenance_mode && $oldMaintenanceMode;

        if ($isTurningOn) {
            \App\Models\MaintenanceLog::create([
                'enabled_by' => $request->user()->id,
                'enabled_at' => now(),
                'message' => $request->maintenance_message,
            ]);
        } elseif ($isTurningOff) {
            $latestLog = \App\Models\MaintenanceLog::whereNull('disabled_at')
                ->latest()
                ->first();
            if ($latestLog) {
                $enabledAt = $latestLog->enabled_at;
                $disabledAt = now();
                $duration = $disabledAt->diffInSeconds($enabledAt);

                $latestLog->update([
                    'disabled_at' => $disabledAt,
                    'duration' => $duration,
                ]);
            }
        }

        $statusStr = $settings->maintenance_mode ? 'تفعيل' : 'إلغاء تفعيل';
        \App\Models\AdminActivityLog::create([
            'admin_name' => $request->user()->name,
            'action_type' => "تعديل وضع الصيانة: {$statusStr}",
            'deleted_count' => 0,
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'message' => 'تم تحديث إعدادات وضع الصيانة بنجاح.',
            'settings' => $settings
        ]);
    }

    /**
     * List pending and completed payouts (Admin) strictly from money_ledger.
     */
    public function listPayouts()
    {
        // Authoritative computation separating payable (cash/code) from non-cash/admin-credit/test/void earnings
        $breakdown = (new \App\Services\FinancialReconciliationService())->computeTeacherPayableBreakdown();

        $pendingPayouts = [];
        $balances = [];
        foreach ($breakdown['teachers'] as $teacherId => $row) {
            $teacher = $row['teacher'];
            $payableBalance = $row['payable_balance'];
            $nonCashUnpayable = $row['non_cash_unpayable_earnings'];
            $payableEarned = $row['payable_earned'];
            $totalEarnedAll = $row['total_teacher_share'];
            $totalPaid = $row['completed_payouts'];

            if ($payableBalance > 0 || $nonCashUnpayable > 0 || $totalPaid > 0 || $totalEarnedAll > 0) {
                $pendingPayouts[] = [
                    'teacher_id' => $teacher->id,
                    'pending_amount' => $payableBalance,
                    'payable_balance' => $payableBalance,
                    'non_cash_unpayable_earnings' => $nonCashUnpayable,
                    'non_cash_status_label' => $nonCashUnpayable > 0 ? 'غير نقدي — غير قابل للصرف' : null,
                    'lifetime_payouts' => $totalPaid,
                    'total_earned' => $payableEarned,
                    'total_earned_including_non_cash' => $totalEarnedAll,
                    'gross_sales' => $row['total_gross_sales'],
                    'platform_commission' => $row['platform_commission_total'],
                    'teacher' => $teacher,
                ];
                // Shape consumed directly by frontend/src/pages/admin/Payouts.tsx
                $balances[] = [
                    'id' => $teacher->id,
                    'name' => $teacher->name,
                    'email' => $teacher->email,
                    'phone' => $teacher->phone,
                    'subject' => $teacher->subject,
                    'gross_sales' => $row['total_gross_sales'],
                    'cash_gross_sales' => $row['cash_gross_sales'],
                    'non_cash_gross_sales' => $row['non_cash_gross_sales'],
                    'platform_commission' => $row['platform_commission_total'],
                    'lifetime_earnings' => $payableEarned,
                    'total_earned_all' => $totalEarnedAll,
                    'non_cash_unpayable_earnings' => $nonCashUnpayable,
                    'non_cash_status_label' => $nonCashUnpayable > 0 ? 'غير نقدي — غير قابل للصرف' : null,
                    'lifetime_payouts' => $totalPaid,
                    'pending_payout' => $payableBalance,
                ];
            }
        }

        // 2. Fetch history of payouts
        $payoutHistory = \App\Models\TeacherPayout::with('teacher:id,name,email,phone')
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'balances' => $balances,
            'logs' => $payoutHistory,
            'pending_payouts' => $pendingPayouts,
            'payout_history' => $payoutHistory,
            'summary' => $breakdown['totals'],
        ]);
    }

    /**
     * Record a payout to a teacher (Admin).
     * Strictly blocks paying out earnings funded by admin credit (non-cash) or test/void sales.
     */
    public function createPayout(Request $request)
    {
        $request->validate([
            'teacher_id' => 'required|exists:users,id',
            'amount' => 'required|numeric|min:0.01',
            'payment_method' => 'nullable|string|max:48',
            'receipt_reference' => 'nullable|string|max:128',
            'notes' => 'nullable|string',
        ]);

        $teacherId = (int) $request->teacher_id;
        $amount = round((float) $request->amount, 2);

        return DB::transaction(function () use ($teacherId, $amount, $request) {
            // Lock teacher record to prevent concurrent double-payouts
            \App\Models\User::where('id', $teacherId)->lockForUpdate()->first();

            $breakdown = (new \App\Services\FinancialReconciliationService())->computeTeacherPayableBreakdown($teacherId);
            $teacherRow = $breakdown['teachers'][$teacherId] ?? null;

            $availablePayableBalance = $teacherRow ? $teacherRow['payable_balance'] : 0.00;
            $nonCashUnpayable = $teacherRow ? $teacherRow['non_cash_unpayable_earnings'] : 0.00;

            if ($availablePayableBalance <= 0 && $nonCashUnpayable > 0) {
                return response()->json([
                    'message' => "لا يمكن صرف هذه المستحقات ({$nonCashUnpayable} ج.م) لأنها ممولة برصيد إداري غير نقدي أو حسابات تجريبية (غير قابل للصرف).",
                    'payable_balance' => 0.00,
                    'non_cash_unpayable_earnings' => $nonCashUnpayable,
                ], 422);
            }

            if ($amount > $availablePayableBalance) {
                $extraMsg = $nonCashUnpayable > 0
                    ? " (يوجد {$nonCashUnpayable} ج.م غير نقدي/تجريبي مستبعد من الصرف)."
                    : '';
                return response()->json([
                    'message' => "المبلغ المحدد ({$amount} ج.م) أكبر من الرصيد النقدي القابل للصرف للمعلم ({$availablePayableBalance} ج.م).{$extraMsg}",
                    'payable_balance' => $availablePayableBalance,
                    'non_cash_unpayable_earnings' => $nonCashUnpayable,
                ], 422);
            }

            // Create payout record with canonical status 'completed'
            $notes = trim((string) ($request->notes ?? ''));
            if ($request->filled('receipt_reference')) {
                $notes = trim($notes . ' | مرجع الإيصال: ' . $request->receipt_reference);
            }

            $payout = \App\Models\TeacherPayout::create([
                'teacher_id' => $teacherId,
                'amount' => $amount,
                'status' => 'completed',
                'payment_method' => $request->input('payment_method', 'bank_transfer'),
                'payout_date' => now(),
                'notes' => $notes ?: null,
            ]);

            $newRemainingBalance = max(0.00, round($availablePayableBalance - $amount, 2));

            // Create Financial Audit Log Entry
            \App\Models\FinancialAuditLog::create([
                'admin_id' => $request->user()->id,
                'admin_name' => $request->user()->name,
                'action' => "Teacher Earning Payout Recorded (Teacher ID: {$teacherId})",
                'previous_value' => "Available Payable Balance: {$availablePayableBalance} EGP",
                'new_value' => "Paid: {$amount} EGP, Remaining Payable: {$newRemainingBalance} EGP",
                'reason' => $notes ?: 'تحويل أرباح المعلم النقدية من الإدارة',
                'ip_address' => $request->ip(),
            ]);

            // Create Admin Activity Log
            \App\Models\AdminActivityLog::create([
                'admin_name' => $request->user()->name,
                'action_type' => "تسجيل عملية دفع للمعلم ID: {$teacherId} بقيمة {$amount} ج.م (المتبقي القابل للصرف: {$newRemainingBalance} ج.م)",
                'ip_address' => $request->ip(),
            ]);

            return response()->json([
                'message' => 'تم تسجيل دفعة المعلم بنجاح.',
                'payout' => $payout,
                'remaining_balance' => $newRemainingBalance,
            ]);
        });
    }

    /**
     * Get list of pending students.
     */
    public function getPendingStudents(Request $request)
    {
        $students = \App\Models\User::where('role', 'student')
            ->where('approval_status', 'pending')
            ->orderBy('created_at', 'desc')
            ->get();
        return response()->json($students);
    }

    /**
     * Approve a student.
     */
    public function approveStudent(Request $request, $id)
    {
        $student = \App\Models\User::findOrFail($id);
        \App\Services\UserApprovalService::setApprovalStatus($student, 'approved');

        \App\Models\AdminActivityLog::create([
            'admin_name' => $request->user()->name,
            'action_type' => "تفعيل حساب الطالب: {$student->name} ({$student->phone})",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'message' => 'تم تفعيل حساب الطالب بنجاح.',
            'user' => $student,
        ]);
    }

    /**
     * Reject a student.
     */
    public function rejectStudent(Request $request, $id)
    {
        $request->validate([
            'reason' => 'required|string',
        ]);

        $student = \App\Models\User::findOrFail($id);
        $settings = \App\Models\PlatformSetting::first();
        $autoDelete = $settings ? (bool)$settings->auto_delete_rejected_accounts : false;

        \App\Models\AdminActivityLog::create([
            'admin_name' => $request->user()->name,
            'action_type' => "رفض حساب الطالب: {$student->name} ({$student->phone}). السبب: {$request->reason}",
            'ip_address' => $request->ip(),
        ]);

        if ($autoDelete) {
            if ($student->wallet) {
                $student->wallet->delete();
            }
            $student->delete();
            return response()->json([
                'message' => 'تم رفض حساب الطالب وحذفه تلقائياً بناءً على إعدادات المنصة.',
                'deleted' => true,
            ]);
        } else {
            \App\Services\UserApprovalService::setApprovalStatus($student, 'rejected', $request->reason);

            $student->tokens()->delete();

            return response()->json([
                'message' => 'تم رفض حساب الطالب بنجاح وتسجيل السبب.',
                'user' => $student,
            ]);
        }
    }

    /**
     * Get enterprise and view limit settings.
     */
    public function getEnterpriseSettings(Request $request)
    {
        $settings = \App\Models\PlatformSetting::first();
        return response()->json($settings);
    }

    /**
     * Update enterprise settings.
     */
    public function updateEnterpriseSettings(Request $request)
    {
        $request->validate([
            'require_student_approval' => 'required|boolean',
            'auto_delete_rejected_accounts' => 'required|boolean',
            'view_limit_enabled' => 'required|boolean',
            'default_max_views' => 'required|integer|min:1',
            'video_threshold_seconds' => 'required|integer|min:5',
            'grace_period_days' => 'required|integer|min:0',
            'courses_page_heading' => 'nullable|string|max:255',
            'courses_page_description' => 'nullable|string',
            'platform_commission_percentage' => 'nullable|numeric|min:0|max:100',
        ]);

        $settings = \App\Models\PlatformSetting::first();
        if (!$settings) {
            $settings = new \App\Models\PlatformSetting();
        }

        $settings->require_student_approval = $request->require_student_approval;
        $settings->auto_delete_rejected_accounts = $request->auto_delete_rejected_accounts;
        $settings->view_limit_enabled = $request->view_limit_enabled;
        $settings->default_max_views = $request->default_max_views;
        $settings->video_threshold_seconds = $request->video_threshold_seconds;
        $settings->grace_period_days = $request->grace_period_days;
        if ($request->has('courses_page_heading')) {
            $settings->courses_page_heading = $request->courses_page_heading;
        }
        if ($request->has('courses_page_description')) {
            $settings->courses_page_description = $request->courses_page_description;
        }
        if ($request->has('platform_commission_percentage')) {
            $settings->platform_commission_percentage = round((float) $request->platform_commission_percentage, 2);
        }
        $settings->save();

        \App\Models\AdminActivityLog::create([
            'admin_name' => $request->user()->name,
            'action_type' => "تحديث الإعدادات العامة وإعدادات المشاهدة والمراجعة وفترة السماح للمنصة",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'message' => 'تم حفظ الإعدادات بنجاح.',
            'settings' => $settings,
        ]);
    }

    /**
     * Get student course view limit overrides and counters.
     */
    public function getStudentCourseLimits(Request $request)
    {
        $query = \App\Models\StudentCourseViewLimit::with(['student', 'course']);

        if ($request->filled('student_id')) {
            $query->where('student_id', $request->student_id);
        }
        if ($request->filled('course_id')) {
            $query->where('course_id', $request->course_id);
        }

        $limits = $query->get()->map(function ($limit) {
            $course = $limit->course;
            $settings = \App\Models\PlatformSetting::first();
            $globalDefault = $settings ? (int)$settings->default_max_views : 10;
            
            $baseLimit = $limit->max_views_override !== null 
                ? $limit->max_views_override 
                : ($course->max_views !== null ? $course->max_views : $globalDefault);

            $maxAllowed = $baseLimit + $limit->extra_views;
            $remaining = max(0, $maxAllowed - $limit->views_used);

            return [
                'id' => $limit->id,
                'student_id' => $limit->student_id,
                'student_name' => $limit->student->name ?? 'طالب محذوف',
                'student_phone' => $limit->student->phone ?? '',
                'course_id' => $limit->course_id,
                'course_title' => $course->title ?? 'كورس محذوف',
                'views_used' => $limit->views_used,
                'max_views_override' => $limit->max_views_override,
                'extra_views' => $limit->extra_views,
                'max_allowed' => $maxAllowed,
                'remaining' => $remaining,
            ];
        });

        return response()->json($limits);
    }

    /**
     * Create or update student course view limit (Override / Add Extra / Remove views).
     */
    public function updateStudentCourseLimit(Request $request)
    {
        $request->validate([
            'student_id' => 'required|exists:users,id',
            'course_id' => 'required|exists:courses,id',
            'max_views_override' => 'nullable|integer|min:-1',
            'extra_views' => 'nullable|integer',
            'views_used' => 'nullable|integer|min:0',
        ]);

        $limit = \App\Models\StudentCourseViewLimit::updateOrCreate([
            'student_id' => $request->student_id,
            'course_id' => $request->course_id,
        ], [
            'max_views_override' => $request->max_views_override,
            'extra_views' => $request->input('extra_views', 0),
        ]);

        if ($request->has('views_used')) {
            $limit->views_used = $request->views_used;
            $limit->save();
        }

        \App\Models\AdminActivityLog::create([
            'admin_name' => $request->user()->name,
            'action_type' => "تحديث قيود مشاهدة الكورس ID: {$request->course_id} للطالب ID: {$request->student_id}",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'message' => 'تم حفظ قيود المشاهدة للطالب بنجاح.',
            'limit' => $limit,
        ]);
    }

    /**
     * Reset views counter for a student in a course.
     */
    public function resetStudentCourseLimit(Request $request)
    {
        $request->validate([
            'student_id' => 'required|exists:users,id',
            'course_id' => 'required|exists:courses,id',
        ]);

        $limit = \App\Models\StudentCourseViewLimit::where('student_id', $request->student_id)
            ->where('course_id', $request->course_id)
            ->first();

        if ($limit) {
            $limit->views_used = 0;
            $limit->save();
        }

        // Also clean up their session history for this course to make it a true reset
        \App\Models\VideoViewSession::where('student_id', $request->student_id)
            ->where('course_id', $request->course_id)
            ->delete();

        \App\Models\AdminActivityLog::create([
            'admin_name' => $request->user()->name,
            'action_type' => "إعادة تعيين عداد المشاهدات للكورس ID: {$request->course_id} للطالب ID: {$request->student_id}",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'message' => 'تم إعادة تعيين عداد مشاهدات الطالب بنجاح.',
        ]);
    }

    /**
     * Get course-specific view limits configuration.
     */
    public function getCourseViewLimitsConfig($courseId)
    {
        $course = \App\Models\Course::findOrFail($courseId);
        return response()->json([
            'view_limit_enabled' => $course->view_limit_enabled,
            'max_views' => $course->max_views,
        ]);
    }

    /**
     * Update course-specific view limits configuration.
     */
    public function updateCourseViewLimitsConfig(Request $request, $courseId)
    {
        $request->validate([
            'view_limit_enabled' => 'nullable|boolean',
            'max_views' => 'nullable|integer|min:-1',
        ]);

        $course = \App\Models\Course::findOrFail($courseId);
        $course->view_limit_enabled = $request->view_limit_enabled;
        $course->max_views = $request->max_views;
        $course->save();

        \App\Models\AdminActivityLog::create([
            'admin_name' => $request->user()->name,
            'action_type' => "تحديث قيود المشاهدة لكورس: {$course->title}",
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'message' => 'تم حفظ قيود مشاهدة الكورس بنجاح.',
            'course' => $course,
        ]);
    }

    /**
     * Get comprehensive video view statistics for the Admin dashboard.
     */
    public function getVideoViewsAnalytics(Request $request)
    {
        // 1. Total Lesson/Video Views (counted sessions)
        $totalViews = \App\Models\VideoViewSession::where('counted', true)->count();

        // 2. Unique Student Views (unique student_id in counted sessions)
        $uniqueStudentViews = \App\Models\VideoViewSession::where('counted', true)
            ->distinct('student_id')
            ->count('student_id');

        // 3. Most and Least Watched Lessons
        $videoStats = \App\Models\VideoViewSession::where('counted', true)
            ->select('video_id', \DB::raw('count(*) as views_count'), \DB::raw('sum(watch_time) as total_watch_time'), \DB::raw('max(updated_at) as last_viewed_at'))
            ->groupBy('video_id')
            ->orderBy('views_count', 'desc')
            ->get();

        $videoStats->load('video.lesson.unit.course.teacher');

        $formattedVideoStats = $videoStats->map(function ($stat) {
            $video = $stat->video;
            
            $uniqueViewers = \App\Models\VideoViewSession::where('video_id', $stat->video_id)
                ->where('counted', true)
                ->distinct('student_id')
                ->count('student_id');
                
            $avgCompletion = \App\Models\VideoProgress::where('video_id', $stat->video_id)
                ->avg('watched_percentage') ?? 0;
                
            $avgWatchTime = $stat->views_count > 0 
                ? (int)round(($stat->total_watch_time / $stat->views_count) / 60) 
                : 0;

            return [
                'video_id' => $stat->video_id,
                'video_title' => $video->title ?? 'فيديو محذوف',
                'lesson_title' => $video->lesson->title ?? 'درس محذوف',
                'course_title' => $video->lesson->unit->course->title ?? 'كورس محذوف',
                'teacher_name' => $video->lesson->unit->course->teacher->name ?? 'معلم محذوف',
                'views_count' => $stat->views_count,
                'unique_viewers' => $uniqueViewers,
                'total_watch_time_minutes' => (int)round($stat->total_watch_time / 60),
                'completion_percentage' => round($avgCompletion, 2),
                'average_watch_time_minutes' => $avgWatchTime,
                'last_viewed' => $stat->last_viewed_at,
            ];
        });

        $mostWatched = $formattedVideoStats->take(10)->values()->all();
        $leastWatched = $formattedVideoStats->reverse()->take(10)->values()->all();

        // 4. Per-Course Statistics
        $courseStats = \App\Models\VideoViewSession::where('counted', true)
            ->select('course_id', \DB::raw('count(*) as views_count'), \DB::raw('sum(watch_time) as total_watch_time'))
            ->groupBy('course_id')
            ->orderBy('views_count', 'desc')
            ->get();

        $courseStats->load('course.teacher');

        $formattedCourseStats = $courseStats->map(function ($stat) {
            $course = $stat->course;
            return [
                'course_id' => $stat->course_id,
                'course_title' => $course->title ?? 'كورس محذوف',
                'teacher_name' => $course->teacher->name ?? 'معلم محذوف',
                'views_count' => $stat->views_count,
                'total_watch_time_minutes' => (int)round($stat->total_watch_time / 60),
            ];
        });

        // 5. Per-Teacher Statistics
        $teacherStats = \App\Models\VideoViewSession::where('counted', true)
            ->join('courses', 'video_view_sessions.course_id', '=', 'courses.id')
            ->join('users', 'courses.teacher_id', '=', 'users.id')
            ->select('users.id as teacher_id', 'users.name as teacher_name', \DB::raw('count(*) as views_count'), \DB::raw('sum(watch_time) as total_watch_time'))
            ->groupBy('users.id', 'users.name')
            ->orderBy('views_count', 'desc')
            ->get();

        $formattedTeacherStats = $teacherStats->map(function ($stat) {
            return [
                'teacher_id' => $stat->teacher_id,
                'teacher_name' => $stat->teacher_name,
                'views_count' => $stat->views_count,
                'total_watch_time_minutes' => (int)round($stat->total_watch_time / 60),
            ];
        });

        return response()->json([
            'total_views' => $totalViews,
            'unique_student_views' => $uniqueStudentViews,
            'most_watched_lessons' => $mostWatched,
            'least_watched_lessons' => $leastWatched,
            'course_statistics' => $formattedCourseStats,
            'teacher_statistics' => $formattedTeacherStats,
        ]);
    }

    /**
     * Export the database as JSON backup (Admin only).
     */
    public function exportDatabase(Request $request)
    {
        $tables = [
            'users', 'courses', 'units', 'lessons', 'packages', 'package_lessons',
            'videos', 'pdfs', 'exams', 'questions', 'student_exams', 'student_answers',
            'wallets', 'wallet_transactions', 'purchase_codes', 'enrollments',
            'video_progresses', 'student_pdf_progresses', 'exam_purchases', 'refund_logs',
            'teacher_payouts', 'teacher_earnings', 'platform_earnings', 'payment_histories',
            'purchase_audit_logs', 'notifications', 'notification_reads', 'sessions',
            'password_reset_tokens'
        ];

        $dump = [];
        foreach ($tables as $table) {
            if (\Schema::hasTable($table)) {
                $dump[$table] = \DB::table($table)->get()->toArray();
            }
        }

        $json = json_encode($dump, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
        $filename = 'backup_' . date('Y_m_d_His') . '.json';

        return response($json, 200, [
            'Content-Type' => 'application/json',
            'Content-Disposition' => 'attachment; filename="' . $filename . '"',
        ]);
    }

    /**
     * Reset the academic year (Canonical unified endpoint).
     */
    public function resetAcademicYear(Request $request, AcademicYearResetService $resetService)
    {
        return $this->resetYear($request, $resetService);
    }
}

