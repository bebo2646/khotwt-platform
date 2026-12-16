<?php

namespace Tests\Feature;

use App\Models\AdminActivityLog;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\MoneyLedger;
use App\Models\PlatformSetting;
use App\Models\SubscriptionInvoice;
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
}
