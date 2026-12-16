import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  ClipboardList,
  MessageSquare,
  KeyRound,
  Video,
  Wallet,
  Sparkles,
  Users,
  HardDrive,
  UserPlus,
  ChevronDown,
  AlertCircle,
  RefreshCw,
  Check,
  ShieldCheck,
  Rocket,
  Layers,
  GraduationCap,
} from 'lucide-react'
import API from '../services/api'
import SEO from '../components/SEO'
import { SITE_URL } from '../config/site'
import { useAuthStore } from '../store/authStore'
import { formatNumberWestern } from '../utils/formatters'
import { postApprovalPath } from '../utils/teacherRouting'
import type { PublicPlan } from './teacher/Plans'

interface PlatformStats {
  teachers_count: number
  courses_count: number
  lessons_count: number
  courses_and_lessons_count: number
  students_count: number
}

const HOW_IT_WORKS_STEPS = [
  {
    step: '1',
    title: 'أنشئ حسابك كمعلم',
    description:
      'سجّل بياناتك الأساسية ومادتك الدراسية في دقائق معدودة، لتنضم كمعلم على خطوتك وتبدأ إدارة صفحتك التعليمية.',
    icon: UserPlus,
  },
  {
    step: '2',
    title: 'اختر الباقة المناسبة',
    description:
      'استعرض الباقات المتاحة واختر السعة المناسبة لعدد طلابك ومساحة الفيديوهات، سواء بنظام الدفع الشهري أو السنوي مع إمكانية الترقية لاحقاً.',
    icon: Layers,
  },
  {
    step: '3',
    title: 'انشر كورساتك وأضف طلابك',
    description:
      'ارفع محاضراتك المحمية، أنشئ الامتحانات الشهرية والواجبات، فعّل اشتراكات الطلاب بالأكواد أو المحفظة، وتابع أرباحك بشفافية كاملة.',
    icon: Rocket,
  },
]

const INCLUDED_FEATURES = [
  {
    title: 'الكورسات والباقات المجمعة',
    description:
      'نظّم منهجك في وحدات ومحاضرات منظمة مع ملفات PDF وباقات شهرية ومجمعة تسهل على طلابك المتابعة المستمرة.',
    icon: BookOpen,
  },
  {
    title: 'الامتحانات الشهرية والواجبات',
    description:
      'أنشئ اختبارات تفاعلية وامتحانات شهرية بتصحيح تلقائي فوري للأسئلة الموضوعية، وتقارير درجات واضحة لكل طالب.',
    icon: ClipboardList,
  },
  {
    title: 'منتدى النقاش مع الطلاب',
    description:
      'مساحة تواصل منظمة داخل كل كورس لاستقبال أسئلة طلابك والإجابة عليها ومتابعة استفساراتهم في مكان واحد.',
    icon: MessageSquare,
  },
  {
    title: 'أكواد الطلاب والتفعيل الفوري',
    description:
      'أصدر أكواد اشتراك وتفعيل آمنة لطلاب السنتر والأونلاين بضغطة زر مع تتبع كامل لكل كود وحالة استخدامه.',
    icon: KeyRound,
  },
  {
    title: 'استضافة فيديو محمية',
    description:
      'بث مشفر ومحمي لمحاضراتك يمنع التحميل غير المصرح به، مع متابعة دقيقة لتقدم كل طالب ونسبة مشاهدته.',
    icon: Video,
  },
  {
    title: 'المحفظة ومتابعة الأرباح',
    description:
      'لوحة مالية شفافة تعرض مبيعات كورساتك وامتحاناتك، صافي مستحقاتك، وسجل التسويات والدفعات أولاً بأول.',
    icon: Wallet,
  },
]

const TEACHER_FAQS = [
  {
    question: 'كيف أبدأ كمعلم على منصة خطوتك؟',
    answer:
      'اضغط على زر "ابدأ الآن" لإنشاء حساب معلم جديد وإدخال بياناتك ومادتك الدراسية، ثم تنتقل مباشرة لاختيار الباقة المناسبة لك والبدء في نشر أول كورس وإضافة طلابك.',
  },
  {
    question: 'كيف يتم احتساب الطلاب الإضافيين فوق حد الباقة؟',
    answer:
      'لكل باقة حد واضح للطلاب النشطين وسعر محدد لكل طالب إضافي شهرياً كما هو موضح في جدول الباقات. لا يتم فرض أي رسوم إضافية إلا عند تجاوز عدد طلابك النشطين للحد المضمن في باقتك.',
  },
  {
    question: 'هل محاضراتي وفيديوهاتي محمية على المنصة؟',
    answer:
      'نعم، تستضيف المنصة فيديوهاتك عبر نظام بث محمي ومشفر مخصص للتعليم، مع ربط المشاهدة بحساب الطالب النشط وتسجيل التقدم ونسبة المشاهدة لكل محاضرة.',
  },
  {
    question: 'كيف أتابع أرباحي ومستحقاتي المالية؟',
    answer:
      'من داخل لوحة المعلم، يمكنك متابعة تقرير الأرباح والرصيد المستحق وحالة اشتراكك وفواتيرك بشكل لحظي ومباشر دون أي حسابات معقدة.',
  },
  {
    question: 'هل يمكنني الترقية إلى باقة أكبر أو التغيير للاشتراك السنوي لاحقاً؟',
    answer:
      'بالتأكيد. يمكنك في أي وقت طلب الترقية إلى باقة أعلى أو الانتقال من الدفع الشهري إلى السنوي مباشرة من صفحة اشتراكك أو صفحة الباقات.',
  },
]

export default function TeacherLanding() {
  const { isLoggedIn, user } = useAuthStore()
  const [plans, setPlans] = useState<PublicPlan[]>([])
  const [stats, setStats] = useState<PlatformStats | null>(null)
  const [plansLoading, setPlansLoading] = useState(true)
  const [plansError, setPlansError] = useState<string | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly')
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0)

  const loadPlans = async () => {
    setPlansLoading(true)
    setPlansError(null)
    try {
      const res = await API.get('/subscription-plans')
      const list = Array.isArray(res.data?.plans)
        ? res.data.plans
        : Array.isArray(res.data)
          ? res.data
          : []
      const ordered = [...list].sort(
        (a: PublicPlan, b: PublicPlan) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
      )
      setPlans(ordered)
    } catch (err: any) {
      console.error('Failed to load subscription plans on teacher landing:', err)
      setPlansError(err.response?.data?.message || 'تعذر تحميل الباقات حالياً. يرجى المحاولة مرة أخرى.')
    } finally {
      setPlansLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    loadPlans()

    API.get('/public/statistics')
      .then((res) => {
        if (active && res.data) {
          setStats({
            teachers_count: Number(res.data.teachers_count ?? 0),
            courses_count: Number(res.data.courses_count ?? 0),
            lessons_count: Number(res.data.lessons_count ?? 0),
            courses_and_lessons_count: Number(res.data.courses_and_lessons_count ?? 0),
            students_count: Number(res.data.students_count ?? 0),
          })
        }
      })
      .catch((err) => {
        console.error('Failed to load platform stats:', err)
      })
      .finally(() => {
        if (active) setStatsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const maxAnnualDiscount = useMemo(() => {
    return plans.reduce((max, p) => Math.max(max, Number(p.annual_discount_percent || 0)), 0)
  }, [plans])

  const isTeacherLoggedIn = isLoggedIn && user?.role === 'teacher'
  const plansPath = postApprovalPath(user)
  const primaryCtaTo = isTeacherLoggedIn ? plansPath : '/teacher/register'
  const primaryCtaLabel = isTeacherLoggedIn ? 'استعرض الباقات والاشتراك' : 'ابدأ التدريس على خطوتك'

  return (
    <div
      className="w-full max-w-full overflow-x-clip bg-[var(--bg-color)] text-[var(--text-color)] text-right font-sans pb-20 space-y-16 sm:space-y-24"
      dir="rtl"
    >
      <SEO
        title="انضم كمعلم | منصة خطوتك"
        description="ابدأ التدريس على منصة خطوتك: استضافة فيديو محمية عبر Bunny Stream، امتحانات شهرية بتصحيح فوري، وإدارة طلابك وأرباحك من لوحة واحدة."
        canonicalUrl={`${SITE_URL}/teacher`}
      />

      {/* =====================================================================
          1. HERO SECTION
         ===================================================================== */}
      <section className="relative pt-10 sm:pt-16 pb-8 overflow-hidden">
        <div
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] max-w-[100vw] h-[420px] rounded-full blur-[130px] opacity-25 -z-10"
          style={{
            background:
              'radial-gradient(circle, var(--primary-color) 0%, var(--primary-dark) 45%, transparent 72%)',
          }}
        />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 text-center space-y-7 min-w-0">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[var(--card-bg)] border border-[var(--border-color)] text-xs font-extrabold text-[var(--primary-color)] shadow-sm">
            <GraduationCap className="w-4 h-4 shrink-0" />
            <span>بوابة المعلمين — درّس طلابك على خطوتك</span>
          </div>

          <div className="max-w-4xl mx-auto space-y-4">
            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-[var(--text-color)] leading-[1.2] tracking-normal break-words">
              درّس على خطوتك..{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-l from-[var(--accent-color)] via-[#9488ff] to-[var(--primary-color)]">
                كورساتك، امتحاناتك، طلابك، وأرباحك
              </span>{' '}
              في مكان واحد
            </h1>
            <p className="text-sm sm:text-base lg:text-lg text-[var(--text-secondary)] max-w-2xl mx-auto leading-relaxed">
              انضم كمعلم داخل منصة خطوتك بدون تجهيزات تقنية معقدة. انشر كورساتك المحمية، أنشئ
              امتحاناتك الشهرية، أضف طلابك وتابع مبيعاتك ومستحقاتك المالية من لوحة تحكم عربية واحدة.
            </p>
          </div>

          {/* Primary & Secondary CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
            <Link
              to={primaryCtaTo}
              className="w-full sm:w-auto px-8 py-4 rounded-2xl font-black text-sm sm:text-base text-white bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] hover:brightness-110 shadow-[0_12px_30px_var(--glow-color)] active:scale-95 transition-all inline-flex items-center justify-center gap-2"
            >
              <span>{primaryCtaLabel}</span>
              <ArrowLeft className="w-4 h-4 shrink-0" />
            </Link>

            <Link
              to={plansPath}
              className="w-full sm:w-auto px-7 py-4 rounded-2xl font-bold text-sm sm:text-base text-[var(--text-color)] bg-[var(--card-bg)] hover:bg-[var(--card-inner-bg)] border border-[var(--border-color)] hover:border-[var(--primary-color)]/50 transition-all inline-flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-[var(--accent-color)] shrink-0" />
              <span>استعرض الباقات والأسعار</span>
            </Link>

            {isTeacherLoggedIn && (
              <Link
                to="/teacher/dashboard"
                className="w-full sm:w-auto px-6 py-4 rounded-2xl font-bold text-sm text-[var(--primary-color)] bg-[var(--primary-color)]/10 hover:bg-[var(--primary-color)]/20 border border-[var(--primary-color)]/30 transition-all inline-flex items-center justify-center gap-2"
              >
                <span>دخول لوحة المعلم</span>
              </Link>
            )}
          </div>

          {/* Live Database Platform Stats */}
          <div className="pt-6 max-w-4xl mx-auto">
            {statsLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] animate-pulse"
                  />
                ))}
              </div>
            ) : stats ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] shadow-sm">
                  <div
                    className="text-2xl sm:text-3xl font-black text-[var(--accent-color)] tabular-money"
                    dir="ltr"
                  >
                    {formatNumberWestern(stats.teachers_count)}
                  </div>
                  <div className="text-xs font-bold text-[var(--text-secondary)] mt-1">
                    معلم على المنصة
                  </div>
                </div>
                <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] shadow-sm">
                  <div
                    className="text-2xl sm:text-3xl font-black text-[var(--accent-color)] tabular-money"
                    dir="ltr"
                  >
                    {formatNumberWestern(stats.students_count)}
                  </div>
                  <div className="text-xs font-bold text-[var(--text-secondary)] mt-1">
                    طالب مسجل
                  </div>
                </div>
                <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] shadow-sm">
                  <div
                    className="text-2xl sm:text-3xl font-black text-[var(--accent-color)] tabular-money"
                    dir="ltr"
                  >
                    {formatNumberWestern(stats.courses_count)}
                  </div>
                  <div className="text-xs font-bold text-[var(--text-secondary)] mt-1">
                    كورس منشور
                  </div>
                </div>
                <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] shadow-sm">
                  <div
                    className="text-2xl sm:text-3xl font-black text-[var(--accent-color)] tabular-money"
                    dir="ltr"
                  >
                    {formatNumberWestern(stats.lessons_count)}
                  </div>
                  <div className="text-xs font-bold text-[var(--text-secondary)] mt-1">
                    محاضرة تعليمية
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* =====================================================================
          2. HOW IT WORKS (3 STEPS)
         ===================================================================== */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8 min-w-0">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[var(--primary-color)]/10 border border-[var(--primary-color)]/20 text-[var(--primary-color)] text-xs font-extrabold">
            كيف تعمل المنصة؟
          </span>
          <h2 className="text-2xl sm:text-4xl font-black text-[var(--text-color)]">
            ابدأ التدريس أونلاين في خطوات واضحة
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            من التسجيل وحتى استقبال أول طالب لديك — رحلة بسيطة ومباشرة مصممة للمعلم العربي.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {HOW_IT_WORKS_STEPS.map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.step}
                className="relative p-6 rounded-3xl bg-[var(--card-bg)] border border-[var(--border-color)] hover:border-[var(--primary-color)]/50 transition-all shadow-lg flex flex-col justify-between gap-4 min-w-0"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[var(--primary-color)] to-[var(--primary-dark)] text-white flex items-center justify-center shadow-md shrink-0">
                    <Icon className="w-6 h-6" />
                  </div>
                  <span
                    className="w-9 h-9 rounded-full bg-[var(--card-inner-bg)] border border-[var(--border-color)] text-[var(--accent-color)] font-black text-sm flex items-center justify-center shrink-0 tabular-money"
                    dir="ltr"
                  >
                    {item.step}
                  </span>
                </div>

                <div className="space-y-2">
                  <h3 className="text-lg font-black text-[var(--text-color)]">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* =====================================================================
          3. WHAT IS INCLUDED (6 CAPABILITIES)
         ===================================================================== */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8 min-w-0">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[var(--accent-color)]/10 border border-[var(--accent-color)]/25 text-[var(--accent-color)] text-xs font-extrabold">
            ماذا تحصل عليه على خطوتك؟
          </span>
          <h2 className="text-2xl sm:text-4xl font-black text-[var(--text-color)]">
            كل الأدوات التي يحتاجها المعلم في مكان واحد
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            أدوات متكاملة للشرح والتقييم والتفاعل وتحصيل الاشتراكات بدون الحاجة لخدمات خارجية متفرقة.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {INCLUDED_FEATURES.map((feat) => {
            const Icon = feat.icon
            return (
              <div
                key={feat.title}
                className="p-6 rounded-3xl bg-[var(--card-bg)] border border-[var(--border-color)] hover:border-[var(--primary-color)]/40 transition-all shadow-md space-y-3.5 min-w-0"
              >
                <div className="w-11 h-11 rounded-2xl bg-[var(--primary-color)]/15 border border-[var(--primary-color)]/25 text-[var(--primary-color)] flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base sm:text-lg font-black text-[var(--text-color)]">
                  {feat.title}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  {feat.description}
                </p>
              </div>
            )
          })}
        </div>
      </section>

      {/* =====================================================================
          4. LIVE PLANS SUMMARY (FROM subscription_plans TABLE)
         ===================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8 min-w-0">
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[var(--primary-color)]/10 border border-[var(--primary-color)]/25 text-[var(--primary-color)] text-xs font-extrabold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>باقات شفافة وواضحة</span>
          </span>
          <h2 className="text-2xl sm:text-4xl font-black text-[var(--text-color)]">
            اختر الباقة التي تناسب حجم طلابك
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            جميع الأسعار والحدود محدثة مباشرة من نظام الباقات بالجنيه المصري، مع إمكانية التبديل بين الاشتراك الشهري والسنوي.
          </p>

          {/* Billing Cycle Switcher */}
          <div className="pt-1 flex justify-center">
            <div className="inline-flex items-center p-1.5 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] shadow-md">
              <button
                type="button"
                onClick={() => setCycle('monthly')}
                className={`px-5 py-2 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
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
                className={`px-5 py-2 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 cursor-pointer ${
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

        {/* Plans States */}
        {plansLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-[360px] rounded-3xl bg-[var(--card-bg)] border border-[var(--border-color)] animate-pulse"
              />
            ))}
          </div>
        ) : plansError ? (
          <div className="max-w-lg mx-auto bg-[var(--card-bg)] border border-rose-500/30 rounded-3xl p-8 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
            <h3 className="text-base font-black text-[var(--text-color)]">تعذر تحميل الباقات</h3>
            <p className="text-xs text-[var(--text-secondary)]">{plansError}</p>
            <button
              type="button"
              onClick={loadPlans}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--primary-color)] text-white text-xs font-black cursor-pointer hover:brightness-110 transition"
            >
              <RefreshCw className="w-4 h-4" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        ) : plans.length === 0 ? (
          <div className="max-w-lg mx-auto bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-8 text-center space-y-3">
            <ShieldCheck className="w-10 h-10 text-[var(--text-muted)] mx-auto" />
            <h3 className="text-base font-black text-[var(--text-color)]">لا توجد باقات متاحة حالياً</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              سيتم عرض الباقات المتاحة هنا فور إضافتها من إدارة المنصة.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-5 items-stretch ${
                plans.length <= 3 ? 'lg:grid-cols-3' : plans.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
              }`}
            >
              {plans.map((plan) => (
                <div
                  key={plan.id}
                  className={`relative rounded-3xl p-6 flex flex-col justify-between gap-5 min-w-0 max-w-full transition-all ${
                    plan.is_recommended
                      ? 'bg-gradient-to-b from-[var(--primary-color)]/15 via-[var(--card-bg)] to-[var(--card-bg)] border-2 border-[var(--primary-color)] shadow-[0_14px_40px_var(--glow-color)]'
                      : 'bg-[var(--card-bg)] border border-[var(--border-color)] shadow-lg hover:border-[var(--primary-color)]/40'
                  }`}
                >
                  {plan.is_recommended && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3.5 py-0.5 rounded-full bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white text-[11px] font-black shadow-md whitespace-nowrap">
                      الأكثر ترشيحاً
                    </div>
                  )}

                  <div className="space-y-4 min-w-0">
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <h3 className="text-lg font-black text-[var(--text-color)] truncate">
                        {plan.name}
                      </h3>
                      {cycle === 'annual' && plan.annual_discount_percent > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-black shrink-0">
                          وفر <span dir="ltr" className="inline-block">{plan.annual_discount_percent}%</span>
                        </span>
                      )}
                    </div>

                    <div className="p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-1">
                      <div className="flex items-baseline flex-wrap gap-1.5">
                        <span className="text-2xl font-black text-[var(--accent-color)] tabular-money">
                          {cycle === 'annual'
                            ? plan.price_annual_formatted
                            : plan.price_monthly_formatted}
                        </span>
                        <span className="text-xs text-[var(--text-muted)] font-bold">
                          {cycle === 'annual' ? '/ سنوياً' : '/ شهرياً'}
                        </span>
                      </div>
                      {cycle === 'annual' ? (
                        <div className="text-[11px] text-emerald-400 font-bold">
                          توفير <span className="tabular-money">{plan.annual_savings_formatted}</span>
                        </div>
                      ) : (
                        <div className="text-[11px] text-[var(--text-muted)]">
                          سنوياً:{' '}
                          <span className="font-bold text-[var(--text-secondary)] tabular-money">
                            {plan.price_annual_formatted}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[var(--border-color)]">
                        <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                          <Users className="w-3.5 h-3.5 text-[var(--primary-color)] shrink-0" />
                          <span>الطلاب النشطون</span>
                        </span>
                        <span className="font-black text-[var(--text-color)] tabular-money" dir="ltr">
                          {formatNumberWestern(plan.student_cap)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[var(--border-color)]">
                        <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                          <UserPlus className="w-3.5 h-3.5 text-[var(--accent-color)] shrink-0" />
                          <span>الطالب الإضافي</span>
                        </span>
                        <span className="font-black text-[var(--text-color)] tabular-money">
                          {plan.extra_student_price_formatted}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[var(--border-color)]">
                        <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                          <Video className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                          <span>استهلاك الفيديو</span>
                        </span>
                        <span className="font-black text-[var(--text-color)] tabular-money" dir="ltr">
                          {formatNumberWestern(plan.video_gb)} GB
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 py-1.5">
                        <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                          <HardDrive className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>مساحة التخزين</span>
                        </span>
                        <span className="font-black text-[var(--text-color)] tabular-money" dir="ltr">
                          {formatNumberWestern(plan.storage_gb)} GB
                        </span>
                      </div>
                    </div>

                    {plan.features && plan.features.length > 0 && (
                      <ul className="space-y-1.5 pt-1 border-t border-[var(--border-color)]">
                        {plan.features.slice(0, 3).map((feat, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-xs text-[var(--text-secondary)]"
                          >
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span className="break-words">{feat}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <Link
                    to={isTeacherLoggedIn ? plansPath : '/teacher/register'}
                    className={`w-full py-3 px-4 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 ${
                      plan.is_recommended
                        ? 'bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white shadow-md hover:brightness-110'
                        : 'bg-[var(--card-inner-bg)] hover:bg-[var(--primary-color)] text-[var(--text-color)] hover:text-white border border-[var(--border-color)] hover:border-transparent'
                    }`}
                  >
                    <span>{isTeacherLoggedIn ? 'اختيار الباقة' : 'ابدأ الآن'}</span>
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                  </Link>
                </div>
              ))}
            </div>

            <div className="text-center pt-2">
              <Link
                to={plansPath}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[var(--card-bg)] hover:bg-[var(--card-inner-bg)] border border-[var(--primary-color)]/40 text-xs sm:text-sm font-black text-[var(--primary-color)] transition-all"
              >
                <span>عرض المقارنة الكاملة لجميع الباقات والمميزات</span>
                <ArrowLeft className="w-4 h-4 shrink-0" />
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          5. FAQ (5 QUESTIONS)
         ===================================================================== */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6 min-w-0">
        <div className="text-center space-y-2">
          <h2 className="text-2xl sm:text-3xl font-black text-[var(--text-color)]">
            الأسئلة الشائعة للمعلمين
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            إجابات واضحة لأكثر الأسئلة التي تهم كل معلم قبل بدء التدريس على خطوتك.
          </p>
        </div>

        <div className="space-y-3">
          {TEACHER_FAQS.map((item, idx) => {
            const isOpen = openFaqIndex === idx
            return (
              <div
                key={idx}
                className="rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] overflow-hidden transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-right cursor-pointer hover:bg-[var(--card-inner-bg)]/50 transition-colors"
                >
                  <span className="font-black text-sm sm:text-base text-[var(--text-color)]">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[var(--primary-color)] shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-[var(--border-color)] bg-[var(--card-inner-bg)]/40">
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {item.answer}
                    </p>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* =====================================================================
          6. FINAL CTA BANNER
         ===================================================================== */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 min-w-0">
        <div className="relative rounded-3xl p-8 sm:p-12 text-center space-y-5 overflow-hidden bg-gradient-to-br from-[#241463] via-[#351e82] to-[#4a2ee0] border border-white/15 shadow-2xl">
          <div className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 bg-[#40c9ff]/15 rounded-full blur-3xl" />

          <h2 className="text-2xl sm:text-4xl font-black text-white leading-tight max-w-2xl mx-auto">
            جاهز لبدء التدريس والانضمام لنخبة معلمي خطوتك؟
          </h2>
          <p className="text-xs sm:text-sm text-[#e0e3ff] max-w-xl mx-auto leading-relaxed">
            أنشئ حسابك الآن، اختر باقتك، وابدأ في تقديم كورساتك وامتحاناتك لطلابك بتجربة احترافية كاملة.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to={primaryCtaTo}
              className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-white hover:bg-slate-100 text-[#241463] font-black text-sm sm:text-base shadow-xl active:scale-95 transition-all inline-flex items-center justify-center gap-2"
            >
              <span>{primaryCtaLabel}</span>
              <ArrowLeft className="w-4 h-4 shrink-0" />
            </Link>
            <Link
              to={plansPath}
              className="w-full sm:w-auto px-7 py-4 rounded-2xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-bold text-sm transition-all inline-flex items-center justify-center gap-2"
            >
              <span>مقارنة الباقات</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
