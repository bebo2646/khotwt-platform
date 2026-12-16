import React, { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  HardDrive,
  LayoutDashboard,
  Loader2,
  Receipt,
  RefreshCw,
  Sparkles,
  Users,
  Video,
  BookOpen,
  AlertCircle,
} from 'lucide-react'
import API from '../../services/api'
import SEO from '../../components/SEO'
import { useModalStore } from '../../store/modalStore'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { postApprovalPath } from '../../utils/teacherRouting'
import { formatGradeName } from '../../utils/formatters'
import TeacherFinanceTabs from '../../components/teacher/TeacherFinanceTabs'

interface SubscriptionPlanInfo {
  id: number
  name: string
  slug: string
  student_cap: number
  price_monthly: number
  price_monthly_formatted: string
  price_annual: number
  price_annual_formatted: string
  annual_discount_percent: number
  annual_savings_formatted: string
  extra_student_price: number
  extra_student_price_formatted: string
  video_gb: number
  storage_gb: number
}

interface CourseBreakdownItem {
  course_id: number
  title: string
  grade?: string | null
  active_students: number
  share_percent: number
}

interface BillingHistoryItem {
  id: string
  date: string | null
  amount: number
  amount_formatted: string
  period: string
  cycle: string
  kind: string
  status: string
  notes?: string | null
}

interface TeacherSubscriptionPayload {
  plan: SubscriptionPlanInfo
  cycle: 'monthly' | 'annual'
  status: string
  period_start: string
  period_end: string
  remaining_days: number
  is_expired: boolean
  requires_attention: boolean
  active_students: number
  paid_students?: number
  free_only_students?: number
  free_vs_paid_students?: {
    active_students: number
    paid_students: number
    free_only_students: number
    student_cap: number
  }
  overage_students: number
  base_amount: number
  base_amount_formatted: string
  overage_amount: number
  overage_amount_formatted: string
  total_amount: number
  total_amount_formatted: string
  paid_amount: number
  paid_amount_formatted: string
  due_amount: number
  due_amount_formatted: string
  next_due_date: string
  pending_invoice?: {
    id: number
    status: string
    cycle: string
    due_amount: number
    due_amount_formatted: string
    created_at?: string | null
  } | null
  usage: {
    video_gb_used: number
    video_gb_limit: number
    video_percent: number
    video_raw_percent: number
    video_status: 'ok' | 'warning' | 'over'
    storage_gb_used: number
    storage_gb_limit: number
    storage_percent: number
    storage_raw_percent: number
    storage_status: 'ok' | 'warning' | 'over'
  }
  breakdown: CourseBreakdownItem[]
  billing_history: BillingHistoryItem[]
  warnings: string[]
}

export default function Subscription() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialCycle = searchParams.get('cycle') === 'annual' ? 'annual' : 'monthly'

  const { showToast } = useModalStore()
  const { submitting: paying, run: runPay } = useSubmitGuard({ keyPrefix: 'teacher_sub_pay' })

  const [cycle, setCycle] = useState<'monthly' | 'annual'>(initialCycle)
  const [data, setData] = useState<TeacherSubscriptionPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchSubscription = useCallback(
    async (selectedCycle: 'monthly' | 'annual', silent = false) => {
      if (silent) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError(null)
      try {
        const res = await API.get('/teacher/subscription', {
          params: { cycle: selectedCycle },
        })
        setData(res.data)
      } catch (err: any) {
        console.error('Failed to load teacher subscription:', err)
        setError(err.response?.data?.message || 'تعذر تحميل بيانات الاشتراك حالياً. يرجى المحاولة مرة أخرى.')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    []
  )

  useEffect(() => {
    fetchSubscription(cycle)
  }, [cycle, fetchSubscription])

  const handleCycleChange = (nextCycle: 'monthly' | 'annual') => {
    if (nextCycle === cycle) return
    setCycle(nextCycle)
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('cycle', nextCycle)
    setSearchParams(nextParams, { replace: true })
  }

  const handlePaySubmit = async () => {
    await runPay(async (idempotencyKey) => {
      try {
        const res = await API.post(
          '/teacher/subscription/pay',
          { cycle, kind: 'subscription' },
          { headers: { 'Idempotency-Key': idempotencyKey } }
        )
        showToast(
          res.data?.message || 'تم إنشاء فاتورة السداد (قيد المراجعة بانتظار تأكيد الإدارة).',
          'success'
        )
        await fetchSubscription(cycle, true)
      } catch (err: any) {
        const msg = err.response?.data?.message || 'حدث خطأ أثناء إنشاء طلب السداد.'
        showToast(msg, 'error')
      }
    })
  }

  const renderStatusBadge = (status: string) => {
    const normalized = (status || '').toLowerCase()
    if (normalized === 'paid' || normalized === 'active') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{normalized === 'paid' ? 'مدفوع' : 'نشط'}</span>
        </span>
      )
    }
    if (normalized === 'pending' || normalized === 'expiring soon' || normalized === 'grace period') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-amber-500/15 text-amber-400 border border-amber-500/30">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{normalized === 'pending' ? 'قيد المراجعة' : 'ينتهي قريباً'}</span>
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-rose-500/15 text-rose-400 border border-rose-500/30">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>{normalized === 'expired' ? 'منتهي' : status}</span>
      </span>
    )
  }

  const getBarColor = (status: 'ok' | 'warning' | 'over') => {
    if (status === 'over') return 'bg-rose-500'
    if (status === 'warning') return 'bg-amber-400'
    return 'bg-gradient-to-l from-[var(--primary-color)] to-[var(--accent-color)]'
  }

  if (loading && !data) {
    return (
      <div className="w-full max-w-6xl mx-auto px-4 py-12 space-y-6" dir="rtl">
        <div className="h-12 w-64 rounded-2xl bg-[var(--card-bg)] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-64 rounded-3xl bg-[var(--card-bg)] animate-pulse" />
          <div className="h-64 rounded-3xl bg-[var(--card-bg)] animate-pulse" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="h-44 rounded-3xl bg-[var(--card-bg)] animate-pulse" />
          <div className="h-44 rounded-3xl bg-[var(--card-bg)] animate-pulse" />
        </div>
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="w-full max-w-2xl mx-auto px-4 py-16 text-center" dir="rtl">
        <div className="bg-[var(--card-bg)] border border-rose-500/30 rounded-3xl p-8 space-y-4">
          <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
          <h1 className="text-xl font-black text-[var(--text-color)]">تعذر تحميل بيانات الاشتراك</h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">{error}</p>
          <button
            type="button"
            onClick={() => fetchSubscription(cycle)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-xs font-black cursor-pointer transition"
          >
            <RefreshCw className="w-4 h-4" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="w-full max-w-2xl mx-auto px-4 py-16 text-center" dir="rtl">
        <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-8 space-y-4">
          <h1 className="text-xl font-black text-[var(--text-color)]">لا يوجد اشتراك نشط حالياً</h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            يرجى اختيار إحدى الباقات المتاحة للبدء في استخدام المنصة.
          </p>
          <Link
            to={postApprovalPath()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--primary-color)] text-white text-xs font-black"
          >
            <span>تصفح الباقات المتاحة</span>
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </div>
      </div>
    )
  }

  const studentPercent =
    data.plan.student_cap > 0
      ? Math.min(100, Math.round((data.active_students / data.plan.student_cap) * 100))
      : 0
  const studentUsageStatus: 'ok' | 'warning' | 'over' =
    data.overage_students > 0 ? 'over' : studentPercent >= 80 ? 'warning' : 'ok'

  return (
    <div className="w-full max-w-full overflow-x-hidden py-6 sm:py-10 text-right font-sans" dir="rtl">
      <SEO title="إدارة الاشتراك والفواتير | منصة خطوتك" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6 min-w-0">
        <TeacherFinanceTabs />

        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center flex-wrap gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-color)] break-words">
                اشتراكي والفواتير
              </h1>
              {renderStatusBadge(data.status)}
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              ملخص باقتك الحالية، الطلاب النشطين، الاستهلاك، والمستحقات المالية من مصدر واحد موثّق.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => fetchSubscription(cycle, true)}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--card-bg)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-color)] hover:border-[var(--primary-color)]/50 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>

            <Link
              to={postApprovalPath()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--card-bg)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-color)] hover:border-[var(--primary-color)]/50 transition"
            >
              <Sparkles className="w-4 h-4 text-[var(--accent-color)]" />
              <span>تغيير الباقة</span>
            </Link>

            <Link
              to="/teacher/dashboard"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white text-xs font-black shadow-[0_8px_20px_var(--glow-color)] hover:brightness-110 transition"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>الدخول إلى لوحة التحكم</span>
            </Link>
          </div>
        </div>

        {/* Warnings Banner */}
        {data.warnings && data.warnings.length > 0 && (
          <div className="space-y-2.5">
            {data.warnings.map((warn, idx) => (
              <div
                key={idx}
                className="flex items-start gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs sm:text-sm font-bold"
              >
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed break-words">{warn}</span>
              </div>
            ))}
          </div>
        )}

        {/* Free vs Paid Students Breakdown (Decision #2: free-course students count toward student cap for Bunny bandwidth) */}
        <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-black text-[var(--text-color)] flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--primary-color)]" />
              <span>تفصيل الطلاب المحتسبين ضمن حد الباقة (مدفوع مقابل مجاني)</span>
            </h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              يُحتسب طلاب الكورسات المجانية ضمن السعة الاستيعابية للباقة نظراً لاستهلاكهم بث الفيديو على الخادم.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 text-xs shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 font-black">
              طلاب مدفوعون: {data.free_vs_paid_students?.paid_students ?? data.paid_students ?? 0}
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-sky-500/10 border border-sky-500/25 text-sky-400 font-black">
              طلاب مجانيون فقط: {data.free_vs_paid_students?.free_only_students ?? data.free_only_students ?? 0}
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] text-[var(--text-color)] font-black">
              الإجمالي: {data.active_students}
              {data.plan.student_cap > 0 ? ` / ${data.plan.student_cap}` : ''}
            </div>
          </div>
        </div>

        {/* Row 1: Plan Card + Invoice Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Plan Card */}
          <div className="lg:col-span-7 bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-5 sm:p-6 shadow-xl flex flex-col justify-between gap-6 min-w-0">
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--border-color)] pb-4">
                <div className="space-y-1 min-w-0">
                  <span className="text-[11px] font-bold text-[var(--text-muted)]">الباقة الحالية</span>
                  <h2 className="text-2xl font-black text-[var(--text-color)] break-words">
                    باقة {data.plan.name}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    السعر الشهري الأساسي:{' '}
                    <span className="font-black text-[var(--text-color)] tabular-money">
                      {data.plan.price_monthly_formatted}
                    </span>
                  </p>
                </div>

                {/* Cycle Toggle (Monthly / Annual + saving %) */}
                <div className="inline-flex items-center p-1 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] self-start sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCycleChange('monthly')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                      cycle === 'monthly'
                        ? 'bg-[var(--primary-color)] text-white shadow'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-color)]'
                    }`}
                  >
                    شهري
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCycleChange('annual')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black transition flex items-center gap-1.5 cursor-pointer ${
                      cycle === 'annual'
                        ? 'bg-[var(--primary-color)] text-white shadow'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-color)]'
                    }`}
                  >
                    <span>سنوي</span>
                    {data.plan.annual_discount_percent > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                          cycle === 'annual'
                            ? 'bg-white/20 text-white'
                            : 'bg-emerald-500/15 text-emerald-400'
                        }`}
                      >
                        وفر <span dir="ltr" className="inline-block">{data.plan.annual_discount_percent}%</span>
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* Period Dates Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-1">
                  <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[var(--primary-color)]" />
                    <span>بداية الفترة</span>
                  </span>
                  <div className="text-sm font-black text-[var(--text-color)] tabular-money" dir="ltr">
                    {data.period_start}
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-1">
                  <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                    <span>نهاية الفترة</span>
                  </span>
                  <div className="text-sm font-black text-[var(--text-color)] tabular-money" dir="ltr">
                    {data.period_end}
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-1">
                  <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span>موعد السداد القادم</span>
                  </span>
                  <div className="text-sm font-black text-[var(--text-color)] tabular-money" dir="ltr">
                    {data.next_due_date}
                  </div>
                </div>
              </div>
            </div>

            {/* Amount Due & Pay CTA */}
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-l from-[var(--primary-color)]/10 to-[var(--card-inner-bg)] border border-[var(--primary-color)]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-bold text-[var(--text-secondary)]">المبلغ المستحق حالياً</span>
                <div className="text-2xl sm:text-3xl font-black text-[var(--accent-color)] tabular-money">
                  {data.due_amount_formatted}
                </div>
                {data.pending_invoice && (
                  <p className="text-[11px] font-bold text-amber-400">
                    لديك فاتورة قيد المراجعة (#{data.pending_invoice.id}) بقيمة{' '}
                    <span className="tabular-money">{data.pending_invoice.due_amount_formatted}</span> بانتظار تأكيد الإدارة.
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={paying || (data.due_amount <= 0 && !data.is_expired)}
                onClick={handlePaySubmit}
                className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white text-xs sm:text-sm font-black shadow-[0_10px_25px_var(--glow-color)] hover:brightness-110 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
              >
                {paying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري تسجيل الفاتورة...</span>
                  </>
                ) : data.pending_invoice ? (
                  <>
                    <Clock className="w-4 h-4" />
                    <span>فاتورة قيد المراجعة</span>
                  </>
                ) : data.due_amount > 0 || data.is_expired ? (
                  <>
                    <CreditCard className="w-4 h-4" />
                    <span>طلب سداد الفاتورة</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>الاشتراك مسدّد بالكامل</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Invoice Breakdown Card (100% server-calculated) */}
          <div className="lg:col-span-5 bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-5 sm:p-6 shadow-xl flex flex-col justify-between gap-4 min-w-0">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-color)] pb-3">
                <h3 className="text-base font-black text-[var(--text-color)] flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-[var(--primary-color)]" />
                  <span>تفاصيل الفاتورة الحالية</span>
                </h3>
                <span className="text-[11px] font-bold text-[var(--text-muted)]">
                  {data.cycle === 'annual' ? 'فوترة سنوية' : 'فوترة شهرية'}
                </span>
              </div>

              <div className="space-y-3 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">قيمة الباقة الأساسية</span>
                  <span className="font-black text-[var(--text-color)] tabular-money">
                    {data.base_amount_formatted}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">
                    رسوم الطلاب الإضافيين (<span dir="ltr" className="inline-block">{data.overage_students}</span> ×{' '}
                    <span className="tabular-money">{data.plan.extra_student_price_formatted}</span>)
                  </span>
                  <span
                    className={`font-black tabular-money ${
                      data.overage_amount > 0 ? 'text-amber-400' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {data.overage_amount_formatted}
                  </span>
                </div>

                {data.cycle === 'annual' && data.plan.annual_discount_percent > 0 && (
                  <div className="flex items-center justify-between gap-2 text-emerald-400 text-xs">
                    <span>التوفير السنوي ({data.plan.annual_discount_percent}%)</span>
                    <span className="font-black tabular-money">{data.plan.annual_savings_formatted}</span>
                  </div>
                )}

                <div className="border-t border-[var(--border-color)] pt-3 flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--text-color)]">الإجمالي المطلوب للفترة</span>
                  <span className="text-base font-black text-[var(--text-color)] tabular-money">
                    {data.total_amount_formatted}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">المدفوع فعلياً</span>
                  <span className="font-black text-emerald-400 tabular-money">{data.paid_amount_formatted}</span>
                </div>

                <div className="p-3.5 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] flex items-center justify-between gap-2">
                  <span className="font-black text-[var(--text-color)]">المتبقي للسداد</span>
                  <span
                    className={`text-lg font-black tabular-money ${
                      data.due_amount > 0 ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {data.due_amount_formatted}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              تُحسب جميع المبالغ على الخادم بدقة القروش. عند الضغط على «طلب سداد الفاتورة» تُسجّل فاتورة بحالة «قيد المراجعة» حتى تؤكدها الإدارة.
            </p>
          </div>
        </div>

        {/* Row 2: Active Students vs Cap + Video & Storage Usage Bars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Active Students vs Cap */}
          <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-5 shadow-lg space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[var(--primary-color)]/15 text-[var(--primary-color)] flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-[var(--text-color)]">الطلاب النشطون</h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    الطالب الإضافي: <span className="tabular-money">{data.plan.extra_student_price_formatted}</span>/شهر
                  </p>
                </div>
              </div>
              <span className="text-sm font-black text-[var(--text-color)] tabular-money" dir="ltr">
                {data.active_students} / {data.plan.student_cap}
              </span>
            </div>

            <div className="w-full h-2.5 rounded-full bg-[var(--card-inner-bg)] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${getBarColor(studentUsageStatus)}`}
                style={{ width: `${studentPercent}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">طلاب إضافيون فوق الحد:</span>
              <span className={`font-black ${data.overage_students > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                <span dir="ltr" className="inline-block">{data.overage_students}</span> ({data.overage_amount_formatted})
              </span>
            </div>
          </div>

          {/* Video Consumption GB */}
          <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-5 shadow-lg space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-purple-500/15 text-purple-400 flex items-center justify-center shrink-0">
                  <Video className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-[var(--text-color)]">استهلاك الفيديو</h3>
                  <p className="text-[11px] text-[var(--text-muted)]">الاستهلاك الشهري بالجيجابايت</p>
                </div>
              </div>
              <span className="text-sm font-black text-[var(--text-color)] tabular-money" dir="ltr">
                {data.usage.video_gb_used} / {data.usage.video_gb_limit} GB
              </span>
            </div>

            <div className="w-full h-2.5 rounded-full bg-[var(--card-inner-bg)] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${getBarColor(data.usage.video_status)}`}
                style={{ width: `${data.usage.video_percent}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">نسبة الاستخدام:</span>
              <span
                className={`font-black ${
                  data.usage.video_status === 'over'
                    ? 'text-rose-400'
                    : data.usage.video_status === 'warning'
                    ? 'text-amber-400'
                    : 'text-[var(--accent-color)]'
                }`}
                dir="ltr"
              >
                {data.usage.video_raw_percent}%
              </span>
            </div>
          </div>

          {/* Storage Usage GB */}
          <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-5 shadow-lg space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-[var(--text-color)]">مساحة التخزين</h3>
                  <p className="text-[11px] text-[var(--text-muted)]">حجم ملفات الفيديوهات المرفوعة</p>
                </div>
              </div>
              <span className="text-sm font-black text-[var(--text-color)] tabular-money" dir="ltr">
                {data.usage.storage_gb_used} / {data.usage.storage_gb_limit} GB
              </span>
            </div>

            <div className="w-full h-2.5 rounded-full bg-[var(--card-inner-bg)] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${getBarColor(data.usage.storage_status)}`}
                style={{ width: `${data.usage.storage_percent}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">نسبة الاستخدام:</span>
              <span
                className={`font-black ${
                  data.usage.storage_status === 'over'
                    ? 'text-rose-400'
                    : data.usage.storage_status === 'warning'
                    ? 'text-amber-400'
                    : 'text-emerald-400'
                }`}
                dir="ltr"
              >
                {data.usage.storage_raw_percent}%
              </span>
            </div>
          </div>
        </div>

        {/* Row 3: Per-Course Active Students Breakdown */}
        <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-5 sm:p-6 shadow-xl space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base sm:text-lg font-black text-[var(--text-color)] flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[var(--accent-color)]" />
              <span>توزيع الطلاب النشطين على الكورسات</span>
            </h3>
            <span className="text-xs font-bold text-[var(--text-muted)]">
              <span dir="ltr" className="inline-block">{data.breakdown.length}</span> كورس
            </span>
          </div>

          {data.breakdown.length === 0 ? (
            <div className="p-6 text-center rounded-2xl bg-[var(--card-inner-bg)] text-xs text-[var(--text-muted)]">
              لا توجد كورسات مسجلة بعد لعرض توزيع الطلاب.
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto rounded-2xl border border-[var(--border-color)]">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr>
                      <th>الكورس</th>
                      <th>الصف الدراسي</th>
                      <th className="text-center">الطلاب النشطون</th>
                      <th className="text-center">النسبة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.breakdown.map((row) => (
                      <tr key={row.course_id}>
                        <td className="font-bold text-[var(--text-color)]">{row.title}</td>
                        <td className="text-[var(--text-secondary)]">{formatGradeName(row.grade) || '—'}</td>
                        <td className="text-center font-black" dir="ltr">
                          {row.active_students}
                        </td>
                        <td className="text-center font-black text-[var(--accent-color)]" dir="ltr">
                          {row.share_percent}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-3">
                {data.breakdown.map((row) => (
                  <div
                    key={`m-course-${row.course_id}`}
                    className="p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-2"
                  >
                    <div className="font-black text-sm text-[var(--text-color)] break-words">{row.title}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{formatGradeName(row.grade) || '—'}</div>
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--border-color)] text-xs">
                      <span className="text-[var(--text-secondary)]">
                        الطلاب النشطون:{' '}
                        <strong className="text-[var(--text-color)]" dir="ltr">
                          {row.active_students}
                        </strong>
                      </span>
                      <span className="font-black text-[var(--accent-color)]" dir="ltr">
                        {row.share_percent}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Row 4: Billing History */}
        <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-5 sm:p-6 shadow-xl space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base sm:text-lg font-black text-[var(--text-color)] flex items-center gap-2">
              <Receipt className="w-5 h-5 text-[var(--primary-color)]" />
              <span>سجل الفواتير والمدفوعات</span>
            </h3>
            <span className="text-xs font-bold text-[var(--text-muted)]">
              <span dir="ltr" className="inline-block">{data.billing_history.length}</span> عملية
            </span>
          </div>

          {data.billing_history.length === 0 ? (
            <div className="p-6 text-center rounded-2xl bg-[var(--card-inner-bg)] text-xs text-[var(--text-muted)]">
              لا توجد فواتير أو مدفوعات مسجلة حتى الآن.
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto rounded-2xl border border-[var(--border-color)]">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr>
                      <th>التاريخ</th>
                      <th>المبلغ</th>
                      <th>الفترة / البيان</th>
                      <th className="text-center">الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.billing_history.map((item) => (
                      <tr key={item.id}>
                        <td className="font-bold tabular-money" dir="ltr">
                          {item.date || '—'}
                        </td>
                        <td className="font-black text-[var(--accent-color)]">
                          <span className="tabular-money">{item.amount_formatted}</span>
                        </td>
                        <td className="text-[var(--text-secondary)]">{item.period}</td>
                        <td className="text-center">{renderStatusBadge(item.status)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-3">
                {data.billing_history.map((item) => (
                  <div
                    key={`m-bill-${item.id}`}
                    className="p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-black text-[var(--accent-color)] tabular-money">
                        {item.amount_formatted}
                      </span>
                      {renderStatusBadge(item.status)}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] break-words">{item.period}</div>
                    <div className="text-[11px] text-[var(--text-muted)] tabular-money" dir="ltr">
                      {item.date || '—'}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
