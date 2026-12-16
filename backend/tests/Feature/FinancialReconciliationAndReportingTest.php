<?php

namespace Tests\Feature;

use App\Models\AdminActivityLog;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\MoneyLedger;
use App\Models\PlatformSetting;
use App\Models\PurchaseCode;
use App\Models\SubscriptionPlan;
use App\Models\TeacherPayout;
use App\Models\TeacherSubscription;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use App\Services\FinancialReconciliationService;
use App\Services\MoneyLedgerService;
use App\Services\RevenueSharingService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Tests\TestCase;

class FinancialReconciliationAndReportingTest extends TestCase
{
    use RefreshDatabase;

    private function createSuperAdmin(): User
    {
        return User::factory()->create([
            'role' => 'admin',
            'is_super_admin' => true,
            'is_super' => true,
            'status' => 'active',
            'approval_status' => 'approved',
        ]);
    }

    private function createPlan(array $overrides = []): SubscriptionPlan
    {
        return SubscriptionPlan::create(array_merge([
            'name' => 'Plan ' . uniqid(),
            'slug' => 'plan-' . uniqid(),
            'price' => 0,
            'price_egp' => 0,
            'student_codes' => 100,
            'video_storage_gb' => 50,
            'billing_type' => 'revenue_sharing',
            'commission_percentage' => 30.00,
            'active' => true,
        ], $overrides));
    }

    private function createCourse(User $teacher, float $price = 300.00): Course
    {
        return Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Course ' . uniqid(),
            'description' => 'Test Course Description',
            'price' => $price,
            'is_published' => true,
            'subject' => 'math',
            'grade' => 'third_secondary',
        ]);
    }

    public function test_worked_example_300_egp_100_students_70_30_split_reconciles_across_all_admin_endpoints()
    {
        $admin = $this->createSuperAdmin();
        $teacher = User::factory()->create(['role' => 'teacher', 'status' => 'active']);
        $plan = $this->createPlan([
            'billing_type' => 'revenue_sharing',
            'commission_percentage' => 30.00,
        ]);
        TeacherSubscription::create([
            'teacher_id' => $teacher->id,
            'plan_id' => $plan->id,
            'status' => 'Active',
            'start_date' => Carbon::now()->subDay()->toDateString(),
            'end_date' => Carbon::now()->addDays(29)->toDateString(),
        ]);

        $course = $this->createCourse($teacher, 300.00);

        for ($i = 0; $i < 100; $i++) {
            $student = User::factory()->create(['role' => 'student']);
            RevenueSharingService::handlePurchase(
                $student->id,
                $teacher->id,
                300.00,
                $course->id,
                null,
                null,
                null,
                'code'
            );
        }

        // 1. Admin Dashboard
        $dashRes = $this->actingAs($admin)->getJson('/api/admin/dashboard');
        $dashRes->assertStatus(200);
        $dash = $dashRes->json();

        $this->assertEquals(30000.00, (float) $dash['net_revenue']);
        $this->assertEquals(9000.00, (float) $dash['commission_lifetime']);
        $this->assertEquals(9000.00, (float) $dash['platform_commission_lifetime']);
        $this->assertEquals(9000.00, (float) $dash['platform_commission_this_month']);
        $this->assertEquals(9000.00, (float) $dash['platform_commission_today']);
        $this->assertEquals(21000.00, (float) $dash['pending_teacher_payouts']);
        $this->assertEquals(21000.00, (float) $dash['teachers_share_total']);
        $this->assertEquals(9000.00, (float) $dash['platform_total_income']);

        // 2. Admin Reports
        $repRes = $this->actingAs($admin)->getJson('/api/admin/reports?range=all');
        $repRes->assertStatus(200);
        $rep = $repRes->json('data');

        $this->assertEquals(30000.00, (float) $rep['total_revenue']);
        $this->assertEquals(21000.00, (float) $rep['teacher_share_total']);
        $this->assertEquals(9000.00, (float) $rep['platform_share_total']);
        $this->assertEquals(100, (int) $rep['paid_sales_count']);
        $this->assertEquals(0, (int) $rep['free_enrollments_count']);
        $this->assertEquals(30000.00, (float) $rep['funding_summary']['cash_revenue']);
        $this->assertEquals(0.00, (float) $rep['funding_summary']['non_cash_admin_credit_revenue']);

        // 3. Admin Payouts
        $payoutRes = $this->actingAs($admin)->getJson('/api/admin/payouts');
        $payoutRes->assertStatus(200);
        $payouts = $payoutRes->json();

        $this->assertCount(1, $payouts['balances']);
        $this->assertEquals(21000.00, (float) $payouts['balances'][0]['pending_payout']);
        $this->assertEquals(21000.00, (float) $payouts['pending_payouts'][0]['pending_amount']);

        // 4. Financial Dashboard
        $finRes = $this->actingAs($admin)->getJson('/api/admin/financial/dashboard?range=all');
        $finRes->assertStatus(200);
        $fin = $finRes->json();

        $this->assertEquals(30000.00, (float) $fin['summary']['filtered_total']);
        $this->assertEquals(21000.00, (float) $fin['summary']['teachers_earnings']);
        $this->assertEquals(9000.00, (float) $fin['summary']['platform_commission']);
        $this->assertFalse($fin['alerts']['revenue_mismatch']['mismatch']);
    }

    public function test_teacher_gross_sales_vs_pending_dues_and_platform_commission_reconcile_like_goma_case()
    {
        $admin = $this->createSuperAdmin();
        $teacher = User::factory()->create(['role' => 'teacher', 'name' => 'مستر جمعه العيادي', 'status' => 'active']);
        $student = User::factory()->create(['role' => 'student']);

        // 3 x 50 EGP @ 0% commission = 150.00 teacher, 0.00 platform
        for ($i = 1; $i <= 3; $i++) {
            MoneyLedgerService::recordEvent([
                'event_type' => 'course_sale',
                'amount_paid_piasters' => 5000,
                'teacher_share_piasters' => 5000,
                'platform_share_piasters' => 0,
                'teacher_id' => $teacher->id,
                'student_id' => $student->id,
                'payment_method' => 'wallet',
                'funding_source' => FinancialReconciliationService::FUNDING_ADMIN_CREDIT,
                'idempotency_key' => "goma-course-{$i}",
                'occurred_at' => now(),
            ]);
        }

        // 2 x 21 EGP @ 20% commission = 33.60 teacher, 8.40 platform
        for ($i = 1; $i <= 2; $i++) {
            MoneyLedgerService::recordEvent([
                'event_type' => 'exam_sale',
                'amount_paid_piasters' => 2100,
                'teacher_share_piasters' => 1680,
                'platform_share_piasters' => 420,
                'teacher_id' => $teacher->id,
                'student_id' => $student->id,
                'payment_method' => 'wallet',
                'funding_source' => FinancialReconciliationService::FUNDING_ADMIN_CREDIT,
                'idempotency_key' => "goma-exam-{$i}",
                'occurred_at' => now(),
            ]);
        }

        // 1 subscription payment = 350 EGP (platform only, NOT in GMV)
        MoneyLedgerService::recordEvent([
            'event_type' => 'subscription_payment',
            'amount_paid_piasters' => 35000,
            'teacher_share_piasters' => 0,
            'platform_share_piasters' => 35000,
            'teacher_id' => $teacher->id,
            'payment_method' => 'subscription',
            'idempotency_key' => 'goma-sub-1',
            'occurred_at' => now(),
        ]);

        $dash = $this->actingAs($admin)->getJson('/api/admin/dashboard')->assertStatus(200)->json();
        $this->assertEquals(192.00, (float) $dash['net_revenue']);
        $this->assertEquals(8.40, (float) $dash['platform_commission_lifetime']);
        // Admin-credit-funded sales are excluded from payable payouts and tracked as non-cash unpayable
        $this->assertEquals(0.00, (float) $dash['pending_teacher_payouts']);
        $this->assertEquals(183.60, (float) $dash['non_cash_teacher_earnings']);
        $this->assertEquals(358.40, (float) $dash['platform_total_income']); // 8.40 + 350.00

        $rep = $this->actingAs($admin)->getJson('/api/admin/reports?range=all')->assertStatus(200)->json('data');
        $this->assertCount(1, $rep['teacher_revenue']);
        $tr = $rep['teacher_revenue'][0];
        $this->assertEquals(192.00, (float) $tr['total_revenue']);
        $this->assertEquals(183.60, (float) $tr['teacher_share']);
        $this->assertEquals(8.40, (float) $tr['platform_share']);
        $this->assertEquals(183.60, (float) $tr['pending_dues']);
        $this->assertEquals(358.40, (float) $rep['platform_total_income']);
    }

    public function test_zero_value_free_enrollments_are_excluded_from_paid_sales_and_aov()
    {
        $admin = $this->createSuperAdmin();
        $teacher = User::factory()->create(['role' => 'teacher', 'status' => 'active']);
        $student1 = User::factory()->create(['role' => 'student']);
        $student2 = User::factory()->create(['role' => 'student']);

        $freeCourse = $this->createCourse($teacher, 0.00);
        $paidCourse = $this->createCourse($teacher, 100.00);

        // New free enrollment via RevenueSharingService must NOT create a 0 EGP money_ledger invoice
        RevenueSharingService::handlePurchase($student1->id, $teacher->id, 0.00, $freeCourse->id);
        $this->assertEquals(0, MoneyLedger::count());

        // Paid purchase creates 1 ledger invoice
        RevenueSharingService::handlePurchase($student2->id, $teacher->id, 100.00, $paidCourse->id, null, null, null, 'code');
        $this->assertEquals(1, MoneyLedger::count());

        // Legacy historical 0 EGP row in money_ledger must be separated into free_enrollments, NOT paid sales
        MoneyLedgerService::recordEvent([
            'event_type' => 'course_sale',
            'amount_paid_piasters' => 0,
            'teacher_share_piasters' => 0,
            'platform_share_piasters' => 0,
            'teacher_id' => $teacher->id,
            'student_id' => $student1->id,
            'course_id' => $freeCourse->id,
            'payment_method' => 'wallet',
            'idempotency_key' => 'legacy-free-row',
            'occurred_at' => now(),
        ]);

        $rep = $this->actingAs($admin)->getJson('/api/admin/reports?range=all')->assertStatus(200)->json('data');
        $this->assertEquals(1, (int) $rep['paid_sales_count']);
        $this->assertEquals(1, (int) $rep['free_enrollments_count']);
        $this->assertCount(1, $rep['sales']);
        $this->assertCount(1, $rep['free_enrollments']);

        // Teachers financial report AOV must divide by paid sales count (100 / 1 = 100), NOT 100 / 2 = 50
        $tRep = $this->actingAs($admin)->getJson('/api/admin/financial/teachers')->assertStatus(200)->json();
        $row = collect($tRep)->firstWhere('teacher.id', $teacher->id);
        $this->assertEquals(1, (int) $row['sales_count']);
        $this->assertEquals(1, (int) $row['free_enrollments_count']);
        $this->assertEquals(100.00, (float) $row['avg_order_value']);
    }

    public function test_funding_source_separates_manual_admin_wallet_credits_from_real_code_redemptions()
    {
        $admin = $this->createSuperAdmin();
        $teacher = User::factory()->create(['role' => 'teacher', 'status' => 'active']);
        $studentAdminFunded = User::factory()->create(['role' => 'student']);
        $studentCodeFunded = User::factory()->create(['role' => 'student']);
        $course = $this->createCourse($teacher, 100.00);

        // Student A funded strictly via manual admin wallet adjustment
        $walletA = Wallet::create(['student_id' => $studentAdminFunded->id, 'balance' => 100.00]);
        WalletTransaction::create([
            'wallet_id' => $walletA->id,
            'type' => 'recharge',
            'amount' => 100.00,
            'description' => 'شحن الرصيد (+ إضافة رصيد بواسطة المسؤول)',
            'reference_id' => null,
            'created_at' => Carbon::now()->subMinutes(10),
        ]);
        AdminActivityLog::create([
            'admin_name' => $admin->name,
            'action_type' => "Wallet Adjustment (increase: 100 ج.م) for Student ID: {$studentAdminFunded->id}",
            'deleted_count' => 0,
            'created_at' => Carbon::now()->subMinutes(10),
        ]);

        RevenueSharingService::handlePurchase($studentAdminFunded->id, $teacher->id, 100.00, $course->id, null, null, null, 'wallet');

        // Student B funded via a real purchase code
        $code = PurchaseCode::create([
            'code' => 'ELM-TESTCASH1',
            'type' => 'course',
            'code_type' => 'course',
            'amount' => 100.00,
            'course_id' => $course->id,
            'is_redeemed' => true,
            'redeemed_by' => $studentCodeFunded->id,
            'redeemed_at' => now(),
        ]);
        RevenueSharingService::handlePurchase($studentCodeFunded->id, $teacher->id, 100.00, $course->id, null, null, $code->id, 'code');

        // Default report: both included (200 total), clearly labeled 100 cash vs 100 non-cash
        $repAll = $this->actingAs($admin)->getJson('/api/admin/reports?range=all')->assertStatus(200)->json('data');
        $this->assertEquals(200.00, (float) $repAll['total_revenue']);
        $this->assertEquals(100.00, (float) $repAll['funding_summary']['cash_revenue']);
        $this->assertEquals(100.00, (float) $repAll['funding_summary']['non_cash_admin_credit_revenue']);

        // With exclude_non_cash=1: only the 100 EGP code-funded sale remains
        $repCashOnly = $this->actingAs($admin)->getJson('/api/admin/reports?range=all&exclude_non_cash=1')->assertStatus(200)->json('data');
        $this->assertEquals(100.00, (float) $repCashOnly['total_revenue']);
        $this->assertCount(1, $repCashOnly['sales']);
        $this->assertEquals('cash_code', $repCashOnly['sales'][0]['funding_source']);
    }

    public function test_rounding_edge_cases_and_reconcile_command_export_csv()
    {
        $teacher = User::factory()->create(['role' => 'teacher', 'status' => 'active']);
        $student = User::factory()->create(['role' => 'student']);
        $plan = $this->createPlan([
            'billing_type' => 'revenue_sharing',
            'commission_percentage' => 33.33,
        ]);
        TeacherSubscription::create([
            'teacher_id' => $teacher->id,
            'plan_id' => $plan->id,
            'status' => 'Active',
            'start_date' => Carbon::now()->subDay()->toDateString(),
            'end_date' => Carbon::now()->addDays(29)->toDateString(),
        ]);

        $course = $this->createCourse($teacher, 49.83);
        RevenueSharingService::handlePurchase($student->id, $teacher->id, 49.83, $course->id, null, null, null, 'code');

        $ledger = MoneyLedger::first();
        // 4983 * 0.3333 = 1660.8339 -> 1661 piasters (16.61 EGP), teacher = 3322 piasters (33.22 EGP), sum = 4983 exact!
        $this->assertEquals(4983, $ledger->amount_paid_piasters);
        $this->assertEquals(1661, $ledger->platform_share_piasters);
        $this->assertEquals(3322, $ledger->teacher_share_piasters);
        $this->assertEquals($ledger->amount_paid_piasters, $ledger->teacher_share_piasters + $ledger->platform_share_piasters);

        $csvPath = storage_path('framework/testing/reconcile_test_' . uniqid() . '.csv');
        $exitCode = Artisan::call('finance:reconcile', ['--csv' => $csvPath]);
        $this->assertEquals(0, $exitCode);
        $this->assertFileExists($csvPath);
        $csvContent = file_get_contents($csvPath);
        $this->assertStringContainsString('49.83', $csvContent);
        @unlink($csvPath);
    }
}
