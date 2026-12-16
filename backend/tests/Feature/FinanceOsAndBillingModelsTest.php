<?php

namespace Tests\Feature;

use App\Models\AdminActivityLog;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\FinancialAuditLog;
use App\Models\MoneyLedger;
use App\Models\PlatformSetting;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPlan;
use App\Models\TeacherPlanChangeHistory;
use App\Models\TeacherResourceOverride;
use App\Models\TeacherSubscription;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use App\Services\MoneyLedgerService;
use App\Services\RevenueSharingService;
use App\Services\TeacherSubscriptionBillingService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class FinanceOsAndBillingModelsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        MoneyLedgerService::resetSchemaCache();
    }

    private function createSuperAdmin(): User
    {
        return User::factory()->create([
            'role' => 'admin',
            'name' => 'أدمن النظام',
            'is_super_admin' => true,
            'is_super' => true,
            'status' => 'active',
            'approval_status' => 'approved',
        ]);
    }

    private function createPlan(array $overrides = []): SubscriptionPlan
    {
        $price = $overrides['price'] ?? 500;
        return SubscriptionPlan::create(array_merge([
            'name' => 'Plan ' . uniqid(),
            'slug' => 'plan-' . uniqid(),
            'price' => $price,
            'price_egp' => $price,
            'student_cap' => 40,
            'student_codes' => 40,
            'included_codes' => 40,
            'annual_discount_percent' => 20,
            'extra_student_price_piasters' => 1500,
            'video_gb_limit' => 50,
            'storage_gb_limit' => 50,
            'video_storage_gb' => 50,
            'max_courses' => 5,
            'billing_type' => 'monthly',
            'commission_percentage' => 0.00,
            'active' => true,
            'isActive' => true,
        ], $overrides));
    }

    public function test_model_a_annual_billing_uses_exact_12_months_with_discount_not_365_div_30()
    {
        $plan = $this->createPlan([
            'price' => 350.00,
            'annual_discount_percent' => 20,
            'billing_type' => 'monthly',
        ]);

        $annual = TeacherSubscriptionBillingService::calculateCyclePricing($plan, 'annual');

        // 350 * 12 = 4200; 20% discount = 840; final = 3360.00 exact (NOT 350/30*365*0.8 = 3406.67!)
        $this->assertEquals(4200.00, $annual['base_price']);
        $this->assertEquals(20.0, $annual['discount_percentage']);
        $this->assertEquals(840.00, $annual['discount_amount']);
        $this->assertEquals(3360.00, $annual['final_price']);
        $this->assertEquals(12, $annual['months']);
        $this->assertEquals(365, $annual['days']);
    }

    public function test_commission_precedence_override_then_plan_then_global_default()
    {
        $setting = PlatformSetting::first() ?: PlatformSetting::create([]);
        $setting->platform_commission_percentage = 15.00;
        $setting->save();

        $teacher = User::factory()->create(['role' => 'teacher', 'status' => 'active']);
        // 1. No plan, no override -> global default (15%)
        $this->assertEquals(15.0, MoneyLedgerService::resolveCommissionRate($teacher->id));

        // 2. Model B plan (30%) -> overrides global default
        $planB = $this->createPlan(['billing_type' => 'revenue_sharing', 'commission_percentage' => 30.00, 'price' => 0]);
        $sub = TeacherSubscription::create([
            'teacher_id' => $teacher->id,
            'plan_id' => $planB->id,
            'status' => 'Active',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addDays(30)->toDateString(),
        ]);
        $this->assertEquals(30.0, MoneyLedgerService::resolveCommissionRate($teacher->id));

        // 3. Per-teacher override (12.5%) -> overrides plan
        TeacherResourceOverride::create([
            'teacher_id' => $teacher->id,
            'extra_storage_gb' => 0,
            'extra_student_codes' => 0,
            'commission_percentage' => 12.50,
        ]);
        $this->assertEquals(12.5, MoneyLedgerService::resolveCommissionRate($teacher->id));

        // 4. Removing override and switching to Model A (0% commission) -> uses 0%
        TeacherResourceOverride::where('teacher_id', $teacher->id)->update(['commission_percentage' => null]);
        $planA = $this->createPlan(['billing_type' => 'monthly', 'commission_percentage' => 0.00, 'price' => 650]);
        $sub->update(['plan_id' => $planA->id]);
        $this->assertEquals(0.0, MoneyLedgerService::resolveCommissionRate($teacher->id));
    }

    public function test_plan_switch_affects_only_future_sales_and_logs_history()
    {
        $admin = $this->createSuperAdmin();
        $teacher = User::factory()->create(['role' => 'teacher', 'status' => 'active']);
        $student1 = User::factory()->create(['role' => 'student']);
        $student2 = User::factory()->create(['role' => 'student']);

        $planA = $this->createPlan(['name' => 'Starter Fixed', 'billing_type' => 'monthly', 'commission_percentage' => 0, 'price' => 350]);
        $planB = $this->createPlan(['name' => 'Partner 30%', 'billing_type' => 'revenue_sharing', 'commission_percentage' => 30, 'price' => 0]);

        TeacherSubscription::create([
            'teacher_id' => $teacher->id,
            'plan_id' => $planA->id,
            'status' => 'Active',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addDays(30)->toDateString(),
        ]);

        $course = Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Math 101',
            'price' => 100.00,
            'is_published' => true,
            'subject' => 'math',
            'grade' => 'third_secondary',
        ]);

        // Sale 1 under Model A (0% commission)
        RevenueSharingService::handlePurchase($student1->id, $teacher->id, 100.00, $course->id, null, null, null, 'code');
        $sale1 = MoneyLedger::where('event_type', 'student_code_redemption')->first();
        $this->assertEquals(100.00, (float) $sale1->teacher_share);
        $this->assertEquals(0.00, (float) $sale1->platform_share);

        // Switch teacher to Model B (30% commission)
        $this->actingAs($admin)->postJson("/api/admin/teachers/{$teacher->id}/subscription/plan", [
            'plan_id' => $planB->id,
            'billing_period' => 'monthly',
        ])->assertStatus(200);

        $this->assertEquals(1, TeacherPlanChangeHistory::where('teacher_id', $teacher->id)->count());

        // Sale 2 under Model B (30% commission)
        RevenueSharingService::handlePurchase($student2->id, $teacher->id, 100.00, $course->id, null, null, null, 'code');
        $sale2 = MoneyLedger::where('event_type', 'student_code_redemption')->orderByDesc('id')->first();
        $this->assertEquals(70.00, (float) $sale2->teacher_share);
        $this->assertEquals(30.00, (float) $sale2->platform_share);

        // Sale 1 MUST remain untouched (no retroactive change)
        $sale1->refresh();
        $this->assertEquals(100.00, (float) $sale1->teacher_share);
        $this->assertEquals(0.00, (float) $sale1->platform_share);
    }

    public function test_admin_wallet_credit_requires_reason_and_blocks_non_cash_teacher_payout()
    {
        $admin = $this->createSuperAdmin();
        $teacher = User::factory()->create(['role' => 'teacher', 'status' => 'active']);
        $student = User::factory()->create(['role' => 'student']);

        $course = Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Physics Course',
            'price' => 200.00,
            'is_published' => true,
            'subject' => 'physics',
            'grade' => 'third_secondary',
        ]);

        // 1. Missing reason/category must be rejected with 422
        $this->actingAs($admin)->postJson("/api/admin/students/{$student->id}/wallet/adjust", [
            'action' => 'increase',
            'amount' => 200,
        ])->assertStatus(422);

        // 2. Valid admin credit with reason + category succeeds and stores balance_before/after
        $adjRes = $this->actingAs($admin)->postJson("/api/admin/students/{$student->id}/wallet/adjust", [
            'action' => 'increase',
            'amount' => 200,
            'category' => 'gift',
            'reason' => 'رصيد تجريبي لاختبار الكورس',
        ])->assertStatus(200)->json();

        $this->assertEquals(0.00, (float) $adjRes['balance_before']);
        $this->assertEquals(200.00, (float) $adjRes['balance_after']);

        // 3. Purchase funded by that admin credit
        RevenueSharingService::handlePurchase($student->id, $teacher->id, 200.00, $course->id, null, null, null, 'wallet');

        // 4. /api/admin/payouts shows payable = 0.00 and non_cash_unpayable_earnings = 200.00
        $payoutList = $this->actingAs($admin)->getJson('/api/admin/payouts')->assertStatus(200)->json();
        $row = collect($payoutList['balances'])->firstWhere('id', $teacher->id);
        $this->assertEquals(0.00, (float) $row['pending_payout']);
        $this->assertEquals(200.00, (float) $row['non_cash_unpayable_earnings']);
        $this->assertNotNull($row['non_cash_status_label']);

        // 5. Attempting to pay out non-cash earnings MUST fail with 422
        $this->actingAs($admin)->postJson('/api/admin/payouts', [
            'teacher_id' => $teacher->id,
            'amount' => 50,
        ])->assertStatus(422);

        // 6. Balance movements endpoint + user statement work cleanly
        $mvRes = $this->actingAs($admin)->getJson('/api/admin/finance/balance-movements')->assertStatus(200)->json();
        $this->assertGreaterThanOrEqual(1, $mvRes['summary']['total_count']);
        $stmtRes = $this->actingAs($admin)->getJson("/api/admin/finance/users/{$student->id}/statement")->assertStatus(200)->json();
        $this->assertTrue($stmtRes['balance_check']['matches']);
    }

    public function test_course_with_sales_cannot_be_hard_deleted_and_max_courses_is_enforced()
    {
        $admin = $this->createSuperAdmin();
        $teacher = User::factory()->create(['role' => 'teacher', 'status' => 'active', 'approval_status' => 'approved']);
        $student = User::factory()->create(['role' => 'student']);

        $plan = $this->createPlan(['max_courses' => 1, 'billing_type' => 'monthly']);
        TeacherSubscription::create([
            'teacher_id' => $teacher->id,
            'plan_id' => $plan->id,
            'status' => 'Active',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addDays(30)->toDateString(),
        ]);

        // Create 1st course (allowed)
        $c1Res = $this->actingAs($teacher)->postJson('/api/teacher/courses', [
            'title' => 'First Course',
            'price' => 100,
            'grade' => 'third_secondary',
            'subject' => 'math',
        ])->assertStatus(201)->json();
        $courseId = $c1Res['id'];

        // Create 2nd course (exceeds max_courses = 1 -> blocked 422!)
        $this->actingAs($teacher)->postJson('/api/teacher/courses', [
            'title' => 'Second Course',
            'price' => 100,
            'grade' => 'third_secondary',
            'subject' => 'math',
        ])->assertStatus(422);

        // Record a sale for Course 1
        RevenueSharingService::handlePurchase($student->id, $teacher->id, 100.00, $courseId, null, null, null, 'code');

        // Hard delete MUST be blocked with 422 for both teacher and admin
        $this->actingAs($teacher)->deleteJson("/api/teacher/courses/{$courseId}")->assertStatus(422);
        $this->actingAs($admin)->deleteJson("/api/admin/courses/{$courseId}")->assertStatus(422);

        // Archive (soft delete) succeeds while keeping course_id & teacher_id intact in money_ledger
        $this->actingAs($admin)->deleteJson("/api/admin/courses/{$courseId}?archive=1")->assertStatus(200);
        $ledger = MoneyLedger::where('course_id', $courseId)->first();
        $this->assertNotNull($ledger);
        $this->assertEquals($teacher->id, $ledger->teacher_id);
        $this->assertEquals($courseId, $ledger->course_id);
    }

    public function test_free_vs_paid_student_breakdown_and_subscription_invoice_confirmation()
    {
        $admin = $this->createSuperAdmin();
        $teacher = User::factory()->create(['role' => 'teacher', 'status' => 'active', 'approval_status' => 'approved']);
        $paidStudent = User::factory()->create(['role' => 'student', 'status' => 'active']);
        $freeStudent = User::factory()->create(['role' => 'student', 'status' => 'active']);

        $plan = $this->createPlan(['price' => 350, 'student_cap' => 20, 'billing_type' => 'monthly']);
        $sub = TeacherSubscription::create([
            'teacher_id' => $teacher->id,
            'plan_id' => $plan->id,
            'status' => 'Active',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addDays(30)->toDateString(),
        ]);

        $paidCourse = Course::create(['teacher_id' => $teacher->id, 'title' => 'Paid', 'price' => 100, 'is_published' => true, 'subject' => 'math', 'grade' => 'third_secondary']);
        $freeCourse = Course::create(['teacher_id' => $teacher->id, 'title' => 'Free', 'price' => 0, 'is_published' => true, 'subject' => 'math', 'grade' => 'third_secondary']);

        Enrollment::create(['student_id' => $paidStudent->id, 'course_id' => $paidCourse->id, 'enrolled_at' => now()]);
        Enrollment::create(['student_id' => $freeStudent->id, 'course_id' => $freeCourse->id, 'enrolled_at' => now()]);

        $breakdown = TeacherSubscriptionBillingService::getStudentBreakdown($teacher->id);
        $this->assertEquals(2, $breakdown['active_students']); // both count toward cap
        $this->assertEquals(1, $breakdown['paid_students']);
        $this->assertEquals(1, $breakdown['free_only_students']);

        // Create pending SubscriptionInvoice and confirm it via admin endpoint
        $invRes = TeacherSubscriptionBillingService::createPendingPaymentInvoice($teacher, $sub, 'idem-inv-1', 'monthly', 'subscription');
        $invoice = $invRes['invoice'];
        $this->assertEquals('Pending', $invoice->status);

        $this->actingAs($admin)->postJson("/api/admin/subscriptions/invoices/{$invoice->id}/confirm", [
            'payment_method' => 'vodafone_cash',
            'is_non_cash' => false,
            'receipt_reference' => 'VF-12345',
        ])->assertStatus(200);

        $invoice->refresh();
        $this->assertEquals('Paid', $invoice->status);
        $this->assertEquals(1, MoneyLedger::where('event_type', 'subscription_payment')->where('subscription_invoice_id', $invoice->id)->count());

        // Rejecting a second pending invoice marks it Cancelled
        $invRes2 = TeacherSubscriptionBillingService::createPendingPaymentInvoice($teacher, $sub, 'idem-inv-2', 'monthly', 'overage');
        $this->actingAs($admin)->postJson("/api/admin/subscriptions/invoices/{$invRes2['invoice']->id}/reject", [
            'reason' => 'لم يتم استلام التحويل',
        ])->assertStatus(200);
        $this->assertEquals('Cancelled', $invRes2['invoice']->fresh()->status);
    }

    public function test_void_ledger_endpoint_excludes_row_from_payable_platform_and_real_revenue_keeps_visible_and_handles_double_void_and_missing_migration()
    {
        $admin = $this->createSuperAdmin();
        $teacher = User::factory()->create(['role' => 'teacher', 'status' => 'active']);
        $student1 = User::factory()->create(['role' => 'student']);
        $student2 = User::factory()->create(['role' => 'student']);

        $planB = $this->createPlan([
            'billing_type' => 'revenue_sharing',
            'commission_percentage' => 30.00,
            'price' => 0,
        ]);
        TeacherSubscription::create([
            'teacher_id' => $teacher->id,
            'plan_id' => $planB->id,
            'status' => 'Active',
            'start_date' => now()->subDay()->toDateString(),
            'end_date' => now()->addDays(29)->toDateString(),
        ]);

        $course = Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Chemistry 3rd',
            'price' => 300.00,
            'is_published' => true,
            'subject' => 'chemistry',
            'grade' => 'third_secondary',
        ]);

        // Sale 1 (kept): 300 EGP cash -> 210 teacher / 90 platform
        RevenueSharingService::handlePurchase($student1->id, $teacher->id, 300.00, $course->id, null, null, null, 'code');
        // Sale 2 (will be voided): 200 EGP cash -> 140 teacher / 60 platform
        RevenueSharingService::handlePurchase($student2->id, $teacher->id, 200.00, $course->id, null, null, null, 'code');

        $ledgers = MoneyLedger::orderBy('id')->get();
        $this->assertCount(2, $ledgers);
        $sale1 = $ledgers[0];
        $sale2 = $ledgers[1];

        // Void Sale 2 via POST /api/admin/finance/ledger/{id}/void
        $this->actingAs($admin)->postJson("/api/admin/finance/ledger/{$sale2->id}/void", [
            'is_void' => true,
            'is_test' => true,
            'void_reason' => 'معاملة تجريبية مكررة',
        ])->assertStatus(200);

        $auditCountAfterFirstVoid = FinancialAuditLog::count();

        // 1. Excluded from payable teacher balances (/api/admin/payouts & /api/admin/dashboard)
        $payouts = $this->actingAs($admin)->getJson('/api/admin/payouts')->assertStatus(200)->json();
        $teacherPayoutRow = collect($payouts['balances'])->firstWhere('id', $teacher->id);
        $this->assertEquals(210.00, (float) $teacherPayoutRow['pending_payout']);

        // 2. Excluded from platform earnings & dashboard revenue totals
        $dash = $this->actingAs($admin)->getJson('/api/admin/dashboard')->assertStatus(200)->json();
        $this->assertEquals(300.00, (float) $dash['net_revenue']);
        $this->assertEquals(90.00, (float) $dash['platform_commission_lifetime']);
        $this->assertEquals(90.00, (float) $dash['platform_total_income']);
        $this->assertEquals(210.00, (float) $dash['pending_teacher_payouts']);
        $this->assertEquals(200.00, (float) $dash['void_test_revenue']);

        // 2b. Excluded from /api/admin/financial/dashboard totals & stays visible/labeled in /api/admin/financial/transactions
        $finDash = $this->actingAs($admin)->getJson('/api/admin/financial/dashboard?range=all')->assertStatus(200)->json();
        $this->assertEquals(300.00, (float) $finDash['summary']['filtered_total']);
        $this->assertEquals(210.00, (float) $finDash['summary']['teachers_earnings']);
        $this->assertEquals(90.00, (float) $finDash['summary']['platform_commission']);

        $finTx = $this->actingAs($admin)->getJson('/api/admin/financial/transactions?range=all')->assertStatus(200)->json('data');
        $voidedFinTx = collect($finTx)->firstWhere('id', $sale2->id);
        $this->assertNotNull($voidedFinTx);
        $this->assertEquals('void', $voidedFinTx['status']);
        $this->assertTrue((bool) $voidedFinTx['is_void']);

        // 3. Excluded from "real" revenue & report totals, yet STAYS VISIBLE and LABELED in default reports
        $rep = $this->actingAs($admin)->getJson('/api/admin/reports?range=all')->assertStatus(200)->json('data');
        $this->assertEquals(300.00, (float) $rep['total_revenue']);
        $this->assertEquals(210.00, (float) $rep['teacher_share_total']);
        $this->assertEquals(90.00, (float) $rep['platform_share_total']);
        $this->assertEquals(300.00, (float) $rep['funding_summary']['cash_revenue']);
        $this->assertEquals(200.00, (float) $rep['funding_summary']['void_test_revenue']);
        $this->assertEquals(1, (int) $rep['paid_sales_count']);
        $this->assertEquals(1, (int) $rep['void_test_count']);

        $voidedInReport = collect($rep['sales'])->firstWhere('id', $sale2->id);
        $this->assertNotNull($voidedInReport, 'Voided row must stay visible in default reports for audit trail');
        $this->assertTrue((bool) $voidedInReport['is_void']);
        $this->assertTrue((bool) $voidedInReport['is_test']);
        $this->assertEquals('معاملة تجريبية مكررة', $voidedInReport['void_reason']);
        $this->assertStringContainsString('ملغى', $voidedInReport['funding_label']);

        // In cash-only mode (exclude_non_cash=1), only Sale 1 appears
        $repCash = $this->actingAs($admin)->getJson('/api/admin/reports?range=all&exclude_non_cash=1')->assertStatus(200)->json('data');
        $this->assertCount(1, $repCash['sales']);
        $this->assertEquals(300.00, (float) $repCash['total_revenue']);

        // 4. Double-void is cleanly rejected with 409 without overwriting original reason or duplicating audit logs
        $doubleRes = $this->actingAs($admin)->postJson("/api/admin/finance/ledger/{$sale2->id}/void", [
            'is_void' => true,
            'void_reason' => 'سبب جديد غير مرغوب',
        ])->assertStatus(409)->json();

        $this->assertTrue((bool) $doubleRes['already_voided']);
        $this->assertEquals('معاملة تجريبية مكررة', $sale2->fresh()->void_reason);
        $this->assertEquals($auditCountAfterFirstVoid, FinancialAuditLog::count());

        // 5. Missing-migration case returns 422 gracefully when is_void/is_test columns do not exist
        Schema::table('money_ledger', function ($table) {
            try { $table->dropIndex(['is_test']); } catch (\Throwable $e) {}
            try { $table->dropIndex(['is_void']); } catch (\Throwable $e) {}
            $table->dropColumn(['is_test', 'is_void', 'void_reason', 'voided_by', 'voided_at']);
        });
        MoneyLedgerService::resetSchemaCache();

        $missingMigRes = $this->actingAs($admin)->postJson("/api/admin/finance/ledger/{$sale1->id}/void", [
            'is_void' => true,
            'void_reason' => 'اختبار قبل الترحيل',
        ])->assertStatus(422)->json();
        $this->assertStringContainsString('php artisan migrate', $missingMigRes['message']);
    }

    public function test_legacy_null_classification_rows_are_labeled_unclassified_and_never_silently_counted_as_cash()
    {
        $admin = $this->createSuperAdmin();
        $teacher = User::factory()->create(['role' => 'teacher', 'status' => 'active']);
        $student = User::factory()->create(['role' => 'student', 'status' => 'active']);
        $plan = $this->createPlan(['price' => 300, 'billing_type' => 'monthly']);
        $sub = TeacherSubscription::create([
            'teacher_id' => $teacher->id,
            'plan_id' => $plan->id,
            'status' => 'Active',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addDays(30)->toDateString(),
        ]);

        // 1. Legacy WalletTransaction with NULL cash_status and NULL source_type (even with code-like text/reference)
        $wallet = Wallet::create(['student_id' => $student->id, 'balance' => 120.00]);
        WalletTransaction::create([
            'wallet_id' => $wallet->id,
            'type' => 'recharge',
            'amount' => 120.00,
            'description' => 'شحن المحفظة عن طريق كود: LEGACY99',
            'reference_id' => 999,
            'cash_status' => null,
            'source_type' => null,
            'created_at' => now()->subDays(6),
        ]);

        // 2. Legacy MoneyLedger wallet purchase with NULL funding_source funded by that unclassified wallet recharge
        MoneyLedgerService::recordEvent([
            'event_type' => 'course_sale',
            'amount_paid_piasters' => 10000,
            'teacher_share_piasters' => 10000,
            'platform_share_piasters' => 0,
            'teacher_id' => $teacher->id,
            'student_id' => $student->id,
            'payment_method' => 'wallet',
            'funding_source' => null,
            'idempotency_key' => 'legacy-unclassified-sale',
            'occurred_at' => now()->subDays(5),
        ]);

        // 3. Legacy SubscriptionPayment with NULL payment_method and default is_non_cash=false
        SubscriptionPayment::create([
            'teacher_subscription_id' => $sub->id,
            'amount' => 300.00,
            'payment_status' => 'Paid',
            'payment_date' => now()->subDays(2),
            'admin_id' => $admin->id,
            'admin_name' => $admin->name,
            'notes' => 'تفعيل قديم قبل التصنيف',
            'payment_method' => null,
            'is_non_cash' => false,
            'is_test' => false,
        ]);

        // Verify Balance Movements labels NULL wallet tx as 'unclassified', NEVER 'cash'
        $bm = $this->actingAs($admin)->getJson('/api/admin/finance/balance-movements')->assertStatus(200)->json();
        $wtxRow = collect($bm['movements'])->firstWhere('record_kind', 'wallet_transaction');
        $this->assertEquals('unclassified', $wtxRow['cash_status']);
        $this->assertStringContainsString('غير مصنف', $wtxRow['cash_status_label']);
        $this->assertEquals(0.00, (float) $bm['summary']['cash_volume']);
        $this->assertGreaterThanOrEqual(120.00, (float) $bm['summary']['unclassified_volume']);

        // Verify Student Statement splits unclassified balance separately from real_cash_balance
        $stmt = $this->actingAs($admin)->getJson("/api/admin/finance/users/{$student->id}/statement")->assertStatus(200)->json();
        $this->assertEquals(0.00, (float) $stmt['balance_split']['real_cash_balance']);
        $this->assertEquals(120.00, (float) $stmt['balance_split']['unclassified_balance']);

        // Verify Admin Reports labels legacy sale as unclassified, NEVER cash_revenue
        $rep = $this->actingAs($admin)->getJson('/api/admin/reports?range=all')->assertStatus(200)->json('data');
        $this->assertEquals(0.00, (float) $rep['funding_summary']['cash_revenue']);
        $this->assertEquals(100.00, (float) $rep['funding_summary']['unclassified_revenue']);
        $this->assertTrue((bool) $rep['sales'][0]['is_unclassified']);
        $this->assertStringContainsString('غير مصنف', $rep['sales'][0]['funding_label']);

        // Verify Subscription Invoices/Payments endpoint marks NULL payment_method as unclassified, NEVER cash_revenue
        $subs = $this->actingAs($admin)->getJson('/api/admin/subscriptions/invoices')->assertStatus(200)->json();
        $this->assertEquals(0.00, (float) $subs['summary']['cash_revenue']);
        $this->assertEquals(300.00, (float) $subs['summary']['unclassified_revenue']);
        $this->assertEquals('unclassified', $subs['payments'][0]['classification_status']);

        // Verify teacher payable balance does NOT silently include unclassified legacy sales as payable cash
        $payouts = $this->actingAs($admin)->getJson('/api/admin/payouts')->assertStatus(200)->json();
        $tRow = collect($payouts['balances'])->firstWhere('id', $teacher->id);
        $this->assertEquals(0.00, (float) $tRow['pending_payout']);
    }

    public function test_classify_legacy_command_defaults_to_dry_run_outputs_csv_and_does_not_mutate_database()
    {
        $admin = $this->createSuperAdmin();
        $teacher = User::factory()->create(['role' => 'teacher', 'status' => 'active', 'name' => 'مستر تيست']);
        $teacher2 = User::factory()->create(['role' => 'teacher', 'status' => 'active', 'name' => 'أحمد المعلم']);
        $student = User::factory()->create(['role' => 'student', 'status' => 'active']);
        $plan = $this->createPlan(['price' => 350, 'billing_type' => 'monthly']);
        $sub1 = TeacherSubscription::create([
            'teacher_id' => $teacher->id,
            'plan_id' => $plan->id,
            'status' => 'Active',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addDays(30)->toDateString(),
        ]);
        $sub2 = TeacherSubscription::create([
            'teacher_id' => $teacher2->id,
            'plan_id' => $plan->id,
            'status' => 'Active',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addDays(30)->toDateString(),
        ]);

        // Seed 7 legacy admin-activated subscription_payments (#5 & #6 test, others non-cash pending owner confirmation)
        for ($i = 1; $i <= 7; $i++) {
            SubscriptionPayment::create([
                'teacher_subscription_id' => in_array($i, [5, 6], true) ? $sub1->id : $sub2->id,
                'amount' => $i === 5 ? 699 : ($i === 6 ? 20 : 350),
                'payment_status' => 'Paid',
                'payment_date' => now()->subDays(10 - $i),
                'admin_id' => $admin->id,
                'admin_name' => $admin->name,
                'payment_method' => null,
                'is_non_cash' => false,
                'is_test' => false,
            ]);
        }

        // Seed 8 legacy money_ledger rows (#4, #5, #7, #8 should be proposed as is_test)
        for ($i = 1; $i <= 8; $i++) {
            MoneyLedgerService::recordEvent([
                'event_type' => 'course_sale',
                'amount_paid_piasters' => 5000,
                'teacher_share_piasters' => 5000,
                'platform_share_piasters' => 0,
                'teacher_id' => $teacher2->id,
                'student_id' => $student->id,
                'payment_method' => 'wallet',
                'idempotency_key' => "legacy-ml-{$i}",
                'occurred_at' => now()->subDays(9 - $i),
            ]);
        }

        // Seed legacy wallet_transactions with NULL cash_status (code redemption vs admin credit)
        $code = \App\Models\PurchaseCode::create([
            'code' => 'LEGACY-CODE-1',
            'type' => 'wallet',
            'code_type' => 'wallet',
            'amount' => 200.00,
            'is_redeemed' => true,
            'redeemed_by' => $student->id,
            'redeemed_at' => now()->subDays(5),
        ]);
        $wallet = Wallet::create(['student_id' => $student->id, 'balance' => 300.00]);
        $wtxCode = WalletTransaction::create([
            'wallet_id' => $wallet->id,
            'type' => 'recharge',
            'amount' => 200.00,
            'description' => 'شحن المحفظة عن طريق كود: LEGACY-CODE-1',
            'reference_id' => $code->id,
            'cash_status' => null,
            'source_type' => null,
        ]);
        $wtxAdmin = WalletTransaction::create([
            'wallet_id' => $wallet->id,
            'type' => 'recharge',
            'amount' => 100.00,
            'description' => 'إضافة رصيد بواسطة المسؤول',
            'reference_id' => null,
            'cash_status' => null,
            'source_type' => null,
        ]);

        $csvPath = storage_path('framework/testing/classify_legacy_test_' . uniqid() . '.csv');
        $exitCode = \Illuminate\Support\Facades\Artisan::call('finance:classify-legacy', [
            '--dry-run' => true,
            '--csv' => $csvPath,
        ]);

        $this->assertEquals(0, $exitCode);
        $this->assertFileExists($csvPath);
        $csv = file_get_contents($csvPath);
        $this->assertStringContainsString('subscription_payments,5,', $csv);
        $this->assertStringContainsString('subscription_payments,6,', $csv);
        $this->assertStringContainsString('money_ledger,4,', $csv);
        $this->assertStringContainsString('money_ledger,5,', $csv);
        $this->assertStringContainsString('money_ledger,7,', $csv);
        $this->assertStringContainsString('money_ledger,8,', $csv);
        $this->assertStringContainsString("wallet_transactions,{$wtxCode->id},", $csv);
        $this->assertStringContainsString("wallet_transactions,{$wtxAdmin->id},", $csv);
        $this->assertStringContainsString('dry_run', $csv);
        @unlink($csvPath);

        // Verify dry-run performed ZERO database writes
        $this->assertFalse((bool) SubscriptionPayment::find(5)->is_test);
        $this->assertFalse((bool) SubscriptionPayment::find(1)->is_non_cash);
        $this->assertFalse((bool) MoneyLedger::find(4)->is_test);
        $this->assertNull($wtxCode->fresh()->cash_status);
        $this->assertNull($wtxAdmin->fresh()->cash_status);
    }

    public function test_classify_legacy_confirm_cash_validates_method_defaults_to_dry_run_and_audit_logs_apply()
    {
        $admin = $this->createSuperAdmin();
        $teacher = User::factory()->create(['role' => 'teacher', 'status' => 'active', 'name' => 'مستر جمعه العيادي']);
        $testTeacher = User::factory()->create(['role' => 'teacher', 'status' => 'active', 'name' => 'مستر تيست']);
        $plan = $this->createPlan(['price' => 350, 'billing_type' => 'monthly']);
        $sub = TeacherSubscription::create([
            'teacher_id' => $teacher->id,
            'plan_id' => $plan->id,
            'status' => 'Active',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addDays(30)->toDateString(),
        ]);
        $testSub = TeacherSubscription::create([
            'teacher_id' => $testTeacher->id,
            'plan_id' => $plan->id,
            'status' => 'Active',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addDays(30)->toDateString(),
        ]);

        $p1 = SubscriptionPayment::create([
            'teacher_subscription_id' => $sub->id,
            'amount' => 300.00,
            'payment_status' => 'Paid',
            'payment_date' => now()->subDays(3),
            'admin_id' => $admin->id,
            'admin_name' => $admin->name,
            'payment_method' => 'admin_activation',
            'is_non_cash' => true,
            'is_test' => false,
        ]);
        $p2 = SubscriptionPayment::create([
            'teacher_subscription_id' => $sub->id,
            'amount' => 350.00,
            'payment_status' => 'Paid',
            'payment_date' => now()->subDay(),
            'admin_id' => $admin->id,
            'admin_name' => $admin->name,
            'payment_method' => 'admin_activation',
            'is_non_cash' => true,
            'is_test' => false,
        ]);
        $pTest = SubscriptionPayment::create([
            'teacher_subscription_id' => $testSub->id,
            'amount' => 20.00,
            'payment_status' => 'Paid',
            'payment_date' => now()->subDay(),
            'admin_id' => $admin->id,
            'admin_name' => $admin->name,
            'payment_method' => 'admin_activation',
            'is_non_cash' => true,
            'is_test' => true,
        ]);

        // 1. Invalid method is rejected
        $badMethod = \Illuminate\Support\Facades\Artisan::call('finance:classify-legacy', [
            '--confirm-cash' => "{$p1->id}",
            '--method' => 'cash_invalid',
        ]);
        $this->assertEquals(1, $badMethod);

        // 2. Test payment cannot be confirmed as cash
        $refuseTest = \Illuminate\Support\Facades\Artisan::call('finance:classify-legacy', [
            '--confirm-cash' => "{$pTest->id}",
            '--method' => 'vodafone_cash',
        ]);
        $this->assertEquals(1, $refuseTest);

        // 3. Default dry-run writes NOTHING and creates ZERO audit logs
        $dryCode = \Illuminate\Support\Facades\Artisan::call('finance:classify-legacy', [
            '--confirm-cash' => "{$p1->id},{$p2->id}",
            '--method' => 'vodafone_cash',
        ]);
        $this->assertEquals(0, $dryCode);
        $this->assertTrue((bool) $p1->fresh()->is_non_cash);
        $this->assertEquals('admin_activation', $p1->fresh()->payment_method);
        $this->assertEquals(0, FinancialAuditLog::count());

        // 4. Explicit --apply updates payments to cash & creates FinancialAuditLog entries
        $applyCode = \Illuminate\Support\Facades\Artisan::call('finance:classify-legacy', [
            '--confirm-cash' => "{$p1->id},{$p2->id}",
            '--method' => 'bank_transfer',
            '--apply' => true,
        ]);
        $this->assertEquals(0, $applyCode);

        $this->assertFalse((bool) $p1->fresh()->is_non_cash);
        $this->assertFalse((bool) $p1->fresh()->is_test);
        $this->assertEquals('bank_transfer', $p1->fresh()->payment_method);
        $this->assertFalse((bool) $p2->fresh()->is_non_cash);
        $this->assertEquals('bank_transfer', $p2->fresh()->payment_method);

        $auditLogs = FinancialAuditLog::where('action', 'legacy_confirm_cash')->get();
        $this->assertCount(2, $auditLogs);
        $this->assertStringContainsString("subscription_payments#{$p1->id}", $auditLogs[0]->reason);
        $this->assertStringContainsString('bank_transfer', $auditLogs[0]->new_value);
    }
}
