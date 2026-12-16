import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE_URL = process.env.QA_BASE_URL || 'http://127.0.0.1:4176'
const MODE = process.argv.includes('--before') ? 'before' : 'after'
const OUT_DIR = path.resolve(`D:/manst ellem/qa-screenshots/admin-regression/${MODE}`)
fs.mkdirSync(OUT_DIR, { recursive: true })

// Exact CSS viewport dimensions for 67%, 75%, 80%, 90%, 100%, 110%, 125%, 150% browser zoom
// on 1920x1080, 1440x900, 1366x768, plus the two reported live Chrome cases (1585x960@100% & 1810x1000@80%).
const VIEWPORT_MATRIX = [
  { label: 'live-case-1585x960@100%', width: 1585, height: 960 },
  { label: 'live-case-1810x1000@80%', width: 1810, height: 1000 },
  { label: '1920x1080@67%', width: 2866, height: 1612 },
  { label: '1920x1080@75%', width: 2560, height: 1440 },
  { label: '1920x1080@80%', width: 2400, height: 1350 },
  { label: '1920x1080@90%', width: 2133, height: 1200 },
  { label: '1920x1080@100%', width: 1920, height: 1080 },
  { label: '1920x1080@110%', width: 1745, height: 982 },
  { label: '1920x1080@125%', width: 1536, height: 864 },
  { label: '1920x1080@150%', width: 1280, height: 720 },
  { label: '1440x900@67%', width: 2149, height: 1343 },
  { label: '1440x900@75%', width: 1920, height: 1200 },
  { label: '1440x900@80%', width: 1800, height: 1125 },
  { label: '1440x900@90%', width: 1600, height: 1000 },
  { label: '1440x900@100%', width: 1440, height: 900 },
  { label: '1440x900@110%', width: 1309, height: 818 },
  { label: '1440x900@125%', width: 1152, height: 720 },
  { label: '1440x900@150%', width: 960, height: 600 },
  { label: '1366x768@67%', width: 2039, height: 1146 },
  { label: '1366x768@75%', width: 1821, height: 1024 },
  { label: '1366x768@80%', width: 1708, height: 960 },
  { label: '1366x768@90%', width: 1518, height: 853 },
  { label: '1366x768@100%', width: 1366, height: 768 },
  { label: '1366x768@110%', width: 1242, height: 698 },
  { label: '1366x768@125%', width: 1093, height: 614 },
  { label: '1366x768@150%', width: 911, height: 512 },
]

// Arbitrary CSS width sweep: 1100px to 2200px in steps of 50px + exact breakpoint boundaries (1023, 1024)
const WIDTH_SWEEP = [
  1023,
  1024,
  ...Array.from({ length: Math.floor((2200 - 1100) / 50) + 1 }, (_, i) => 1100 + i * 50),
]

const SHOT_VIEWPORTS = new Set([
  'live-case-1585x960@100%',
  'live-case-1810x1000@80%',
  '1366x768@100%',
  '1366x768@125%',
  '1920x1080@150%',
  '1440x900@125%',
])

const MOCK_TEACHERS = [
  {
    id: 12,
    name: 'مستر جمعه العيادي',
    email: 'goma.alayady@khotwtak.com',
    phone: '01012345678',
    subject: 'math',
    experience: '10 سنوات',
    bio: 'مدرس رياضيات للثانوية العامة',
    approval_status: 'approved',
    courses_count: 4,
    grades: ['second_secondary', 'third_secondary'],
    avatar: '',
    students_count: 45,
    discounted_courses_count: 1,
    teaching_mode: 'both',
    category: 'school',
    teacher_subscription: {
      id: 1,
      plan: { id: 1, name: 'Starter', video_storage_gb: 20, student_codes: 50 },
      billing_period: 'monthly',
      start_date: '2026-12-01',
      end_date: '2026-12-31',
      status: 'Active',
      used_storage_bytes: 3221225472,
      total_storage_gb: 20,
      remaining_storage_gb: 17,
      total_codes: 50,
      used_codes: 18,
      remaining_codes: 32,
      remaining_days: 15,
      storage_percentage: 15,
      payment_status: 'Paid',
      final_price: 350,
    },
  },
  {
    id: 13,
    name: 'دكتور إبراهيم فرج',
    email: 'ibrahim.farag@khotwtak.com',
    phone: '01198765432',
    subject: 'الرياضيات مع المبادئ الرياضية علي الهيدان والفيزياء المتكاملة',
    experience: '12 سنة',
    bio: 'أستاذ الكيمياء والفيزياء',
    approval_status: 'approved',
    courses_count: 6,
    grades: ['third_secondary'],
    avatar: '',
    students_count: 82,
    discounted_courses_count: 0,
    teaching_mode: 'online',
    category: 'school',
    teacher_subscription: {
      id: 2,
      plan: { id: 2, name: 'Pro', video_storage_gb: 60, student_codes: 150 },
      billing_period: 'annual',
      start_date: '2026-01-01',
      end_date: '2026-12-20',
      status: 'Expiring Soon',
      used_storage_bytes: 21474836480,
      total_storage_gb: 60,
      remaining_storage_gb: 40,
      total_codes: 150,
      used_codes: 82,
      remaining_codes: 68,
      remaining_days: 4,
      storage_percentage: 33,
      payment_status: 'Pending',
      final_price: 6240,
    },
  },
  {
    id: 14,
    name: 'مستر محمد محمود عبد الرحمن',
    email: 'mohamed.mahmoud@khotwtak.com',
    phone: '01234567890',
    subject: 'arabic',
    experience: '8 سنوات',
    bio: 'مدرس اللغة العربية',
    approval_status: 'approved',
    courses_count: 3,
    grades: ['first_secondary', 'second_secondary'],
    avatar: '',
    students_count: 19,
    discounted_courses_count: 2,
    teaching_mode: 'center',
    category: 'school',
    teacher_subscription: {
      id: 3,
      plan: { id: 1, name: 'Starter', video_storage_gb: 20, student_codes: 50 },
      billing_period: 'monthly',
      start_date: '2026-11-01',
      end_date: '2026-12-01',
      status: 'Expired',
      used_storage_bytes: 1073741824,
      total_storage_gb: 20,
      remaining_storage_gb: 19,
      total_codes: 50,
      used_codes: 19,
      remaining_codes: 31,
      remaining_days: 0,
      storage_percentage: 5,
      payment_status: 'Unpaid',
      final_price: 350,
    },
  },
  {
    id: 15,
    name: 'أستاذة سارة حسن',
    email: 'sara.hassan@khotwtak.com',
    phone: '01511223344',
    subject: 'english',
    experience: '6 سنوات',
    bio: 'معلمة اللغة الإنجليزية',
    approval_status: 'approved',
    courses_count: 2,
    grades: ['third_preparatory'],
    avatar: '',
    students_count: 24,
    discounted_courses_count: 0,
    teaching_mode: 'online',
    category: 'school',
    teacher_subscription: {
      id: 4,
      plan: { id: 2, name: 'Pro', video_storage_gb: 60, student_codes: 150 },
      billing_period: 'quarterly',
      start_date: '2026-10-01',
      end_date: '2027-01-01',
      status: 'Active',
      used_storage_bytes: 5368709120,
      total_storage_gb: 60,
      remaining_storage_gb: 55,
      total_codes: 150,
      used_codes: 24,
      remaining_codes: 126,
      remaining_days: 16,
      storage_percentage: 8,
      payment_status: 'Paid',
      final_price: 1800,
    },
  },
]

const MOCK_STUDENTS = [
  { id: 101, name: 'أحمد محمد علي', email: 'ahmed.ali@student.com', phone: '01000011122', parent_phone: '01000011123', grades: ['third_secondary'], wallet_balance: 250, approval_status: 'approved', status: 'active', enrollments_count: 3, created_at: '2026-10-01 10:00:00' },
  { id: 102, name: 'فاطمة محمود السيد', email: 'fatma.m@student.com', phone: '01122334455', parent_phone: '01122334456', grades: ['second_secondary'], wallet_balance: 100, approval_status: 'approved', status: 'active', enrollments_count: 2, created_at: '2026-11-12 14:30:00' },
]

const MOCK_COURSES = [
  { id: 201, title: 'الكورس التأسيسي الشامل في الرياضيات البحتة', subject: 'math', grade: 'third_secondary', price: 300, is_published: true, teacher: { id: 12, name: 'مستر جمعه العيادي' }, enrollments_count: 42, lessons_count: 18, created_at: '2026-09-01' },
  { id: 202, title: 'مراجعة الكيمياء العضوية النهائية', subject: 'chemistry', grade: 'third_secondary', price: 250, is_published: true, teacher: { id: 13, name: 'دكتور إبراهيم فرج' }, enrollments_count: 31, lessons_count: 12, created_at: '2026-10-15' },
]

async function setupRoutes(page) {
  await page.route('**/*', async (route) => {
    const url = route.request().url()
    if (url.includes('unsplash.com')) {
      return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#334155"/></svg>' })
    }
    if (!url.includes('/api/')) return route.continue()

    if (url.includes('/api/config') || url.includes('/api/settings') || url.includes('/api/platform-settings')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ maintenance: false, site_name: 'خطوتك' }) })
    }
    if (url.includes('/api/taxonomy')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departments: [], stages: [], grades: [], subjects: [] }) })
    }
    if (url.includes('/api/notifications')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [], unread_count: 0 }) })
    }
    if (url.includes('/api/admin/teacher-requests/count')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ pending_count: 2 }) })
    }
    if (url.includes('/api/admin/financial/dashboard')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ summary: { saas_subscription_revenue: 1350 } }) })
    }
    if (url.includes('/api/admin/teachers')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_TEACHERS) })
    }
    if (url.includes('/api/admin/students')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_STUDENTS) })
    }
    if (url.includes('/api/admin/courses')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_COURSES) })
    }
    if (url.includes('/api/admin/payouts')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({
          balances: [{ id: 12, name: 'مستر جمعه العيادي', email: 'g@t.com', subject: 'math', lifetime_earnings: 500, non_cash_unpayable_earnings: 183.6, non_cash_status_label: 'غير نقدي — غير قابل للصرف', lifetime_payouts: 200, pending_payout: 300 }],
          logs: [],
        }),
      })
    }
    if (url.includes('/api/admin/finance/balance-movements')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({
          movements: [
            { id: 'wtx-49', timestamp_cairo: '2026-09-07 04:27:13', user_id: 13, user_name: 'belal taha', user_role: 'student', user_role_label: 'طالب', direction: '+', amount: 50, balance_before: 0, balance_after: 50, source_type: 'admin_credit', source_label: 'إضافة إدارية', cash_status: 'non_cash', cash_status_label: 'غير نقدي (إداري)', category: 'gift', category_label: 'هدية', admin_name: 'بلال الأدمن', description: 'إضافة رصيد إداري', reason: 'هدية افتتاحية', reference_label: null },
          ],
          pagination: { current_page: 1, per_page: 25, total: 1, last_page: 1 },
          summary: { total_count: 1, total_in: 50, total_out: 0, cash_volume: 300, non_cash_volume: 217, test_volume: 0, unclassified_volume: 0, wallets_checked: 13, wallets_mismatched: 0, large_adjustment_threshold: 500 },
          wallet_mismatches: [],
        }),
      })
    }
    if (url.includes('/api/admin/subscriptions/invoices')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({
          summary: { mrr: 1350, lifetime_revenue: 2319, cash_revenue: 1600, unclassified_revenue: 350, non_cash_or_test_revenue: 719, this_month_revenue: 350, prev_month_revenue: 0, growth_percentage: null, active_teachers: 6, expired_teachers: 1, pending_invoices_count: 1, pending_invoices_amount: 650, overdue_invoices_count: 0, overdue_invoices_amount: 0 },
          invoices: [{ id: 77, teacher_id: 12, teacher_name: 'مستر جمعه العيادي', plan_name: 'Pro', billing_type: 'monthly', period: '2026-12', period_start: '2026-12-01', period_end: '2026-12-31', kind: 'subscription', cycle: 'monthly', active_students: 9, overage_students: 0, base_amount: 650, overage_amount: 0, total_amount: 650, paid_amount: 0, due_amount: 650, status: 'Pending', raw_status: 'Pending', payment_method: 'manual_transfer', is_non_cash: false, is_test: false, receipt_reference: null, confirmed_by_name: null, paid_at: null, notes: 'طلب سداد', rejected_reason: null, created_at: '2026-12-15 10:00:00' }],
          payments: [{ id: 10, teacher_id: 12, teacher_name: 'مستر جمعه العيادي', plan_name: 'Starter', billing_type: 'monthly', amount: 350, payment_status: 'Paid', payment_method: 'admin_activation', is_non_cash: true, is_test: false, classification_status: 'non_cash', classification_label: 'تفعيل إداري (غير نقدي)', admin_name: 'بلال الأدمن', notes: 'تجديد الباقة', payment_date: '2026-12-03 17:48:22' }],
        }),
      })
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  })
}

async function seedAdmin(context, theme) {
  const adminUser = {
    id: 1,
    name: 'أدمن النظام',
    email: 'admin@khotwtak.com',
    role: 'admin',
    is_super_admin: true,
    is_super: true,
    approval_status: 'approved',
    must_change_password: false,
    permissions: [
      'dashboard.view', 'teachers.manage', 'teacher_activity.view', 'students.manage',
      'student_activity.view', 'students.pending', 'courses.manage', 'settings.manage',
      'exams.manage', 'reports.view', 'subscription_requests.manage', 'coupons.manage',
      'payouts.manage', 'notifications.send', 'subscription_plans.manage', 'bunny.view', 'admins.manage',
    ],
  }
  await context.addInitScript(({ user, theme }) => {
    localStorage.setItem('auth_token', 'qa-token')
    localStorage.setItem('elm_token', 'qa-token')
    localStorage.setItem('elm_user', JSON.stringify(user))
    localStorage.setItem('theme', theme)
    localStorage.setItem('elm_theme', theme)
    if (theme === 'light') {
      document.documentElement.classList.add('light-theme')
      document.documentElement.classList.remove('dark')
    } else {
      document.documentElement.classList.remove('light-theme')
      document.documentElement.classList.add('dark')
    }
  }, { user: adminUser, theme })
}

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
})

const failures = []
const reportRows = []

try {
  for (const theme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ar-EG' })
    await seedAdmin(ctx, theme)
    const page = await ctx.newPage()
    await setupRoutes(page)
    await page.goto(`${BASE_URL}/admin/teachers`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('table, [data-teachers-cards]', { timeout: 10000 })
    // Wait for PWA splash overlay (1500ms + 550ms fade) to fully unmount
    await page.waitForFunction(() => !document.body.textContent?.includes('أول خطوة نحو النجاح'), { timeout: 6000 }).catch(() => {})
    await page.waitForTimeout(250)

    for (const vp of VIEWPORT_MATRIX) {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await page.waitForTimeout(250)
      // Close any lingering dropdown between viewport resizes
      await page.keyboard.press('Escape').catch(() => {})
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.waitForTimeout(120)

      const vpIssues = []
      const isDesktop = vp.width >= 1024

      // 1. Page-level horizontal overflow check
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        bodyScrollWidth: document.body.scrollWidth,
      }))
      if (overflow.scrollWidth > overflow.innerWidth + 1) {
        vpIssues.push(`PAGE_OVERFLOW: scrollWidth=${overflow.scrollWidth} > innerWidth=${overflow.innerWidth}`)
      }

      // 2. Sidebar audit (desktop fixed sidebar >= 1024px)
      if (isDesktop) {
        const sidebarAudit = await page.evaluate(() => {
          const aside = document.querySelector('aside[data-admin-desktop-sidebar]') || document.querySelector('aside')
          if (!aside) return { error: 'NO_ASIDE' }
          const asideStyle = getComputedStyle(aside)
          const asideRect = aside.getBoundingClientRect()
          if (asideStyle.display === 'none' || asideRect.width < 72) {
            return { error: `ASIDE_HIDDEN_OR_ZERO(display=${asideStyle.display},w=${Math.round(asideRect.width)})` }
          }
          const navScroll = aside.querySelector('[data-admin-sidebar-nav]') || aside.querySelector('.overflow-y-auto')
          if (!navScroll) return { error: 'NO_NAV_SCROLL' }
          const navStyle = getComputedStyle(navScroll)
          const links = Array.from(navScroll.querySelectorAll('a'))
          const lastLink = links[links.length - 1]
          const logoutBtn = aside.querySelector('button[title="تسجيل الخروج"], button:has(svg.lucide-log-out)') || Array.from(aside.querySelectorAll('button')).find((b) => (b.textContent || '').includes('تسجيل الخروج'))
          const logoutRect = logoutBtn ? logoutBtn.getBoundingClientRect() : null

          // Check that no sidebar nav label is clipped by either viewport edge or aside edge
          const clippedLabels = []
          const labelEls = Array.from(aside.querySelectorAll('nav a span, nav a, button span')).filter((el) => {
            const t = (el.textContent || '').trim()
            return t.length > 0 && el.children.length === 0
          })
          for (const el of labelEls) {
            const r = el.getBoundingClientRect()
            if (r.width === 0 || r.height === 0) continue
            if (r.left < -1 || r.right > window.innerWidth + 1 || r.right > asideRect.right + 1 || r.left < asideRect.left - 1) {
              clippedLabels.push({ text: el.textContent?.trim(), l: Math.round(r.left), r: Math.round(r.right), winW: window.innerWidth, asideR: Math.round(asideRect.right) })
            }
          }

          const beforeScrollTop = navScroll.scrollTop
          const canScroll = navScroll.scrollHeight > navScroll.clientHeight + 2
          if (canScroll) {
            navScroll.scrollTop = navScroll.scrollHeight
          }
          const afterScrollTop = navScroll.scrollTop
          const lastLinkRectAfterScroll = lastLink ? lastLink.getBoundingClientRect() : null
          const navRect = navScroll.getBoundingClientRect()

          // Reset scroll
          navScroll.scrollTop = beforeScrollTop

          return {
            asideLeft: Math.round(asideRect.left),
            asideRight: Math.round(asideRect.right),
            asideWidth: Math.round(asideRect.width),
            asideHeight: Math.round(asideRect.height),
            asideClippedViewport: asideRect.left < -1 || asideRect.right > window.innerWidth + 1,
            clippedLabels,
            winWidth: window.innerWidth,
            winHeight: window.innerHeight,
            navScrollHeight: navScroll.scrollHeight,
            navClientHeight: navScroll.clientHeight,
            overflowY: navStyle.overflowY,
            scrollbarWidth: navStyle.scrollbarWidth,
            hasScrollbarNoneClass: navScroll.classList.contains('scrollbar-none'),
            canScroll,
            scrolledTo: Math.round(afterScrollTop),
            linkCount: links.length,
            lastLinkText: lastLink?.textContent?.trim() || '',
            lastLinkReachable: lastLinkRectAfterScroll
              ? (lastLinkRectAfterScroll.bottom <= navRect.bottom + 4 && lastLinkRectAfterScroll.top >= navRect.top - 4)
              : false,
            logoutVisible: logoutRect
              ? (logoutRect.bottom <= window.innerHeight + 2 && logoutRect.top >= 0)
              : false,
            logoutBottom: logoutRect ? Math.round(logoutRect.bottom) : null,
          }
        })

        if (sidebarAudit.error) {
          vpIssues.push(`SIDEBAR_${sidebarAudit.error}`)
        } else {
          if (sidebarAudit.asideClippedViewport) {
            vpIssues.push(`SIDEBAR_CLIPPED_VIEWPORT: aside=(${sidebarAudit.asideLeft}..${sidebarAudit.asideRight}) winW=${sidebarAudit.winWidth}`)
          }
          if (sidebarAudit.clippedLabels && sidebarAudit.clippedLabels.length > 0) {
            vpIssues.push(`SIDEBAR_LABELS_CLIPPED: ${JSON.stringify(sidebarAudit.clippedLabels.slice(0, 3))}`)
          }
          if (sidebarAudit.canScroll && sidebarAudit.scrolledTo <= 0) {
            vpIssues.push(`SIDEBAR_NOT_SCROLLABLE: scrollHeight=${sidebarAudit.navScrollHeight}, clientHeight=${sidebarAudit.navClientHeight}`)
          }
          if (sidebarAudit.hasScrollbarNoneClass || sidebarAudit.scrollbarWidth === 'none') {
            vpIssues.push(`SIDEBAR_SCROLLBAR_HIDDEN: scrollbarWidth=${sidebarAudit.scrollbarWidth}`)
          }
          if (!sidebarAudit.lastLinkReachable) {
            vpIssues.push(`SIDEBAR_LAST_LINK_UNREACHABLE: "${sidebarAudit.lastLinkText}"`)
          }
          if (!sidebarAudit.logoutVisible) {
            vpIssues.push(`SIDEBAR_LOGOUT_CLIPPED: logoutBottom=${sidebarAudit.logoutBottom} > winHeight=${sidebarAudit.winHeight}`)
          }
        }
      }

      // 3. Teachers table actions column + dropdown check (desktop >= 1024px)
      if (isDesktop) {
        await page.locator('table').first().scrollIntoViewIfNeeded().catch(() => {})
        await page.waitForTimeout(150)

        const actionsAudit = await page.evaluate(() => {
          const tableWrap = document.querySelector('table')?.closest('.overflow-x-auto')
          const table = document.querySelector('table')
          if (!table || !tableWrap) return { error: 'NO_TABLE' }
          const wrapRect = tableWrap.getBoundingClientRect()
          const rows = Array.from(table.querySelectorAll('tbody tr'))
          const firstRow = rows[0]
          const lastRow = rows[rows.length - 1]
          if (!firstRow) return { error: 'NO_ROWS' }

          const lastCell = firstRow.querySelector('td:last-child')
          const lastCellRect = lastCell.getBoundingClientRect()
          const moreBtn = lastCell.querySelector('[data-teacher-actions-trigger]') || Array.from(lastCell.querySelectorAll('button')).pop()
          const moreRect = moreBtn ? moreBtn.getBoundingClientRect() : null
          const moreSvg = moreBtn ? moreBtn.querySelector('svg') : null
          const moreSvgRect = moreSvg ? moreSvg.getBoundingClientRect() : null
          const editBtn = lastCell.querySelector('button[title="تعديل بيانات المعلم"]')
          const editVisible = editBtn ? getComputedStyle(editBtn).display !== 'none' : false
          const editSvg = editVisible && editBtn ? editBtn.querySelector('svg') : null
          const editSvgRect = editSvg ? editSvg.getBoundingClientRect() : null

          return {
            tableScrollWidth: table.scrollWidth,
            wrapClientWidth: tableWrap.clientWidth,
            wrapLeft: Math.round(wrapRect.left),
            wrapRight: Math.round(wrapRect.right),
            cellLeft: Math.round(lastCellRect.left),
            cellRight: Math.round(lastCellRect.right),
            cellClippedLeft: lastCellRect.left < wrapRect.left - 1 || lastCellRect.left < 0,
            moreFound: !!moreBtn,
            moreLeft: moreRect ? Math.round(moreRect.left) : null,
            moreRight: moreRect ? Math.round(moreRect.right) : null,
            moreW: moreRect ? Math.round(moreRect.width) : 0,
            moreH: moreRect ? Math.round(moreRect.height) : 0,
            moreClipped: moreRect ? (moreRect.left < wrapRect.left - 1 || moreRect.left < 0 || moreRect.right > window.innerWidth + 1) : true,
            moreSvgW: moreSvgRect ? Math.round(moreSvgRect.width) : 0,
            moreSvgH: moreSvgRect ? Math.round(moreSvgRect.height) : 0,
            editSvgW: editSvgRect ? Math.round(editSvgRect.width) : 0,
            editClipped: editVisible && editSvgRect ? (editSvgRect.width < 12 || editSvgRect.left < wrapRect.left - 1 || editSvgRect.left < 0) : false,
            rowCount: rows.length,
            hasLastRow: !!lastRow,
          }
        })

        if (actionsAudit.error) {
          vpIssues.push(`TABLE_${actionsAudit.error}`)
        } else {
          if (actionsAudit.cellClippedLeft || actionsAudit.moreClipped) {
            vpIssues.push(`ACTIONS_CLIPPED: cellLeft=${actionsAudit.cellLeft}, moreLeft=${actionsAudit.moreLeft}, wrapLeft=${actionsAudit.wrapLeft}, tableSW=${actionsAudit.tableScrollWidth}, wrapCW=${actionsAudit.wrapClientWidth}`)
          }
          if (actionsAudit.moreW < 40 || actionsAudit.moreH < 40) {
            vpIssues.push(`MORE_BTN_SMALL_TARGET: ${actionsAudit.moreW}x${actionsAudit.moreH} (need >=40x40 touch target)`)
          }
          if (actionsAudit.moreSvgW < 14 || actionsAudit.moreSvgH < 14) {
            vpIssues.push(`MORE_ICON_TINY: ${actionsAudit.moreSvgW}x${actionsAudit.moreSvgH}`)
          }
          if (actionsAudit.editClipped) {
            vpIssues.push(`EDIT_ICON_CLIPPED`)
          }
          if (MODE === 'after' && vp.width >= 1440 && actionsAudit.tableScrollWidth > actionsAudit.wrapClientWidth + 2) {
            vpIssues.push(`TABLE_UNNECESSARY_HSCROLL: tableSW=${actionsAudit.tableScrollWidth} > wrapCW=${actionsAudit.wrapClientWidth}`)
          }

          // Capture screenshot BEFORE opening dropdown on key viewports
          if (SHOT_VIEWPORTS.has(vp.label)) {
            await page.screenshot({ path: path.join(OUT_DIR, `teachers_${vp.label.replace(/[@%]/g, '_')}_${theme}.png`) })
          }

          // Try clicking the last row's ⋮ button (worst-case bottom collision + RTL left edge)
          const triggerLocator = page.locator('table tbody tr').last().locator('td:last-child button').last()
          const triggerBox = await triggerLocator.boundingBox()
          if (!triggerBox || triggerBox.x < 0 || triggerBox.width < 5) {
            vpIssues.push(`MORE_BTN_UNCLICKABLE_OFFSCREEN: box=${JSON.stringify(triggerBox)}`)
          } else {
            await triggerLocator.click({ force: MODE === 'before', timeout: 3000 }).catch((err) => {
              vpIssues.push(`MORE_BTN_CLICK_ERROR: ${err.message.split('\n')[0]}`)
            })
            await page.waitForTimeout(220)

            const ddAudit = await page.evaluate(() => {
              const menu = document.querySelector('[data-teacher-actions-menu]')
                || Array.from(document.querySelectorAll('div')).find((d) => {
                  const s = getComputedStyle(d)
                  return s.position === 'fixed' && (d.textContent || '').includes('عرض وإدارة الاشتراك')
                })
              if (!menu) return { error: 'NO_MENU_OPENED' }
              const r = menu.getBoundingClientRect()
              const inPortal = menu.parentElement === document.body
              const txt = menu.textContent || ''
              const hasAll = [
                'عرض وإدارة الاشتراك',
                'تعديل بيانات المعلم',
                'سجل الدفع والفواتير',
                'تفاصيل الاستهلاك',
                'إعادة تعيين كلمة المرور',
                'حذف حساب المعلم',
              ].every((item) => txt.includes(item))
              return {
                left: Math.round(r.left),
                right: Math.round(r.right),
                top: Math.round(r.top),
                bottom: Math.round(r.bottom),
                width: Math.round(r.width),
                height: Math.round(r.height),
                winW: window.innerWidth,
                winH: window.innerHeight,
                inPortal,
                hasAll,
                zIndex: getComputedStyle(menu).zIndex,
                role: menu.getAttribute('role'),
              }
            })

            if (ddAudit.error) {
              vpIssues.push(`DROPDOWN_${ddAudit.error}`)
            } else {
              if (ddAudit.left < 4 || ddAudit.right > ddAudit.winW - 4 || ddAudit.top < 4 || ddAudit.bottom > ddAudit.winH - 4) {
                vpIssues.push(`DROPDOWN_OUT_OF_VIEWPORT: rect=(${ddAudit.left},${ddAudit.top},${ddAudit.right},${ddAudit.bottom}) win=${ddAudit.winW}x${ddAudit.winH}`)
              }
              // Check horizontal anchoring to trigger button
              const btnLeft = Math.round(triggerBox.x)
              const btnRight = Math.round(triggerBox.x + triggerBox.width)
              const horizGap = Math.max(0, ddAudit.left - btnRight, btnLeft - ddAudit.right)
              if (horizGap > 24) {
                vpIssues.push(`DROPDOWN_DETACHED_FROM_BTN: horizGap=${horizGap}px (btn=${btnLeft}..${btnRight}, menu=${ddAudit.left}..${ddAudit.right})`)
              }
              if (!ddAudit.hasAll) {
                vpIssues.push('DROPDOWN_MISSING_ACTIONS')
              }
              if (MODE === 'after' && !ddAudit.inPortal) {
                vpIssues.push('DROPDOWN_NOT_IN_PORTAL')
              }
              if (SHOT_VIEWPORTS.has(vp.label)) {
                await page.screenshot({ path: path.join(OUT_DIR, `teachers_dropdown_${vp.label.replace(/[@%]/g, '_')}_${theme}.png`) })
              }

              // Test Escape close in after mode
              if (MODE === 'after') {
                await page.keyboard.press('Escape')
                await page.waitForTimeout(150)
                const stillOpen = await page.locator('[data-teacher-actions-menu]').count()
                if (stillOpen > 0) {
                  vpIssues.push('DROPDOWN_ESCAPE_DID_NOT_CLOSE')
                }
              }
            }
          }
        }
      } else {
        // Mobile / tablet (<1024px): verify visible hamburger button exists & opens drawer cleanly
        const mobileNavAudit = await page.evaluate(() => {
          const ham = document.querySelector('[data-admin-hamburger]') || document.querySelector('header button')
          if (!ham) return { ok: false, reason: 'NO_HAMBURGER' }
          const r = ham.getBoundingClientRect()
          const s = getComputedStyle(ham)
          return {
            ok: s.display !== 'none' && r.width >= 32 && r.height >= 32 && r.left >= 0 && r.right <= window.innerWidth + 1,
            w: Math.round(r.width),
            h: Math.round(r.height),
            l: Math.round(r.left),
            r: Math.round(r.right),
            display: s.display,
          }
        })
        if (!mobileNavAudit.ok) {
          vpIssues.push(`MOBILE_HAMBURGER_MISSING: ${JSON.stringify(mobileNavAudit)}`)
        }
        if (SHOT_VIEWPORTS.has(vp.label)) {
          await page.screenshot({ path: path.join(OUT_DIR, `teachers_${vp.label.replace(/[@%]/g, '_')}_${theme}.png`) })
        }
      }

      reportRows.push({ theme, viewport: vp.label, issues: vpIssues })
      if (vpIssues.length > 0) {
        failures.push({ theme, viewport: vp.label, issues: vpIssues })
      }
    }

    // Arbitrary CSS width sweep: 1100px..2200px in 50px steps (+ exact 1023/1024 breakpoint boundaries)
    for (const width of WIDTH_SWEEP) {
      await page.setViewportSize({ width, height: 960 })
      await page.waitForTimeout(90)
      const sweepAudit = await page.evaluate(() => {
        const sw = document.documentElement.scrollWidth
        const iw = window.innerWidth
        const aside = document.querySelector('aside[data-admin-desktop-sidebar]') || document.querySelector('aside')
        const asideStyle = aside ? getComputedStyle(aside) : null
        const asideRect = aside ? aside.getBoundingClientRect() : null
        const asideVisible = !!(aside && asideStyle && asideStyle.display !== 'none' && asideRect && asideRect.width >= 72)
        const asideFullyInside = !!(asideVisible && asideRect && asideRect.left >= -1 && asideRect.right <= iw + 1)

        const ham = document.querySelector('[data-admin-hamburger]') || document.querySelector('header button')
        const hamStyle = ham ? getComputedStyle(ham) : null
        const hamRect = ham ? ham.getBoundingClientRect() : null
        const hamVisible = !!(ham && hamStyle && hamStyle.display !== 'none' && hamRect && hamRect.width >= 32 && hamRect.height >= 32 && hamRect.left >= 0 && hamRect.right <= iw + 1)

        const clippedLabels = []
        if (asideVisible && aside && asideRect) {
          const labelEls = Array.from(aside.querySelectorAll('nav a span, nav a, button span')).filter((el) => {
            const t = (el.textContent || '').trim()
            return t.length > 0 && el.children.length === 0
          })
          for (const el of labelEls) {
            const r = el.getBoundingClientRect()
            if (r.width === 0 || r.height === 0) continue
            if (r.left < -1 || r.right > iw + 1 || r.right > asideRect.right + 1 || r.left < asideRect.left - 1) {
              clippedLabels.push(el.textContent?.trim())
            }
          }
        }

        const table = document.querySelector('table')
        const tableWrap = table?.closest('.overflow-x-auto')
        const firstRow = table?.querySelector('tbody tr')
        const lastCell = firstRow?.querySelector('td:last-child')
        const moreBtn = lastCell?.querySelector('[data-teacher-actions-trigger]') || (lastCell ? Array.from(lastCell.querySelectorAll('button')).pop() : null)
        const wrapRect = tableWrap?.getBoundingClientRect()
        const cellRect = lastCell?.getBoundingClientRect()
        const moreRect = moreBtn?.getBoundingClientRect()

        return {
          sw,
          iw,
          overflow: sw > iw + 1,
          asideVisible,
          asideFullyInside,
          asideRect: asideRect ? { l: Math.round(asideRect.left), r: Math.round(asideRect.right), w: Math.round(asideRect.width) } : null,
          hamVisible,
          clippedLabels,
          desktopTableVisible: !!(table && getComputedStyle(table).display !== 'none' && table.getBoundingClientRect().width > 0),
          actionsClipped: !!(wrapRect && cellRect && (cellRect.left < wrapRect.left - 1 || cellRect.left < 0 || cellRect.right > iw + 1)),
          moreW: moreRect ? Math.round(moreRect.width) : 0,
          moreH: moreRect ? Math.round(moreRect.height) : 0,
          moreClipped: !!(moreRect && wrapRect && (moreRect.left < wrapRect.left - 1 || moreRect.left < 0 || moreRect.right > iw + 1)),
        }
      })

      const sweepIssues = []
      if (sweepAudit.overflow) sweepIssues.push(`PAGE_OVERFLOW(${sweepAudit.sw}>${sweepAudit.iw})`)
      if (!sweepAudit.asideFullyInside && !sweepAudit.hamVisible) {
        sweepIssues.push(`NO_NAV_ACCESSIBLE(aside=${JSON.stringify(sweepAudit.asideRect)},ham=${sweepAudit.hamVisible})`)
      }
      if (sweepAudit.clippedLabels.length > 0) {
        sweepIssues.push(`LABELS_CLIPPED(${sweepAudit.clippedLabels.slice(0, 3).join(',')})`)
      }
      if (width >= 1024 && sweepAudit.desktopTableVisible) {
        if (sweepAudit.actionsClipped || sweepAudit.moreClipped) sweepIssues.push('ACTIONS_OR_MORE_CLIPPED')
        if (sweepAudit.moreW < 40 || sweepAudit.moreH < 40) sweepIssues.push(`MORE_BTN_LT_40x40(${sweepAudit.moreW}x${sweepAudit.moreH})`)
      }
      if (sweepIssues.length > 0) {
        failures.push({ theme, viewport: `sweep-${width}x960`, issues: sweepIssues })
      }
    }
    await ctx.close()
  }

  // Also test collapsed sidebar & other admin tables
  const OTHER_ADMIN_ROUTES = [
    '/admin/students',
    '/admin/courses',
    '/admin/payouts',
    '/admin/finance/balance-movements',
    '/admin/finance/subscriptions',
  ]
  for (const theme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'ar-EG' })
    await seedAdmin(ctx, theme)
    const page = await ctx.newPage()
    await setupRoutes(page)
    for (const routePath of OTHER_ADMIN_ROUTES) {
      await page.goto(`${BASE_URL}${routePath}`, { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(450)
      for (const vp of [{ label: '1366x768@125%', width: 1093, height: 614 }, { label: '1920x1080@150%', width: 1280, height: 720 }]) {
        await page.setViewportSize({ width: vp.width, height: vp.height })
        await page.waitForTimeout(200)
        const check = await page.evaluate(() => {
          const sw = document.documentElement.scrollWidth
          const iw = window.innerWidth
          const table = document.querySelector('table')
          const wrap = table?.closest('.overflow-x-auto')
          const lastTh = table?.querySelector('thead th:last-child')
          const lastTd = table?.querySelector('tbody tr td:last-child')
          const wrapRect = wrap?.getBoundingClientRect()
          const tdRect = lastTd?.getBoundingClientRect()
          return {
            overflow: sw > iw + 1,
            sw,
            iw,
            hasTable: !!table,
            tdClipped: !!(wrapRect && tdRect && (tdRect.left < wrapRect.left - 1 || tdRect.left < 0)),
            lastThText: lastTh?.textContent?.trim() || '',
          }
        })
        const rIssues = []
        if (check.overflow) rIssues.push(`PAGE_OVERFLOW(${check.sw}>${check.iw})`)
        if (check.hasTable && check.tdClipped && (check.lastThText.includes('إجراء') || check.lastThText.includes('خيار') || check.lastThText.includes('تحكم'))) {
          rIssues.push(`ACTIONS_COL_CLIPPED(${routePath})`)
        }
        if (rIssues.length > 0) {
          failures.push({ theme, viewport: `${routePath} @ ${vp.label}`, issues: rIssues })
        }
      }
    }
    await ctx.close()
  }

  // Test collapsed sidebar reachability + active item scrolled into view + delete confirm dialog in AFTER mode
  if (MODE === 'after') {
    const ctx = await browser.newContext({ viewport: { width: 1093, height: 614 }, locale: 'ar-EG' })
    await seedAdmin(ctx, 'dark')
    const page = await ctx.newPage()
    await setupRoutes(page)

    // A. Active item scrolled into view on a lower Finance OS route (/admin/payouts) at 1366x768@125%
    await page.goto(`${BASE_URL}/admin/payouts`, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(1400)
    const activeScrollCheck = await page.evaluate(() => {
      const nav = document.querySelector('aside [data-admin-sidebar-nav]')
      const activeEl = nav?.querySelector('[data-active="true"]')
      if (!nav || !activeEl) return { ok: false, reason: 'missing_active' }
      const nr = nav.getBoundingClientRect()
      const ar = activeEl.getBoundingClientRect()
      return {
        ok: ar.top >= nr.top - 4 && ar.bottom <= nr.bottom + 4,
        navTop: Math.round(nr.top),
        navBottom: Math.round(nr.bottom),
        activeTop: Math.round(ar.top),
        activeBottom: Math.round(ar.bottom),
        scrollTop: Math.round(nav.scrollTop),
        text: activeEl.textContent?.trim(),
      }
    })
    if (!activeScrollCheck.ok) {
      failures.push({ theme: 'dark', viewport: 'active-scroll@/admin/payouts@1093x614', issues: [`ACTIVE_ITEM_NOT_IN_VIEW: ${JSON.stringify(activeScrollCheck)}`] })
    }

    // B. Collapsed sidebar reachability + destructive delete dialog from dropdown
    await page.goto(`${BASE_URL}/admin/teachers`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('table', { timeout: 10000 })
    await page.waitForTimeout(350)

    await page.locator('[data-sidebar-collapse-btn]').click()
    await page.waitForTimeout(350)
    const collapsedCheck = await page.evaluate(() => {
      const aside = document.querySelector('aside')
      const nav = aside?.querySelector('[data-admin-sidebar-nav]')
      if (!aside || !nav) return { ok: false, reason: 'missing' }
      const w = Math.round(aside.getBoundingClientRect().width)
      nav.scrollTop = nav.scrollHeight
      const links = Array.from(nav.querySelectorAll('a'))
      const last = links[links.length - 1]
      const nr = nav.getBoundingClientRect()
      const lr = last?.getBoundingClientRect()
      return {
        ok: w <= 88 && nav.scrollTop > 0 && lr && lr.bottom <= nr.bottom + 4,
        w,
        scrollTop: Math.round(nav.scrollTop),
      }
    })
    if (!collapsedCheck.ok) {
      failures.push({ theme: 'dark', viewport: 'collapsed-sidebar@1093x614', issues: [`COLLAPSED_SIDEBAR_FAIL: ${JSON.stringify(collapsedCheck)}`] })
    }

    // Verify destructive action opens confirmation dialog
    await page.locator('table').first().scrollIntoViewIfNeeded()
    await page.waitForTimeout(150)
    await page.locator('table tbody tr').last().locator('[data-teacher-actions-trigger]').click()
    await page.waitForTimeout(250)
    await page.locator('[data-teacher-actions-menu] button', { hasText: 'حذف حساب المعلم' }).click()
    await page.waitForTimeout(250)
    const confirmVisible = await page.evaluate(() => (document.body.textContent || '').includes('تأكيد') || (document.body.textContent || '').includes('حذف حساب المعلم'))
    if (!confirmVisible) {
      failures.push({ theme: 'dark', viewport: 'delete-confirm-dialog', issues: ['DELETE_CONFIRM_DIALOG_NOT_OPENED'] })
    }

    // Close delete confirmation modal before testing sticky scroll & mobile drawer
    const cancelModalBtn = page.locator('button', { hasText: 'إلغاء' }).last()
    if (await cancelModalBtn.isVisible().catch(() => false)) {
      await cancelModalBtn.click()
      await page.waitForTimeout(200)
    }

    // C. Verify sticky desktop sidebar stays pinned to viewport top on page scroll
    await page.keyboard.press('Escape').catch(() => {})
    await page.setViewportSize({ width: 1585, height: 600 })
    await page.waitForTimeout(150)
    await page.evaluate(() => window.scrollTo(0, 400))
    await page.waitForTimeout(120)
    const stickyCheck = await page.evaluate(() => {
      const aside = document.querySelector('aside[data-admin-desktop-sidebar]')
      if (!aside) return { ok: false, reason: 'missing_aside' }
      const r = aside.getBoundingClientRect()
      return {
        ok: Math.abs(r.top) <= 2 && r.left >= 0 && r.right <= window.innerWidth + 1 && Math.abs(r.height - window.innerHeight) <= 2,
        top: Math.round(r.top),
        height: Math.round(r.height),
        winH: window.innerHeight,
      }
    })
    if (!stickyCheck.ok) {
      failures.push({ theme: 'dark', viewport: 'sticky-sidebar-scroll@1585x600', issues: [`STICKY_SIDEBAR_FAIL: ${JSON.stringify(stickyCheck)}`] })
    }

    // D. Verify mobile hamburger opens drawer at 1023px (just below lg breakpoint)
    await page.setViewportSize({ width: 1023, height: 800 })
    await page.waitForTimeout(150)
    const hamLoc = page.locator('[data-admin-hamburger]')
    if (await hamLoc.isVisible()) {
      await hamLoc.click()
      await page.waitForTimeout(250)
      const mobileDrawerCheck = await page.evaluate(() => {
        const drawer = document.querySelector('aside[data-admin-mobile-sidebar]')
        if (!drawer) return { ok: false, reason: 'no_drawer' }
        const r = drawer.getBoundingClientRect()
        return { ok: r.width >= 240 && r.right <= window.innerWidth + 1 && r.left >= 0, r: Math.round(r.right), l: Math.round(r.left), w: Math.round(r.width) }
      })
      if (!mobileDrawerCheck.ok) {
        failures.push({ theme: 'dark', viewport: 'mobile-drawer@1023x800', issues: [`MOBILE_DRAWER_FAIL: ${JSON.stringify(mobileDrawerCheck)}`] })
      }
    } else {
      failures.push({ theme: 'dark', viewport: 'mobile-drawer@1023x800', issues: ['HAMBURGER_NOT_VISIBLE_AT_1023'] })
    }
    await ctx.close()
  }

  console.log(`\n=== ADMIN UI REGRESSION CHECK (${MODE.toUpperCase()}) ===`)
  console.log(`Zoom matrix: ${VIEWPORT_MATRIX.length} x 2 themes = ${VIEWPORT_MATRIX.length * 2}`)
  console.log(`Width sweep (1023, 1024, 1100..2200 step 50): ${WIDTH_SWEEP.length} x 2 themes = ${WIDTH_SWEEP.length * 2}`)
  console.log(`Total failing cases: ${failures.length}`)
  for (const f of failures) {
    console.log(`  [${f.theme}] ${f.viewport}: ${f.issues.join(' | ')}`)
  }
  if (failures.length === 0) {
    console.log('✓ ALL ADMIN UI REGRESSION CHECKS PASSED!')
  } else if (MODE === 'after') {
    process.exitCode = 1
  }
} finally {
  await browser.close()
}
