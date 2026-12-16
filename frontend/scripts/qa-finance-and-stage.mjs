import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE_URL = process.env.QA_BASE_URL || 'http://127.0.0.1:4175'
const OUT_DIR = path.resolve('D:/manst ellem/qa-screenshots/finance-and-stage')
fs.mkdirSync(OUT_DIR, { recursive: true })

const LIVE_TAXONOMY = {
  departments: [
    { id: 1, name: 'المرحلة المدرسية', slug: 'school', is_active: true, order: 1 },
    { id: 2, name: 'المرحلة الجامعية', slug: 'university', is_active: true, order: 2 },
  ],
  stages: [
    { id: 1, name: 'المرحلة الابتدائية', slug: 'primary', sector: 'school', order: 1, is_active: true, active_grades: [] },
    {
      id: 2, name: 'المرحلة الإعدادية', slug: 'preparatory', sector: 'school', order: 2, is_active: true,
      active_grades: [
        { id: 7, stage_id: 2, name: 'الصف الأول الإعدادي', slug: 'first_preparatory', order: 1, is_active: true },
        { id: 8, stage_id: 2, name: 'الصف الثاني الإعدادي', slug: 'second_preparatory', order: 2, is_active: true },
        { id: 9, stage_id: 2, name: 'الصف الثالث الإعدادي', slug: 'third_preparatory', order: 3, is_active: true },
      ],
    },
    {
      id: 3, name: 'المرحلة الثانوية', slug: 'secondary', sector: 'school', order: 3, is_active: true,
      active_grades: [
        { id: 10, stage_id: 3, name: 'الصف الأول الثانوي', slug: 'first_secondary', order: 1, is_active: true },
        { id: 11, stage_id: 3, name: 'الصف الثاني الثانوي', slug: 'second_secondary', order: 2, is_active: true },
        { id: 12, stage_id: 3, name: 'الصف الثالث الثانوي', slug: 'third_secondary', order: 3, is_active: true },
        { id: 14, stage_id: 3, name: 'الصف الاول بكالوريا', slug: 'alsf-alaol-bkalorya', order: 4, is_active: true },
      ],
    },
    {
      id: 16, name: 'المرحلة الجامعيه', slug: 'faclty', sector: 'university', order: 4, is_active: true,
      active_grades: [
        { id: 15, stage_id: 16, name: 'الفرقه الاولي', slug: 'alfrkh-alaoly', order: 1, is_active: true },
        { id: 16, stage_id: 16, name: 'الفرقه التانية', slug: 'alfrkh-altany', order: 2, is_active: true },
      ],
    },
  ],
  grades: [
    { id: 7, stage_id: 2, name: 'الصف الأول الإعدادي', slug: 'first_preparatory', order: 1, is_active: true },
    { id: 8, stage_id: 2, name: 'الصف الثاني الإعدادي', slug: 'second_preparatory', order: 2, is_active: true },
    { id: 9, stage_id: 2, name: 'الصف الثالث الإعدادي', slug: 'third_preparatory', order: 3, is_active: true },
    { id: 10, stage_id: 3, name: 'الصف الأول الثانوي', slug: 'first_secondary', order: 1, is_active: true },
    { id: 11, stage_id: 3, name: 'الصف الثاني الثانوي', slug: 'second_secondary', order: 2, is_active: true },
    { id: 12, stage_id: 3, name: 'الصف الثالث الثانوي', slug: 'third_secondary', order: 3, is_active: true },
    { id: 14, stage_id: 3, name: 'الصف الاول بكالوريا', slug: 'alsf-alaol-bkalorya', order: 4, is_active: true },
    { id: 15, stage_id: 16, name: 'الفرقه الاولي', slug: 'alfrkh-alaoly', order: 1, is_active: true },
    { id: 16, stage_id: 16, name: 'الفرقه التانية', slug: 'alfrkh-altany', order: 2, is_active: true },
  ],
  subjects: [],
}

const MOCK_PLANS = [
  {
    id: 1, name: 'Starter', slug: 'starter', billing_type: 'monthly', commission_percentage: 0, max_courses: 5,
    student_cap: 20, price_monthly: 350, price_monthly_formatted: '350 ج.م', price_annual: 3360, price_annual_formatted: '3,360 ج.م',
    annual_monthly_equivalent_formatted: '280 ج.م', annual_savings_formatted: '840 ج.م', annual_discount_percent: 20,
    extra_student_price: 15, extra_student_price_formatted: '15 ج.م', video_gb: 20, storage_gb: 20, features: ['دعم فني كامل'],
    is_recommended: false, sort_order: 1, active: true,
  },
  {
    id: 2, name: 'Pro', slug: 'pro', billing_type: 'monthly', commission_percentage: 0, max_courses: 15,
    student_cap: 100, price_monthly: 650, price_monthly_formatted: '650 ج.م', price_annual: 6240, price_annual_formatted: '6,240 ج.م',
    annual_monthly_equivalent_formatted: '520 ج.م', annual_savings_formatted: '1,560 ج.م', annual_discount_percent: 20,
    extra_student_price: 10, extra_student_price_formatted: '10 ج.م', video_gb: 60, storage_gb: 60, features: ['تحليلات متقدمة'],
    is_recommended: true, sort_order: 2, active: true,
  },
  {
    id: 3, name: 'شريك النجاح 30%', slug: 'partner-30', billing_type: 'revenue_sharing', commission_percentage: 30, max_courses: 0,
    student_cap: 0, price_monthly: 0, price_monthly_formatted: '0 ج.م', price_annual: 0, price_annual_formatted: '0 ج.م',
    annual_monthly_equivalent_formatted: '0 ج.م', annual_savings_formatted: '0 ج.م', annual_discount_percent: 0,
    extra_student_price: 0, extra_student_price_formatted: '0 ج.م', video_gb: 100, storage_gb: 100, features: ['بدون اشتراك شهري ثابت'],
    is_recommended: false, sort_order: 3, active: true,
  },
]

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`)
}

async function setupRoutes(page, state) {
  await page.route('**/*', async (route) => {
    const url = route.request().url()
    const method = route.request().method()

    if (url.includes('Y6NCWZk9FKRaRN8R6R9Qi87dsbK3jYMYT3CAYF0k.png')) {
      return route.fulfill({ status: 404, body: 'Not Found' })
    }
    if (!url.includes('/api/')) return route.continue()

    if (url.includes('/api/config') || url.includes('/api/settings') || url.includes('/api/platform-settings')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ maintenance: false, site_name: 'خطوتك' }) })
    }
    if (url.includes('/api/taxonomy')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(LIVE_TAXONOMY) })
    }
    if (url.includes('/api/notifications')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [], unread_count: 0 }) })
    }
    if (url.includes('/api/subscription-plans') || url.includes('/api/admin/subscription-plans')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ plans: MOCK_PLANS }) })
    }
    if (url.includes('/api/student/dashboard')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          wallet_balance: '150.00',
          overall_progress_percentage: 40,
          stats: { enrolled_courses_count: 1, completed_lectures_count: 2, exams_solved_count: 1, average_score: 90 },
          courses: [
            { id: 4, title: 'الكورس التأسيس في الرياضيات', subject: 'math', grade: 'second_secondary', cover_image: 'https://khotwt-platform-production.up.railway.app/storage/uploads/Y6NCWZk9FKRaRN8R6R9Qi87dsbK3jYMYT3CAYF0k.png', progress_percentage: 40, teacher: { name: 'مستر جمعه العيادي' } },
          ],
          last_watched: [
            { course_id: 4, package_id: null, course_title: 'الكورس التأسيس في الرياضيات', course_cover: 'https://khotwt-platform-production.up.railway.app/storage/uploads/Y6NCWZk9FKRaRN8R6R9Qi87dsbK3jYMYT3CAYF0k.png', teacher_name: 'مستر جمعه العيادي', video_id: 1, video_title: 'الدرس الأول', watched_seconds: 300, duration_seconds: 900, progress_percentage: 33, lesson_id: 10, purchase_type: 'course' },
          ],
          upcoming_exams: [],
          exam_history: [],
          homework_history: [],
        }),
      })
    }
    if (url.includes('/api/student/recommended-courses')) {
      const g = LIVE_TAXONOMY.grades.find((x) => x.slug === state.studentGrade)
      const s = g ? LIVE_TAXONOMY.stages.find((x) => x.id === g.stage_id) : null
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          stage_missing: false,
          courses: [{ id: 101, title: `كورس ${g?.name || state.studentGrade}`, price: 150, subject: 'math', grade: state.studentGrade, cover_image: null, teacher: { id: 12, name: 'مستر جمعه' } }],
          packages: [],
          monthly_exams: [],
          profile_info: {
            has_grade: true,
            stage_id: s?.id || null,
            stage_slug: s?.slug || null,
            stage_name: s?.name === 'المرحلة الجامعيه' ? 'المرحلة الجامعية' : (s?.name || ''),
            grade_key: state.studentGrade,
            grade_name: g?.name || state.studentGrade,
            is_university: s?.sector === 'university',
            sector: s?.sector || 'school',
          },
        }),
      })
    }
    if (url.includes('/api/student/profile/stage') && method === 'POST') {
      const body = route.request().postDataJSON()
      state.stagePosts.push(body)
      state.studentGrade = body.grade
      const g = LIVE_TAXONOMY.grades.find((x) => x.slug === state.studentGrade)
      const s = g ? LIVE_TAXONOMY.stages.find((x) => x.id === g.stage_id) : null
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'تم تحديث مرحلتك وصفك الدراسي بنجاح.',
          user: { id: 42, name: 'أحمد الطالب', email: 'student@test.com', role: 'student', grades: [state.studentGrade], approval_status: 'approved', must_change_password: false, category: s?.sector || 'school' },
          profile_info: {
            has_grade: true,
            stage_id: s?.id || null,
            stage_slug: s?.slug || null,
            stage_name: s?.name === 'المرحلة الجامعيه' ? 'المرحلة الجامعية' : (s?.name || ''),
            grade_key: state.studentGrade,
            grade_name: g?.name || state.studentGrade,
            is_university: s?.sector === 'university',
            sector: s?.sector || 'school',
          },
        }),
      })
    }
    if (url.includes('/api/teacher/subscription/upgrade-request') && method === 'POST') {
      state.planUpgradePosts.push(route.request().postDataJSON())
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'تم إرسال طلب التغيير بنجاح.' }) })
    }
    if (url.includes('/api/teacher/subscription')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          plan: MOCK_PLANS[0],
          effective_commission_rate: 0,
          cycle: 'monthly',
          status: 'Active',
          period_start: '2026-12-01',
          period_end: '2026-12-31',
          remaining_days: 15,
          is_expired: false,
          requires_attention: false,
          active_students: 9,
          paid_students: 1,
          free_only_students: 8,
          free_vs_paid_students: { active_students: 9, paid_students: 1, free_only_students: 8, student_cap: 20 },
          overage_students: 0,
          base_amount: 350, base_amount_formatted: '350 ج.م',
          overage_amount: 0, overage_amount_formatted: '0 ج.م',
          total_amount: 350, total_amount_formatted: '350 ج.م',
          paid_amount: 350, paid_amount_formatted: '350 ج.م',
          due_amount: 0, due_amount_formatted: '0 ج.م',
          next_due_date: '2026-12-31',
          usage: { video_gb_used: 4, video_gb_limit: 20, video_percent: 20, video_raw_percent: 20, video_status: 'ok', storage_gb_used: 3, storage_gb_limit: 20, storage_percent: 15, storage_raw_percent: 15, storage_status: 'ok' },
          breakdown: [],
          billing_history: [],
          plan_change_history: [],
          warnings: [],
        }),
      })
    }
    if (url.includes('/api/admin/subscriptions/invoices') && url.includes('/confirm') && method === 'POST') {
      state.confirmedInvoices.push(route.request().postDataJSON())
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'تم تأكيد سداد فاتورة الاشتراك بنجاح.', already_paid: false }) })
    }
    if (url.includes('/api/admin/subscriptions/invoices')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          summary: {
            mrr: 1350, lifetime_revenue: 2319, cash_revenue: 1600, non_cash_or_test_revenue: 719,
            this_month_revenue: 350, prev_month_revenue: 0, growth_percentage: null,
            active_teachers: 6, expired_teachers: 1, pending_invoices_count: 1, pending_invoices_amount: 650,
            overdue_invoices_count: 0, overdue_invoices_amount: 0,
          },
          invoices: [
            {
              id: 77, teacher_id: 12, teacher_name: 'مستر جمعه العيادي', plan_name: 'Pro', billing_type: 'monthly',
              period: '2026-12', period_start: '2026-12-01', period_end: '2026-12-31', kind: 'subscription', cycle: 'monthly',
              active_students: 9, overage_students: 0, base_amount: 650, overage_amount: 0, total_amount: 650, paid_amount: 0, due_amount: 650,
              status: state.confirmedInvoices.length > 0 ? 'Paid' : 'Pending',
              raw_status: state.confirmedInvoices.length > 0 ? 'Paid' : 'Pending',
              payment_method: 'manual_transfer', is_non_cash: false, is_test: false, receipt_reference: null,
              confirmed_by_name: state.confirmedInvoices.length > 0 ? 'أدمن النظام' : null, paid_at: null, notes: 'طلب سداد', rejected_reason: null, created_at: '2026-12-15 10:00:00',
            },
          ],
          payments: [
            { id: 10, teacher_id: 12, teacher_name: 'مستر جمعه العيادي', plan_name: 'Starter', billing_type: 'monthly', amount: 350, payment_status: 'Paid', payment_method: 'admin_activation', is_non_cash: true, is_test: false, admin_name: 'بلال الأدمن', notes: 'تجديد الباقة', payment_date: '2026-12-03 17:48:22' },
          ],
        }),
      })
    }
    if (url.includes('/api/admin/students/') && url.includes('/wallet/adjust') && method === 'POST') {
      state.walletAdjustPosts.push(route.request().postDataJSON())
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'تم تعديل محفظة الطالب بنجاح.', balance: 150 }) })
    }
    if (url.includes('/api/admin/finance/users/') && url.includes('/statement')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          user: { id: 13, name: 'belal taha', email: 'b@t.com', role: 'student' },
          balance_split: { total_balance: 150, real_cash_balance: 50, admin_credited_non_cash_balance: 100 },
          balance_check: { stored_balance: 150, computed_balance: 150, matches: true, difference: 0 },
          movements: [],
        }),
      })
    }
    if (url.includes('/api/admin/finance/balance-movements')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          movements: [
            {
              id: 'wtx-49', timestamp_cairo: '2026-09-07 04:27:13', user_id: 13, user_name: 'belal taha', user_role: 'student', user_role_label: 'طالب',
              direction: '+', amount: 50, balance_before: 0, balance_after: 50, source_type: 'admin_credit', source_label: 'إضافة إدارية',
              cash_status: 'non_cash', cash_status_label: 'غير نقدي (إداري)', category: 'gift', category_label: 'هدية', admin_name: 'بلال الأدمن',
              description: 'إضافة رصيد إداري', reason: 'هدية افتتاحية', reference_label: null,
            },
          ],
          pagination: { current_page: 1, per_page: 25, total: 1, last_page: 1 },
          summary: { total_count: 1, total_in: 50, total_out: 0, cash_volume: 300, non_cash_volume: 217, test_volume: 0, wallets_checked: 13, wallets_mismatched: 0, large_adjustment_threshold: 500 },
          wallet_mismatches: [],
        }),
      })
    }
    if (url.includes('/api/admin/payouts')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          balances: [
            { id: 12, name: 'مستر جمعه العيادي', email: 'g@t.com', subject: 'math', lifetime_earnings: 0, non_cash_unpayable_earnings: 183.6, non_cash_status_label: 'غير نقدي — غير قابل للصرف', lifetime_payouts: 0, pending_payout: 0 },
          ],
          logs: [],
        }),
      })
    }
    if (url.includes('/api/admin/reports')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            sales: [{ id: 1, amount: 50, teacher_share: 50, platform_share: 0, commission_rate: 0, funding_source: 'admin_credit', funding_label: 'رصيد إداري يدوي (غير نقدي)', description: 'شراء محتوى', teacher_name: 'مستر جمعه العيادي', created_at: '2026-09-07 03:55:52', wallet: { student: { name: 'طالب' } } }],
            free_enrollments: [],
            paid_sales_count: 1,
            free_enrollments_count: 9,
            funding_summary: { total_paid_revenue: 517, cash_revenue: 300, non_cash_admin_credit_revenue: 217, unknown_funding_revenue: 0, paid_sales_count: 8, free_enrollments_count: 9, cash_sales_count: 2, non_cash_sales_count: 6, mixed_sales_count: 0 },
            monthly_sales: [{ month: '2026-09', total: 217 }],
            total_revenue: 517, teacher_share_total: 183.6, platform_share_total: 333.4, subscription_revenue_total: 2319, platform_total_income: 2652.4,
            teacher_revenue: [{ teacher_id: 12, teacher_name: 'مستر جمعه العيادي', total_revenue: 192, teacher_share: 183.6, platform_share: 8.4, pending_dues: 0 }],
            refund_logs: [], wallet_adjustments: [], code_usages: [],
          },
        }),
      })
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
  })
}

async function seedAuth(context, role, theme = 'dark') {
  const userObj = role === 'admin'
    ? { id: 1, name: 'أدمن النظام', email: 'admin@test.com', role: 'admin', is_super_admin: true, is_super: true, approval_status: 'approved', must_change_password: false, permissions: ['dashboard.view', 'reports.view', 'payouts.manage', 'subscription_plans.manage', 'subscription_plans.edit'] }
    : role === 'teacher'
      ? { id: 12, name: 'مستر جمعه العيادي', email: 't@test.com', role: 'teacher', approval_status: 'approved', must_change_password: false }
      : { id: 42, name: 'أحمد الطالب', email: 's@test.com', role: 'student', grades: ['second_secondary'], approval_status: 'approved', must_change_password: false, category: 'school' }

  await context.addInitScript(({ user, theme }) => {
    localStorage.setItem('auth_token', 'qa-token')
    localStorage.setItem('elm_token', 'qa-token')
    localStorage.setItem('elm_user', JSON.stringify(user))
    localStorage.setItem('theme', theme)
    localStorage.setItem('elm_theme', theme)
  }, { user: userObj, theme })
}

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
})

try {
  // =========================================================================
  // 1. STUDENT STAGE MODAL E2E FLOW (1440px + 390px)
  // =========================================================================
  console.log('\n--- 1. Testing Student Stage/Grade Modal E2E ---')
  const stState = { studentGrade: 'second_secondary', stagePosts: [], planUpgradePosts: [], confirmedInvoices: [], walletAdjustPosts: [] }
  const stCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ar-EG' })
  await seedAuth(stCtx, 'student', 'dark')
  const stPage = await stCtx.newPage()
  await setupRoutes(stPage, stState)
  await stPage.goto(`${BASE_URL}/student/dashboard`, { waitUntil: 'networkidle' })
  await stPage.waitForTimeout(700)

  // Verify broken thumbnail handled by SafeCourseCover (0 naturalWidth === 0 imgs)
  const brokenCount = await stPage.evaluate(() => Array.from(document.querySelectorAll('img')).filter((i) => i.naturalWidth === 0).length)
  assert(brokenCount === 0, `Expected 0 broken images on student dashboard, found ${brokenCount}`)

  // Open stage modal via the stage pill button containing "تغيير"
  await stPage.locator('button', { hasText: 'تغيير' }).first().click()
  await stPage.waitForTimeout(300)

  // Check 4 stage chips lay out evenly (2 rows of 2) AND spelling is "المرحلة الجامعية"
  const chipCheck = await stPage.evaluate(() => {
    const modal = document.querySelector('[class*="max-w-lg"]')
    const chips = modal
      ? Array.from(modal.querySelectorAll('button')).filter((b) => (b.textContent || '').trim().startsWith('المرحلة'))
      : []
    return chips.map((c) => ({ text: c.textContent.trim(), top: Math.round(c.getBoundingClientRect().top) }))
  })
  assert(chipCheck.length === 4, `Expected 4 stage chips, found ${chipCheck.length}`)
  assert(chipCheck.some((c) => c.text === 'المرحلة الجامعية'), `Expected corrected spelling المرحلة الجامعية, got ${JSON.stringify(chipCheck)}`)
  const rowCounts = Object.values(chipCheck.reduce((acc, c) => { acc[c.top] = (acc[c.top] || 0) + 1; return acc }, {}))
  assert(rowCounts.every((cnt) => cnt === 2), `Expected even 2x2 grid for 4 stage chips, got row counts ${JSON.stringify(rowCounts)}`)
  await stPage.screenshot({ path: path.join(OUT_DIR, 'student-modal-1440.png') })

  // 1a. Stage-only: Click empty Primary stage -> must show empty state and disable Save button
  await stPage.getByRole('button', { name: 'المرحلة الابتدائية', exact: true }).click()
  await stPage.waitForTimeout(200)
  const saveDisabledOnPrimary = await stPage.getByRole('button', { name: 'حفظ المرحلة' }).isDisabled()
  assert(saveDisabledOnPrimary, 'Save button must be disabled when stage has 0 grades (Primary)')

  // 1b. Stage-only: Click Preparatory stage -> previous Secondary grade cleared, Save still disabled until grade picked
  await stPage.getByRole('button', { name: 'المرحلة الإعدادية', exact: true }).click()
  await stPage.waitForTimeout(200)
  const saveDisabledBeforeGrade = await stPage.getByRole('button', { name: 'حفظ المرحلة' }).isDisabled()
  assert(saveDisabledBeforeGrade, 'Save button must be disabled after switching stage until a grade of the NEW stage is picked')
  assert(stState.stagePosts.length === 0, 'Stage-only click must NOT send POST before grade is selected')

  // 1c. Grade-only: Switch back to Secondary and change second_secondary -> third_secondary, persist after reload
  await stPage.getByRole('button', { name: 'المرحلة الثانوية', exact: true }).click()
  await stPage.waitForTimeout(200)
  await stPage.getByRole('button', { name: 'الصف الثالث الثانوي', exact: true }).click()
  await stPage.waitForTimeout(150)
  await stPage.getByRole('button', { name: 'حفظ المرحلة' }).click()
  await stPage.waitForTimeout(600)
  assert(stState.stagePosts.length === 1 && stState.stagePosts[0].stage === 'secondary' && stState.stagePosts[0].grade === 'third_secondary', `Grade-only payload mismatch: ${JSON.stringify(stState.stagePosts[0])}`)
  await stPage.reload({ waitUntil: 'networkidle' })
  await stPage.waitForTimeout(500)
  const pillAfterGradeOnly = await stPage.locator('button', { hasText: 'مرحلتك:' }).first().textContent()
  assert(pillAfterGradeOnly?.includes('الثالث الثانوي'), `Grade-only change did not persist after reload: ${pillAfterGradeOnly}`)

  // 1d. Both stage + grade: Open modal -> Preparatory -> third_preparatory -> Save -> persist after reload
  await stPage.locator('button', { hasText: 'تغيير' }).first().click()
  await stPage.waitForTimeout(250)
  await stPage.getByRole('button', { name: 'المرحلة الإعدادية', exact: true }).click()
  await stPage.waitForTimeout(200)
  await stPage.getByRole('button', { name: 'الصف الثالث الإعدادي', exact: true }).click()
  await stPage.waitForTimeout(150)
  await stPage.getByRole('button', { name: 'حفظ المرحلة' }).click()
  await stPage.waitForTimeout(600)

  assert(stState.stagePosts.length === 2, 'Expected 2 POSTs to /student/profile/stage')
  assert(stState.stagePosts[1].stage === 'preparatory' && stState.stagePosts[1].grade === 'third_preparatory', `Payload must include stage + grade, got ${JSON.stringify(stState.stagePosts[1])}`)

  const pillTextAfterSave = await stPage.locator('button', { hasText: 'مرحلتك:' }).first().textContent()
  assert(pillTextAfterSave?.includes('الإعدادية') && pillTextAfterSave?.includes('الثالث الإعدادي'), `Pill did not update immediately: ${pillTextAfterSave}`)
  await stPage.screenshot({ path: path.join(OUT_DIR, 'student-dashboard-after-1440.png') })

  // Reload and verify persistence
  await stPage.reload({ waitUntil: 'networkidle' })
  await stPage.waitForTimeout(500)
  const pillTextAfterReload = await stPage.locator('button', { hasText: 'مرحلتك:' }).first().textContent()
  assert(pillTextAfterReload?.includes('الإعدادية'), `Stage did not persist after reload: ${pillTextAfterReload}`)
  console.log('✓ Student Stage/Grade Modal E2E PASSED (stage-only, grade-only, and both + reload)')
  await stCtx.close()

  // =========================================================================
  // 2. TEACHER /teacher/plans MODEL A vs B + CALCULATOR + SWITCH FLOW
  // =========================================================================
  console.log('\n--- 2. Testing Teacher Plans (Model A/B + Calculator) ---')
  const tState = { studentGrade: 'second_secondary', stagePosts: [], planUpgradePosts: [], confirmedInvoices: [], walletAdjustPosts: [] }
  const tCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ar-EG' })
  await seedAuth(tCtx, 'teacher', 'dark')
  const tPage = await tCtx.newPage()
  await setupRoutes(tPage, tState)
  await tPage.goto(`${BASE_URL}/teacher/plans`, { waitUntil: 'networkidle' })
  await tPage.waitForTimeout(600)

  await tPage.fill('#calc-students', '100')
  await tPage.fill('#calc-price', '300')
  await tPage.waitForTimeout(200)
  const calcBody = await tPage.textContent('body')
  assert(calcBody?.includes('30,000 ج.م'), 'Calculator must show 30,000 ج.م gross sales for 100 x 300')
  assert(calcBody?.includes('نموذج أ — الاشتراك الشهري الثابت') && calcBody?.includes('نموذج ب — نظام النسبة'), 'Both Model A and Model B sections must render')
  await tPage.screenshot({ path: path.join(OUT_DIR, 'teacher-plans-1440.png'), fullPage: true })

  // Switch to Model B
  await tPage.getByRole('button', { name: 'اختيار نظام النسبة' }).first().click()
  await tPage.waitForTimeout(500)
  assert(tState.planUpgradePosts.length === 1 && tState.planUpgradePosts[0].requested_plan_id === 3, `Expected plan switch to Model B id=3, got ${JSON.stringify(tState.planUpgradePosts)}`)
  console.log('✓ Teacher Plans Model A/B + Calculator PASSED')
  await tCtx.close()

  // =========================================================================
  // 3. ADMIN FINANCE OS FLOWS (Subscriptions Confirm + Balance Movements Credit)
  // =========================================================================
  console.log('\n--- 3. Testing Admin Finance OS (Subscriptions + Balance Movements + Payouts) ---')
  const aState = { studentGrade: 'second_secondary', stagePosts: [], planUpgradePosts: [], confirmedInvoices: [], walletAdjustPosts: [] }
  const aCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ar-EG' })
  await seedAuth(aCtx, 'admin', 'dark')
  const aPage = await aCtx.newPage()
  await setupRoutes(aPage, aState)

  // 3a. Subscriptions Invoice Confirmation
  await aPage.goto(`${BASE_URL}/admin/finance/subscriptions`, { waitUntil: 'networkidle' })
  await aPage.waitForTimeout(500)
  const subText = await aPage.textContent('body')
  assert(subText?.includes('—'), 'Growth must show "—" when previous month is 0')
  await aPage.screenshot({ path: path.join(OUT_DIR, 'admin-finance-subscriptions-1440.png') })
  await aPage.getByRole('button', { name: 'تأكيد السداد' }).first().click()
  await aPage.waitForTimeout(200)
  await aPage.getByRole('button', { name: 'تأكيد السداد وتفعيل الاشتراك' }).click()
  await aPage.waitForTimeout(400)
  assert(aState.confirmedInvoices.length === 1, 'Expected invoice confirmation POST')

  // 3b. Balance Movements + Admin Credit with Mandatory Reason
  await aPage.goto(`${BASE_URL}/admin/finance/balance-movements`, { waitUntil: 'networkidle' })
  await aPage.waitForTimeout(500)
  await aPage.screenshot({ path: path.join(OUT_DIR, 'admin-balance-movements-1440.png') })
  await aPage.getByRole('button', { name: 'تعديل رصيد طالب' }).click()
  await aPage.waitForTimeout(200)
  await aPage.locator('input[placeholder="مثال: 13"]').fill('13')
  await aPage.locator('input[step="0.01"]').fill('100')
  await aPage.locator('textarea').fill('تعويض عن مشكلة تقنية')
  await aPage.getByRole('button', { name: 'تسجيل حركة الرصيد' }).click()
  await aPage.waitForTimeout(400)
  assert(aState.walletAdjustPosts.length === 1 && aState.walletAdjustPosts[0].reason === 'تعويض عن مشكلة تقنية', 'Expected wallet adjust with reason & category')

  // 3c. Payouts non-cash label
  await aPage.goto(`${BASE_URL}/admin/payouts`, { waitUntil: 'networkidle' })
  await aPage.waitForTimeout(500)
  const payoutText = await aPage.textContent('body')
  assert(payoutText?.includes('غير نقدي — غير قابل للصرف'), 'Payouts page must show non-cash unpayable badge')
  await aPage.screenshot({ path: path.join(OUT_DIR, 'admin-payouts-1440.png') })
  console.log('✓ Admin Finance OS E2E PASSED')
  await aCtx.close()

  // =========================================================================
  // 4. 6-VIEWPORT OVERFLOW MATRIX (360/390/412/768/1024/1440, DARK & LIGHT)
  // =========================================================================
  console.log('\n--- 4. Running 6-Viewport Light/Dark Overflow Matrix ---')
  const WIDTHS = [360, 390, 412, 768, 1024, 1440]
  const ROUTES = [
    { path: '/student/dashboard', role: 'student' },
    { path: '/teacher/plans', role: 'teacher' },
    { path: '/teacher/subscription', role: 'teacher' },
    { path: '/admin/finance/subscriptions', role: 'admin' },
    { path: '/admin/finance/balance-movements', role: 'admin' },
    { path: '/admin/reports', role: 'admin' },
  ]
  const overflowFailures = []

  for (const theme of ['dark', 'light']) {
    for (const r of ROUTES) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ar-EG' })
      await seedAuth(ctx, r.role, theme)
      const p = await ctx.newPage()
      await setupRoutes(p, { studentGrade: 'second_secondary', stagePosts: [], planUpgradePosts: [], confirmedInvoices: [], walletAdjustPosts: [] })
      await p.goto(`${BASE_URL}${r.path}`, { waitUntil: 'networkidle' })
      await p.waitForTimeout(450)

      for (const w of WIDTHS) {
        await p.setViewportSize({ width: w, height: 844 })
        await p.waitForTimeout(150)
        const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
        if (m.sw > m.iw + 1) {
          overflowFailures.push({ route: r.path, theme, width: w, scrollWidth: m.sw, innerWidth: m.iw })
        }
        if (w === 390 && theme === 'dark' && (r.path === '/student/dashboard' || r.path === '/teacher/plans')) {
          await p.screenshot({ path: path.join(OUT_DIR, `${r.path.replace(/\//g, '_').slice(1)}-390-dark.png`) })
        }
      }
      await ctx.close()
    }
  }

  console.log(`Overflow checks completed (${ROUTES.length * WIDTHS.length * 2} checks). Failures: ${overflowFailures.length}`)
  if (overflowFailures.length > 0) {
    console.error('OVERFLOW FAILURES:', JSON.stringify(overflowFailures, null, 2))
    process.exitCode = 1
  } else {
    console.log('✓ ZERO HORIZONTAL OVERFLOW across all 72 viewport/theme/route combinations!')
  }
} finally {
  await browser.close()
}
