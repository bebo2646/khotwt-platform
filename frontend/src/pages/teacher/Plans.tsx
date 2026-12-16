import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Check,
  Sparkles,
  Users,
  HardDrive,
  Video,
  UserPlus,
  RefreshCw,
  AlertCircle,
  ArrowLeft,
  ShieldCheck,
  Calculator,
  Percent,
  Layers,
  History,
  BookOpen,
} from 'lucide-react'
import API from '../../services/api'
import SEO from '../../components/SEO'
import { useAuthStore } from '../../store/authStore'
import { useModalStore } from '../../store/modalStore'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { formatCurrencyEGP } from '../../utils/formatters'
import TeacherFinanceTabs from '../../components/teacher/TeacherFinanceTabs'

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
  billing_type?: 'monthly' | 'revenue_sharing'
  billing_model_label?: string
  commission_percentage?: number | null
  max_courses?: number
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

interface CurrentSubSummary {
  plan: PublicPlan
  effective_commission_rate?: number
  cycle: 'monthly' | 'annual'
  status: string
  period_end: string
  active_students: number
  plan_change_history?: Array<{
    id: number
    from_plan_name?: string | null
    to_plan_name?: string | null
    from_billing_type?: string | null
    to_billing_type?: string | null
    to_commission_percentage?: number | null
    effective_at?: string | null
    approval_mode?: string | null
  }>
}

export default function Plans() {
  const navigate = useNavigate()
  const { isLoggedIn, user } = useAuthStore()
  const { showToast } = useModalStore()
  const { submitting, run: runSubscribe } = useSubmitGuard({ keyPrefix: 'plan_cta' })

  const [plans, setPlans] = useState<PublicPlan[]>([])
  const [currentSub, setCurrentSub] = useState<CurrentSubSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modelTab, setModelTab] = useState<'all' | 'monthly' | 'revenue_sharing'>('all')
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly')
  const [activePlanId, setActivePlanId] = useState<number | null>(null)

  // Interactive Estimate Calculator state
  const [calcStudents, setCalcStudents] = useState<string>('50')
  const [calcCoursePrice, setCalcCoursePrice] = useState<string>('200')

  const loadData = async () => {
    setLoading(true)
    setError(null)
    try {
      const plansRes = await API.get('/subscription-plans')
      const list = Array.isArray(plansRes.data?.plans)
        ? plansRes.data.plans
        : Array.isArray(plansRes.data)
          ? plansRes.data
          : []
      const ordered = [...list].sort((a: PublicPlan, b: PublicPlan) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      setPlans(ordered)

      if (isLoggedIn && user?.role === 'teacher') {
        try {
          const subRes = await API.get('/teacher/subscription')
          if (subRes.data?.plan) {
            setCurrentSub(subRes.data)
          }
        } catch {
          // Ignore if teacher has no subscription yet
        }
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'تعذر تحميل باقات المعلمين حالياً. يرجى المحاولة مرة أخرى.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [isLoggedIn, user?.role])

  const modelAPlans = useMemo(
    () => plans.filter((p) => (p.billing_type || 'monthly') !== 'revenue_sharing'),
    [plans]
  )
  const modelBPlans = useMemo(
    () => plans.filter((p) => p.billing_type === 'revenue_sharing'),
    [plans]
  )

  const maxAnnualDiscount = useMemo(
    () => modelAPlans.reduce((max, p) => Math.max(max, Number(p.annual_discount_percent || 0)), 0),
    [modelAPlans]
  )

  // Estimate calculator using real API plans (marked clearly as an estimate)
  const calcResult = useMemo(() => {
    const students = Math.max(0, Number(calcStudents || 0))
    const price = Math.max(0, Number(calcCoursePrice || 0))
    const grossSales = students * price

    // Pick best-fitting Model A plan from real API plans
    let bestModelA: { plan: PublicPlan; cost: number; overage: number } | null = null
    for (const p of modelAPlans) {
      const base = cycle === 'annual' ? p.price_annual / 12 : p.price_monthly
      const extraStudents = p.student_cap > 0 ? Math.max(0, students - p.student_cap) : 0
      const overage = extraStudents * Number(p.extra_student_price || 0)
      const comm = grossSales * (Number(p.commission_percentage || 0) / 100)
      const cost = base + overage + comm
      if (!bestModelA || cost < bestModelA.cost) {
        bestModelA = { plan: p, cost, overage }
      }
    }

    // Pick lowest-commission Model B plan from real API plans (or null if none configured yet)
    const primaryModelB = modelBPlans.length > 0
      ? [...modelBPlans].sort((a, b) => Number(a.commission_percentage || 0) - Number(b.commission_percentage || 0))[0]
      : null

    const modelBCommPct = primaryModelB ? Number(primaryModelB.commission_percentage || 0) : null
    const modelBBase = primaryModelB ? Number(primaryModelB.price_monthly || 0) : 0
    const modelBCost = modelBCommPct !== null ? modelBBase + grossSales * (modelBCommPct / 100) : null

    // Break-even student count where Model A fixed cost == Model B variable cost
    let breakEvenStudents: number | null = null
    if (bestModelA && modelBCommPct !== null && modelBCommPct > 0 && price > 0) {
      const unitComm = price * (modelBCommPct / 100)
      const fixedDiff = (cycle === 'annual' ? bestModelA.plan.price_annual / 12 : bestModelA.plan.price_monthly) - modelBBase
      if (fixedDiff > 0 && unitComm > 0) {
        breakEvenStudents = Math.ceil(fixedDiff / unitComm)
      }
    }

    return {
      students,
      price,
      grossSales,
      bestModelA,
      primaryModelB,
      modelBCommPct,
      modelBCost,
      breakEvenStudents,
    }
  }, [calcStudents, calcCoursePrice, modelAPlans, modelBPlans, cycle])

  const handleSelectPlan = async (plan: PublicPlan) => {
    if (!isLoggedIn) {
      navigate('/login', { state: { from: { pathname: `/teacher/subscription?plan=${plan.id}&cycle=${cycle}` } } })
      return
    }
    if (user?.role !== 'teacher') {
      showToast('هذه الباقات مخصصة لحسابات المعلمين فقط.', 'info')
      return
    }
    if (user.approval_status !== 'approved') {
      showToast('حسابك غير مفعل حالياً.', 'warning')
      return
    }

    setActivePlanId(plan.id)
    await runSubscribe(async (idempotencyKey) => {
      try {
        const res = await API.post(
          '/teacher/subscription/upgrade-request',
          {
            type: 'plan_upgrade',
            requested_plan_id: plan.id,
            billing_period: plan.billing_type === 'revenue_sharing' ? 'monthly' : cycle,
          },
          { headers: { 'Idempotency-Key': idempotencyKey } }
        )
        showToast(res.data?.message || `تم تسجيل طلب التغيير إلى باقة ${plan.name} بنجاح.`, 'success')
        navigate(`/teacher/subscription?cycle=${cycle}`)
      } catch (err: any) {
        const msg = err.response?.data?.message || 'تعذر إرسال طلب تغيير الباقة.'
        showToast(msg, 'error')
      } finally {
        setActivePlanId(null)
      }
    })
  }

  const renderPlanCard = (plan: PublicPlan) => {
    const isRevShare = plan.billing_type === 'revenue_sharing'
    const isCurrent = currentSub?.plan?.id === plan.id
    const displayPrice = !isRevShare && cycle === 'annual'
      ? plan.price_annual_formatted
      : plan.price_monthly_formatted

    return (
      <div
        key={plan.id}
        className={`relative rounded-3xl p-6 flex flex-col justify-between gap-6 border transition-all bg-[var(--card-bg)] min-w-0 ${
          plan.is_recommended
            ? 'border-[var(--primary-color)] shadow-xl shadow-[var(--primary-color)]/10'
            : 'border-[var(--border-color)]'
        }`}
      >
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-black border mb-2 ${
                isRevShare
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                  : 'bg-indigo-500/10 text-indigo-400 border-indigo-500/25'
              }`}>
                {isRevShare ? 'نموذج ب — نظام النسبة' : 'نموذج أ — باقة شهرية ثابتة'}
              </span>
              <h3 className="text-xl font-black text-[var(--text-color)]">{plan.name}</h3>
            </div>
            {isCurrent && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-black shrink-0">
                باقتك الحالية
              </span>
            )}
          </div>

          {plan.description && (
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{plan.description}</p>
          )}

          {/* Price / Commission Hero */}
          <div className="p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-1">
            {isRevShare ? (
              <>
                <div className="text-3xl font-black text-emerald-400 tabular-money">
                  {Number(plan.commission_percentage || 0)}%
                  <span className="text-xs font-bold text-[var(--text-secondary)] mr-1.5">عمولة المنصة لكل عملية بيع</span>
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  {plan.price_monthly > 0
                    ? `رسوم شهرية رمزية: ${plan.price_monthly_formatted}`
                    : 'بدون اشتراك شهري ثابت (0 ج.م)'}
                </div>
              </>
            ) : (
              <>
                <div className="text-3xl font-black text-[var(--text-color)] tabular-money">
                  {displayPrice}
                  <span className="text-xs font-bold text-[var(--text-secondary)] mr-1.5">
                    / {cycle === 'annual' ? 'سنوياً' : 'شهرياً'}
                  </span>
                </div>
                {cycle === 'annual' && plan.annual_discount_percent > 0 && (
                  <div className="text-[11px] font-bold text-emerald-400">
                    وفر {plan.annual_discount_percent}% ({plan.annual_savings_formatted}) — يعادل {plan.annual_monthly_equivalent_formatted}/شهر
                  </div>
                )}
                <div className="text-[11px] text-emerald-400 font-bold">
                  عمولة المنصة على مبيعات الكورسات: {Number(plan.commission_percentage || 0)}%
                </div>
              </>
            )}
          </div>

          {/* Quotas */}
          <ul className="space-y-2.5 text-xs text-[var(--text-color)]">
            <li className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--primary-color)] shrink-0" />
              <span>
                {plan.student_cap > 0
                  ? `حتى ${plan.student_cap} طالب / كود شهرياً`
                  : 'عدد طلاب غير محدود'}
              </span>
            </li>
            {!isRevShare && plan.extra_student_price > 0 && (
              <li className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-amber-400 shrink-0" />
                <span>الطالب الإضافي: {plan.extra_student_price_formatted} / شهرياً</span>
              </li>
            )}
            <li className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-sky-400 shrink-0" />
              <span>
                {(plan.max_courses ?? 0) > 0 ? `حتى ${plan.max_courses} كورس` : 'عدد كورسات غير محدود'}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <Video className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>مساحة بث الفيديو: {plan.video_gb} جيجابايت</span>
            </li>
            <li className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-purple-400 shrink-0" />
              <span>مساحة التخزين: {plan.storage_gb} جيجابايت</span>
            </li>
            {(plan.features || []).map((feat, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          disabled={submitting || isCurrent}
          onClick={() => handleSelectPlan(plan)}
          className={`w-full py-3 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50 ${
            isCurrent
              ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
              : isRevShare
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-[var(--primary-color)] hover:brightness-110 text-white'
          }`}
        >
          <span>
            {isCurrent
              ? 'هذه باقتك الحالية'
              : activePlanId === plan.id
                ? 'جاري معالجة الطلب...'
                : isRevShare
                  ? 'اختيار نظام النسبة'
                  : 'اختيار هذه الباقة'}
          </span>
          {!isCurrent && <ArrowLeft className="w-4 h-4" />}
        </button>
      </div>
    )
  }

  return (
    <div className="w-full max-w-full overflow-x-clip py-8 sm:py-10 text-right font-sans" dir="rtl">
      <SEO
        title="باقات المعلمين ونظام المحاسبة | منصة خطوتك"
        description="اختر نظام المحاسبة الأنسب لك على منصة خطوتك: اشتراك شهري ثابت بأكواد طلاب محددة أو نظام النسبة ومشاركة الأرباح."
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8 min-w-0">
        {isLoggedIn && user?.role === 'teacher' && <TeacherFinanceTabs />}

        {/* Hero Header */}
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[var(--primary-color)]/10 border border-[var(--primary-color)]/25 text-[var(--primary-color)] text-xs font-extrabold">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>نموذجان مرنان للمحاسبة — اختر الأنسب لحجم طلابك</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black text-[var(--text-color)]">
            اختر نظام المحاسبة المناسب لك
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            (أ) باقة شهرية ثابتة بعدد طلاب محدد وعمولة 0% على المبيعات، أو (ب) نظام النسبة بدون اشتراك شهري ثابت.
          </p>
        </div>

        {/* Current Plan Banner (for logged-in teachers) */}
        {currentSub && (
          <div className="bg-[var(--card-bg)] border border-[var(--primary-color)]/30 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[var(--primary-color)]" />
                <span className="text-sm font-black">باقتك الحالية: {currentSub.plan.name}</span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/25">
                  {currentSub.plan.billing_type === 'revenue_sharing' ? 'نظام النسبة' : 'اشتراك شهري ثابت'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                تاريخ التجديد: <strong>{currentSub.period_end}</strong> •
                الطلاب المستخدمون: <strong>{currentSub.active_students}</strong>
                {currentSub.plan.student_cap > 0 ? ` / ${currentSub.plan.student_cap}` : ' (غير محدود)'} •
                نسبة العمولة الحالية: <strong>{currentSub.effective_commission_rate ?? currentSub.plan.commission_percentage ?? 0}%</strong>
              </p>
            </div>
            <p className="text-[11px] text-amber-400 font-semibold max-w-sm">
              قاعدة تغيير الباقة: تطبق العمولة والحدود الجديدة على المبيعات المستقبلية فقط بدون أثر رجعي، وتبدأ الباقة الثابتة من تاريخ التفعيل دون تقسيم نسبي.
            </p>
          </div>
        )}

        {/* Model Selector & Billing Cycle Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="inline-flex p-1 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] flex-wrap justify-center gap-1">
            {[
              { id: 'all', label: 'عرض النموذجين معاً', icon: Layers },
              { id: 'monthly', label: 'نموذج أ: اشتراك شهري ثابت', icon: ShieldCheck },
              { id: 'revenue_sharing', label: 'نموذج ب: نظام النسبة', icon: Percent },
            ].map((tab) => {
              const Icon = tab.icon
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setModelTab(tab.id as any)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                    modelTab === tab.id
                      ? 'bg-[var(--primary-color)] text-white shadow'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-color)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>

          {modelTab !== 'revenue_sharing' && (
            <div className="inline-flex items-center p-1 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)]">
              <button
                type="button"
                onClick={() => setCycle('monthly')}
                className={`px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
                  cycle === 'monthly' ? 'bg-[var(--primary-color)] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                دفع شهري
              </button>
              <button
                type="button"
                onClick={() => setCycle('annual')}
                className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                  cycle === 'annual' ? 'bg-[var(--primary-color)] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                <span>دفع سنوي</span>
                {maxAnnualDiscount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px]">
                    وفر حتى {maxAnnualDiscount}%
                  </span>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Loading / Error */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-96 rounded-3xl bg-[var(--card-bg)] border border-[var(--border-color)] animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 rounded-3xl bg-rose-500/10 border border-rose-500/30 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
            <p className="text-sm font-bold text-rose-300">{error}</p>
            <button onClick={loadData} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer">
              <RefreshCw className="w-4 h-4" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        ) : (
          <div className="space-y-10">
            {/* Model A Section */}
            {(modelTab === 'all' || modelTab === 'monthly') && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-black text-[var(--text-color)]">نموذج أ — الاشتراك الشهري الثابت</h2>
                    <p className="text-xs text-[var(--text-secondary)]">رسوم شهرية أو سنوية ثابتة مع حصة طلاب محددة، وتحتفظ بـ 100% من مبيعات كورساتك (عمولة 0%).</p>
                  </div>
                </div>
                {modelAPlans.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] text-xs text-[var(--text-secondary)]">
                    لا توجد باقات شهرية ثابتة مفعّلة حالياً.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                    {modelAPlans.map(renderPlanCard)}
                  </div>
                )}
              </section>
            )}

            {/* Model B Section */}
            {(modelTab === 'all' || modelTab === 'revenue_sharing') && (
              <section className="space-y-4">
                <div>
                  <h2 className="text-xl font-black text-emerald-400">نموذج ب — نظام النسبة (مشاركة الأرباح)</h2>
                  <p className="text-xs text-[var(--text-secondary)]">ادفع فقط نسبة مئوية من كل عملية بيع فعلية، مثالي عند البداية أو مع عدد طلاب متغير.</p>
                </div>
                {modelBPlans.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 text-xs text-[var(--text-secondary)]">
                    لم يتم نشر باقات بنظام النسبة بعد من قِبل الإدارة. يمكنك متابعة الباقات الشهرية الثابتة أعلاه أو التواصل مع الإدارة لتفعيل نظام النسبة لحسابك.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {modelBPlans.map(renderPlanCard)}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* Interactive Estimate Calculator ("كام هتدفع في كل نظام؟") */}
        <section className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-black flex items-center gap-2">
                <Calculator className="w-5 h-5 text-[var(--primary-color)]" />
                <span>حاسبة المقارنة: كام هتدفع في كل نظام؟</span>
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                أدخل عدد الطلاب المتوقع شهرياً ومتوسط سعر الكورس لمعرفة التكلفة التقديرية وصافي أرباحك في كل نموذج.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/25 text-[11px] font-bold">
              تقدير استرشادي فقط
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="calc-students" className="text-xs font-bold block">عدد الطلاب المتوقع شهرياً</label>
              <input
                id="calc-students"
                type="number"
                min={0}
                value={calcStudents}
                onChange={(e) => setCalcStudents(e.target.value)}
                dir="ltr"
                className="w-full px-4 py-2.5 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] text-sm font-bold text-left"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="calc-price" className="text-xs font-bold block">متوسط سعر الكورس (ج.م)</label>
              <input
                id="calc-price"
                type="number"
                min={0}
                value={calcCoursePrice}
                onChange={(e) => setCalcCoursePrice(e.target.value)}
                dir="ltr"
                className="w-full px-4 py-2.5 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] text-sm font-bold text-left"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-1.5">
              <span className="text-[var(--text-secondary)] font-bold block">إجمالي المبيعات الشهرية المتوقعة</span>
              <div className="text-xl font-black tabular-money">{formatCurrencyEGP(calcResult.grossSales)}</div>
              <span className="text-[11px] text-[var(--text-secondary)]">{calcResult.students} طالب × {formatCurrencyEGP(calcResult.price)}</span>
            </div>

            <div className="p-4 rounded-2xl bg-indigo-500/5 border border-indigo-500/25 space-y-1.5">
              <span className="text-indigo-400 font-bold block">
                التكلفة التقديرية — نموذج أ ({calcResult.bestModelA?.plan.name || 'غير متاح'})
              </span>
              <div className="text-xl font-black text-indigo-400 tabular-money">
                {calcResult.bestModelA ? formatCurrencyEGP(calcResult.bestModelA.cost) : '—'}
              </div>
              {calcResult.bestModelA && (
                <span className="text-[11px] text-[var(--text-secondary)] block">
                  صافي دخلك التقديري: <strong className="text-emerald-400">{formatCurrencyEGP(Math.max(0, calcResult.grossSales - calcResult.bestModelA.cost))}</strong>
                </span>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/25 space-y-1.5">
              <span className="text-emerald-400 font-bold block">
                التكلفة التقديرية — نموذج ب ({calcResult.modelBCommPct !== null ? `${calcResult.modelBCommPct}%` : 'غير مفعل بعد'})
              </span>
              <div className="text-xl font-black text-emerald-400 tabular-money">
                {calcResult.modelBCost !== null ? formatCurrencyEGP(calcResult.modelBCost) : '—'}
              </div>
              {calcResult.modelBCost !== null ? (
                <span className="text-[11px] text-[var(--text-secondary)] block">
                  صافي دخلك التقديري: <strong className="text-emerald-400">{formatCurrencyEGP(Math.max(0, calcResult.grossSales - calcResult.modelBCost))}</strong>
                </span>
              ) : (
                <span className="text-[11px] text-[var(--text-secondary)] block">تظهر تلقائياً فور إضافة باقة بنظام النسبة</span>
              )}
            </div>
          </div>

          {calcResult.breakEvenStudents !== null && (
            <div className="p-3.5 rounded-xl bg-[var(--primary-color)]/10 border border-[var(--primary-color)]/25 text-xs font-bold text-[var(--text-color)]">
              نقطة التعادل التقديرية: عند <strong>{calcResult.breakEvenStudents} طالب</strong> شهرياً تتساوى تكلفة النموذجين؛ أعلى من ذلك يكون <strong>الاشتراك الشهري الثابت</strong> أوفر، وأقل من ذلك يكون <strong>نظام النسبة</strong> أوفر.
            </div>
          )}
        </section>

        {/* Plan Change History (logged-in teachers) */}
        {currentSub?.plan_change_history && currentSub.plan_change_history.length > 0 && (
          <section className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-6 space-y-4">
            <h3 className="text-base font-black flex items-center gap-2">
              <History className="w-5 h-5 text-[var(--primary-color)]" />
              <span>سجل تغييرات الباقة</span>
            </h3>
            <div className="space-y-2 text-xs">
              {currentSub.plan_change_history.map((h) => (
                <div key={h.id} className="p-3 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="font-bold">{h.from_plan_name || '—'}</span>
                    <span className="mx-2 text-[var(--text-secondary)]">←</span>
                    <span className="font-black text-[var(--primary-color)]">{h.to_plan_name || '—'}</span>
                  </div>
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    {h.effective_at ? new Date(h.effective_at).toLocaleString('ar-EG') : ''}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
