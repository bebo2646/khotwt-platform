import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Check,
  Minus,
  Sparkles,
  Users,
  HardDrive,
  Video,
  UserPlus,
  RefreshCw,
  AlertCircle,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react'
import API from '../../services/api'
import SEO from '../../components/SEO'
import { useAuthStore } from '../../store/authStore'
import { useModalStore } from '../../store/modalStore'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'

export interface PublicPlan {
  id: number
  name: string
  slug: string
  description?: string | null
  badge_text?: string | null
  color_theme?: string | null
  sort_order: number
  active: boolean
  is_recommended: boolean
  student_cap: number
  price_monthly: number
  price_monthly_formatted: string
  price_annual: number
  price_annual_formatted: string
  annual_monthly_equivalent_formatted: string
  annual_savings_formatted: string
  annual_discount_percent: number
  extra_student_price: number
  extra_student_price_formatted: string
  video_gb: number
  storage_gb: number
  features: string[]
}

export default function Plans() {
  const navigate = useNavigate()
  const { isLoggedIn, user } = useAuthStore()
  const { showToast } = useModalStore()
  const { submitting, run: runSubscribe } = useSubmitGuard({ keyPrefix: 'plan_cta' })

  const [plans, setPlans] = useState<PublicPlan[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly')
  const [activePlanId, setActivePlanId] = useState<number | null>(null)

  const loadPlans = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await API.get('/subscription-plans')
      const list = Array.isArray(res.data?.plans) ? res.data.plans : Array.isArray(res.data) ? res.data : []
      const ordered = [...list].sort((a: PublicPlan, b: PublicPlan) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      setPlans(ordered)
    } catch (err: any) {
      console.error('Failed to load subscription plans:', err)
      setError(err.response?.data?.message || 'تعذر تحميل باقات المعلمين حالياً. يرجى المحاولة مرة أخرى.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPlans()
  }, [])

  // Aggregate unique features across all active plans for the comparison table
  const allFeatures = useMemo(() => {
    const seen = new Set<string>()
    const list: string[] = []
    plans.forEach((plan) => {
      ;(plan.features || []).forEach((feat) => {
        const clean = String(feat || '').trim()
        if (clean && !seen.has(clean)) {
          seen.add(clean)
          list.push(clean)
        }
      })
    })
    return list
  }, [plans])

  const maxAnnualDiscount = useMemo(() => {
    return plans.reduce((max, p) => Math.max(max, Number(p.annual_discount_percent || 0)), 0)
  }, [plans])

  const handleSelectPlan = async (plan: PublicPlan) => {
    if (!isLoggedIn) {
      navigate('/login', { state: { from: { pathname: `/teacher/subscription?plan=${plan.id}&cycle=${cycle}` } } })
      return
    }
    if (user?.role !== 'teacher') {
      showToast('هذه الباقات مخصصة لحسابات المعلمين فقط.', 'info')
      return
    }
    if (user.approval_status === 'pending') {
      showToast('حسابك قيد المراجعة، وسيتم تفعيله بعد موافقة الإدارة.', 'warning')
      navigate('/pending-approval?role=teacher', { replace: true })
      return
    }
    if (user.approval_status === 'rejected') {
      const reason = user.rejection_reason || 'لا يوجد سبب محدد'
      navigate(`/rejected-account?role=teacher&reason=${encodeURIComponent(reason)}`, { replace: true })
      return
    }
    if (user.approval_status !== 'approved') {
      showToast('حسابك غير مفعل حالياً.', 'warning')
      return
    }

    setActivePlanId(plan.id)
    await runSubscribe(async (idempotencyKey) => {
      try {
        await API.post(
          '/teacher/subscription/upgrade-request',
          {
            type: 'plan_upgrade',
            requested_plan_id: plan.id,
            billing_period: cycle,
          },
          { headers: { 'Idempotency-Key': idempotencyKey } }
        )
        showToast(`تم تسجيل طلب الاشتراك في باقة ${plan.name} بنجاح.`, 'success')
        navigate(`/teacher/subscription?cycle=${cycle}`)
      } catch (err: any) {
        const msg = err.response?.data?.message || 'تم توجيهك لصفحة الاشتراك لإتمام الطلب.'
        showToast(msg, 'info')
        navigate(`/teacher/subscription?plan=${plan.id}&cycle=${cycle}`)
      } finally {
        setActivePlanId(null)
      }
    })
  }

  return (
    <div className="w-full max-w-full overflow-x-hidden py-8 sm:py-12 text-right font-sans" dir="rtl">
      <SEO
        title="باقات وأسعار المعلمين | منصة خطوتك"
        description="قارن بين باقات المعلمين على منصة خطوتك التعليمية واختر الباقة الأنسب لعدد طلابك ومساحة الفيديو والتخزين."
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10 min-w-0">
        {/* Hero Header */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[var(--primary-color)]/10 border border-[var(--primary-color)]/25 text-[var(--primary-color)] text-xs font-extrabold">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>خطط مرنة وشفافة بدون رسوم مخفية</span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-black text-[var(--text-color)] leading-tight break-words">
            باقات المعلمين على منصة خطوتك
          </h1>
          <p className="text-xs sm:text-base text-[var(--text-secondary)] leading-relaxed">
            اختر الباقة المناسبة لحجم طلابك ومحتواك، مع إمكانية التوسع السلس في أي وقت ومقارنة كاملة لجميع المميزات والحدود.
          </p>

          {/* Monthly / Annual Billing Toggle */}
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <div className="inline-flex items-center p-1.5 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] shadow-md">
              <button
                type="button"
                onClick={() => setCycle('monthly')}
                className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                  cycle === 'monthly'
                    ? 'bg-[var(--primary-color)] text-white shadow-md'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-color)]'
                }`}
              >
                اشتراك شهري
              </button>
              <button
                type="button"
                onClick={() => setCycle('annual')}
                className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 cursor-pointer ${
                  cycle === 'annual'
                    ? 'bg-[var(--primary-color)] text-white shadow-md'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-color)]'
                }`}
              >
                <span>اشتراك سنوي</span>
                {maxAnnualDiscount > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      cycle === 'annual'
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    }`}
                  >
                    وفر حتى <span dir="ltr" className="inline-block">{maxAnnualDiscount}%</span>
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-[460px] rounded-3xl bg-[var(--card-bg)] border border-[var(--border-color)] animate-pulse"
              />
            ))}
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="max-w-lg mx-auto bg-[var(--card-bg)] border border-rose-500/30 rounded-3xl p-8 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
            <h2 className="text-lg font-black text-[var(--text-color)]">تعذر تحميل الباقات</h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">{error}</p>
            <button
              type="button"
              onClick={loadPlans}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--primary-color)] text-white text-xs font-black cursor-pointer hover:bg-[var(--primary-hover)] transition"
            >
              <RefreshCw className="w-4 h-4" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && plans.length === 0 && (
          <div className="max-w-lg mx-auto bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-8 text-center space-y-3">
            <ShieldCheck className="w-10 h-10 text-[var(--text-muted)] mx-auto" />
            <h2 className="text-lg font-black text-[var(--text-color)]">لا توجد باقات متاحة حالياً</h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              سيتم إضافة باقات الاشتراك قريباً من خلال إدارة المنصة.
            </p>
          </div>
        )}

        {/* Plan Cards Grid (works dynamically for 4, 5, 6+ plans) */}
        {!loading && !error && plans.length > 0 && (
          <>
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-6 items-stretch ${
                plans.length <= 3 ? 'lg:grid-cols-3' : plans.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
              }`}
            >
              {plans.map((plan) => {
                const isBusy = submitting && activePlanId === plan.id
                return (
                  <div
                    key={plan.id}
                    className={`relative rounded-3xl p-6 flex flex-col justify-between transition-all min-w-0 max-w-full ${
                      plan.is_recommended
                        ? 'bg-gradient-to-b from-[var(--primary-color)]/15 via-[var(--card-bg)] to-[var(--card-bg)] border-2 border-[var(--primary-color)] shadow-[0_16px_45px_var(--glow-color)]'
                        : 'bg-[var(--card-bg)] border border-[var(--border-color)] shadow-lg hover:border-[var(--primary-color)]/40'
                    }`}
                  >
                    {plan.is_recommended && (
                      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-gradient-to-r from-[var(--primary-color)] to-[var(--secondary-color)] text-white text-[11px] font-black shadow-lg whitespace-nowrap">
                        الأكثر ترشيحاً ★
                      </div>
                    )}

                    <div className="space-y-5 min-w-0">
                      {/* Plan Header */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <h2 className="text-xl font-black text-[var(--text-color)] truncate">{plan.name}</h2>
                          {plan.annual_discount_percent > 0 && cycle === 'annual' && (
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[11px] font-black shrink-0">
                              وفر <span dir="ltr" className="inline-block">{plan.annual_discount_percent}%</span>
                            </span>
                          )}
                        </div>
                        {plan.description && (
                          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{plan.description}</p>
                        )}
                      </div>

                      {/* Price Display (Server-computed only) */}
                      <div className="p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-1.5">
                        <div className="flex items-baseline flex-wrap gap-2">
                          <span className="text-2xl sm:text-3xl font-black text-[var(--accent-color)] tabular-money">
                            {cycle === 'annual' ? plan.price_annual_formatted : plan.price_monthly_formatted}
                          </span>
                          <span className="text-xs text-[var(--text-muted)] font-bold">
                            {cycle === 'annual' ? '/ سنوياً' : '/ شهرياً'}
                          </span>
                        </div>
                        {cycle === 'annual' ? (
                          <div className="text-[11px] text-emerald-400 font-bold flex flex-wrap items-center gap-1.5">
                            <span>يعادل</span>
                            <span className="tabular-money">{plan.annual_monthly_equivalent_formatted}</span>
                            <span>شهرياً — توفير</span>
                            <span className="tabular-money">{plan.annual_savings_formatted}</span>
                          </div>
                        ) : (
                          <div className="text-[11px] text-[var(--text-muted)] font-semibold">
                            أو{' '}
                            <span className="text-[var(--text-secondary)] font-bold tabular-money">
                              {plan.price_annual_formatted}
                            </span>{' '}
                            سنوياً (خصم <span dir="ltr" className="inline-block">{plan.annual_discount_percent}%</span>)
                          </div>
                        )}
                      </div>

                      {/* Core Limits */}
                      <div className="space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[var(--border-color)]">
                          <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                            <Users className="w-4 h-4 text-[var(--primary-color)] shrink-0" />
                            <span>الحد الأقصى للطلاب</span>
                          </span>
                          <span className="font-black text-[var(--text-color)] tabular-money" dir="ltr">
                            {plan.student_cap}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[var(--border-color)]">
                          <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                            <UserPlus className="w-4 h-4 text-[var(--accent-color)] shrink-0" />
                            <span>الطالب الإضافي / شهرياً</span>
                          </span>
                          <span className="font-black text-[var(--text-color)] tabular-money">
                            {plan.extra_student_price_formatted}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[var(--border-color)]">
                          <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                            <Video className="w-4 h-4 text-purple-400 shrink-0" />
                            <span>استهلاك الفيديو</span>
                          </span>
                          <span className="font-black text-[var(--text-color)] tabular-money" dir="ltr">
                            {plan.video_gb} GB
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[var(--border-color)]">
                          <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                            <HardDrive className="w-4 h-4 text-emerald-400 shrink-0" />
                            <span>مساحة التخزين</span>
                          </span>
                          <span className="font-black text-[var(--text-color)] tabular-money" dir="ltr">
                            {plan.storage_gb} GB
                          </span>
                        </div>
                      </div>

                      {/* Features List */}
                      {plan.features && plan.features.length > 0 && (
                        <ul className="space-y-2 pt-1">
                          {plan.features.map((feat, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-xs text-[var(--text-secondary)] leading-relaxed">
                              <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                              <span className="break-words">{feat}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* CTA Button */}
                    <div className="pt-6">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSelectPlan(plan)}
                        className={`w-full py-3.5 px-5 rounded-2xl text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${
                          plan.is_recommended
                            ? 'bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white shadow-[0_10px_25px_var(--glow-color)] hover:brightness-110'
                            : 'bg-[var(--card-inner-bg)] hover:bg-[var(--primary-color)] text-[var(--text-color)] hover:text-white border border-[var(--border-color)] hover:border-transparent'
                        }`}
                      >
                        <span>{isBusy ? 'جاري التحويل...' : 'اشترك الآن'}</span>
                        <ArrowLeft className="w-4 h-4 shrink-0" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Full Comparison Section */}
            <div className="space-y-5 pt-4">
              <div className="space-y-1 text-center sm:text-right">
                <h2 className="text-xl sm:text-2xl font-black text-[var(--text-color)]">
                  مقارنة تفصيلية بين الباقات
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                  قارن جميع الحدود والأسعار والمميزات لكل باقة قبل اتخاذ قرارك.
                </p>
              </div>

              {/* Desktop Table (md and above) */}
              <div className="hidden md:block bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl overflow-hidden shadow-xl">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-right">
                    <thead>
                      <tr>
                        <th className="text-xs font-black text-[var(--text-secondary)] w-1/4">الميزة / الحد</th>
                        {plans.map((plan) => (
                          <th key={plan.id} className="text-center">
                            <div className="flex flex-col items-center gap-1">
                              <span className="text-sm font-black text-[var(--text-color)]">{plan.name}</span>
                              {plan.is_recommended && (
                                <span className="px-2 py-0.5 rounded-full bg-[var(--primary-color)]/15 text-[var(--primary-color)] text-[10px] font-black">
                                  الأكثر ترشيحاً
                                </span>
                              )}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="text-xs">
                      <tr>
                        <td className="font-bold text-[var(--text-secondary)]">السعر الشهري</td>
                        {plans.map((p) => (
                          <td key={p.id} className="text-center font-black text-[var(--text-color)]">
                            <span className="tabular-money">{p.price_monthly_formatted}</span>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="font-bold text-[var(--text-secondary)]">السعر السنوي</td>
                        {plans.map((p) => (
                          <td key={p.id} className="text-center font-black text-[var(--accent-color)]">
                            <span className="tabular-money">{p.price_annual_formatted}</span>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="font-bold text-[var(--text-secondary)]">نسبة التوفير السنوي</td>
                        {plans.map((p) => (
                          <td key={p.id} className="text-center font-black text-emerald-400">
                            <span dir="ltr" className="inline-block">{p.annual_discount_percent}%</span>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="font-bold text-[var(--text-secondary)]">الحد الأقصى للطلاب النشطين</td>
                        {plans.map((p) => (
                          <td key={p.id} className="text-center font-black">
                            <span dir="ltr" className="inline-block">{p.student_cap}</span> طالب
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="font-bold text-[var(--text-secondary)]">سعر الطالب الإضافي / شهرياً</td>
                        {plans.map((p) => (
                          <td key={p.id} className="text-center font-bold">
                            <span className="tabular-money">{p.extra_student_price_formatted}</span>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="font-bold text-[var(--text-secondary)]">استهلاك الفيديو الشهري</td>
                        {plans.map((p) => (
                          <td key={p.id} className="text-center font-bold">
                            <span dir="ltr" className="inline-block">{p.video_gb} GB</span>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="font-bold text-[var(--text-secondary)]">مساحة التخزين السحابي</td>
                        {plans.map((p) => (
                          <td key={p.id} className="text-center font-bold">
                            <span dir="ltr" className="inline-block">{p.storage_gb} GB</span>
                          </td>
                        ))}
                      </tr>
                      {allFeatures.map((feat, idx) => (
                        <tr key={idx}>
                          <td className="font-medium text-[var(--text-secondary)]">{feat}</td>
                          {plans.map((p) => {
                            const hasFeat = (p.features || []).includes(feat)
                            return (
                              <td key={p.id} className="text-center">
                                {hasFeat ? (
                                  <Check className="w-4 h-4 text-emerald-400 mx-auto" />
                                ) : (
                                  <Minus className="w-4 h-4 text-[var(--text-dim)] mx-auto" />
                                )}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Stacked Comparison Cards (< md, zero horizontal scroll) */}
              <div className="md:hidden space-y-4">
                {plans.map((plan) => (
                  <div
                    key={`mobile-cmp-${plan.id}`}
                    className={`rounded-2xl p-4 bg-[var(--card-bg)] border space-y-3 min-w-0 max-w-full ${
                      plan.is_recommended ? 'border-[var(--primary-color)]' : 'border-[var(--border-color)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--border-color)] pb-2.5">
                      <h3 className="font-black text-base text-[var(--text-color)]">{plan.name}</h3>
                      {plan.is_recommended && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--primary-color)]/15 text-[var(--primary-color)] text-[10px] font-black">
                          الأكثر ترشيحاً
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="p-2.5 rounded-xl bg-[var(--card-inner-bg)]">
                        <span className="block text-[10px] text-[var(--text-muted)]">شهرياً</span>
                        <span className="font-black text-[var(--text-color)] tabular-money">{plan.price_monthly_formatted}</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[var(--card-inner-bg)]">
                        <span className="block text-[10px] text-[var(--text-muted)]">سنوياً (وفر {plan.annual_discount_percent}%)</span>
                        <span className="font-black text-[var(--accent-color)] tabular-money">{plan.price_annual_formatted}</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[var(--card-inner-bg)]">
                        <span className="block text-[10px] text-[var(--text-muted)]">الطلاب النشطون</span>
                        <span className="font-black text-[var(--text-color)]"><span dir="ltr" className="inline-block">{plan.student_cap}</span> طالب</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[var(--card-inner-bg)]">
                        <span className="block text-[10px] text-[var(--text-muted)]">الطالب الإضافي</span>
                        <span className="font-black text-[var(--text-color)] tabular-money">{plan.extra_student_price_formatted}</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[var(--card-inner-bg)]">
                        <span className="block text-[10px] text-[var(--text-muted)]">استهلاك الفيديو</span>
                        <span className="font-black text-[var(--text-color)]" dir="ltr">{plan.video_gb} GB</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[var(--card-inner-bg)]">
                        <span className="block text-[10px] text-[var(--text-muted)]">مساحة التخزين</span>
                        <span className="font-black text-[var(--text-color)]" dir="ltr">{plan.storage_gb} GB</span>
                      </div>
                    </div>

                    {allFeatures.length > 0 && (
                      <div className="space-y-1.5 pt-1 border-t border-[var(--border-color)]">
                        {allFeatures.map((feat, idx) => {
                          const hasFeat = (plan.features || []).includes(feat)
                          return (
                            <div key={idx} className="flex items-start gap-2 text-[11px]">
                              {hasFeat ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                              ) : (
                                <Minus className="w-3.5 h-3.5 text-[var(--text-dim)] shrink-0 mt-0.5" />
                              )}
                              <span className={hasFeat ? 'text-[var(--text-secondary)]' : 'text-[var(--text-dim)] line-through'}>
                                {feat}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
