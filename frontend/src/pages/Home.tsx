import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import API from '../services/api'
import { 
  BookOpen, 
  Users, 
  Award, 
  ChevronDown, 
  Sparkles, 
  HelpCircle, 
  ArrowLeft,
  ChevronLeft, 
  ShieldCheck,
  Video,
  Wallet,
  Zap,
  GraduationCap,
  SlidersHorizontal,
  Flame,
  Star,
  Code,
  Briefcase,
  Layers,
  Languages,
  Megaphone,
  Brain,
  LayoutGrid,
  RotateCcw,
  Rocket,
  CheckCircle2,
  Palette
} from 'lucide-react'
import EmptyState from '../components/EmptyState'
import { useAuthStore } from '../store/authStore'
import { motion, AnimatePresence } from 'framer-motion'
import CourseCard from '../components/ui/CourseCard'
import TeacherCard from '../components/ui/TeacherCard'
import TeachersCarousel from '../components/ui/TeachersCarousel'
import SEO from '../components/SEO'
import { useTaxonomyStore } from '../store/taxonomyStore'
import { toArabicNumerals, formatSubjectName } from '../utils/formatters'
import { SafeAvatar } from '../components/ui/MediaPlaceholders'
import { SITE_URL, BRAND_NAME_AR, BRAND_FULL_AR, BRAND_ALTERNATE_NAMES, ORGANIZATION_LOGO_URL, SOCIAL_PROFILES } from '../config/site'

interface HomeStats {
  teachers_count: number
  courses_count: number
  students_count: number
  lessons_count?: number
  courses_and_lessons_count?: number
}

interface CourseItem {
  id: number
  title: string
  slug?: string
  description: string
  cover_image: string
  price: string
  grade: string
  subject: string
  category?: string
  enable_discount?: boolean
  discount_type?: 'percentage' | 'fixed' | null
  discount_value?: number | null
  final_price?: number | null
  teacher: {
    name: string
    avatar?: string
    subject: string
  }
  availability?: 'online' | 'center' | 'both'
  lessons_count?: number
  is_bundle?: boolean | number | string
  child_courses?: Array<{ id: number; title: string; price?: number | string; final_price?: number | string }>
  bundle_original_price?: number | string | null
  bundle_savings?: number | string | null
}

interface TeacherItem {
  id: number
  name: string
  subject: string
  category?: string
  avatar?: string
  experience: string
  bio: string
  students_count?: number
  slug?: string
  published_courses_count?: number
  teaching_mode?: 'online' | 'center' | 'both'
}

const SUBJECTS_TRANSLATION: Record<string, string> = {
  chemistry: 'الكيمياء',
  physics: 'الفيزياء',
  integrated_science: 'علوم متكاملة',
  biology: 'الأحياء',
  math: 'الرياضيات',
  science: 'العلوم',
  arabic: 'اللغة العربية',
  english: 'اللغة الإنجليزية',
  ecommerce: 'التجارة الإلكترونية',
  project_mgmt: 'إدارة المشاريع',
  accounting: 'المحاسبة والمالية',
  entrepreneurship: 'ريادة الأعمال',
  ui_ux: 'تصميم الواجهات UI/UX',
  graphic_design: 'التصميم الجرافيكي',
  motion_graphics: 'المونتاج والموشن جرافيك',
  english_business: 'الإنجليزية للأعمال',
  freelancing: 'العمل الحر',
}

const getDepartmentIcon = (slug?: string, name?: string) => {
  const s = (slug || '').toLowerCase().trim()
  const n = (name || '').trim()

  if (s === 'school' || s === 'general_education' || n.includes('مدرس') || n.includes('أكاديم')) return GraduationCap
  if (s === 'programming' || s === 'tech' || n.includes('برمج') || n.includes('تكنولوج')) return Code
  if (s === 'business' || n.includes('تجار') || n.includes('أعمال')) return Briefcase
  if (s === 'design' || n.includes('تصميم') || n.includes('إبداع')) return Palette
  if (s === 'languages' || n.includes('لغات') || n.includes('ترجم')) return Languages
  if (s === 'marketing' || n.includes('تسويق')) return Megaphone
  if (s === 'skills' || n.includes('مهار')) return Award
  if (s === 'ai' || s === 'ai_data' || s === 'data' || n.includes('ذكاء') || n.includes('بيانات')) return Brain

  return GraduationCap
}

const formatStatCount = (count?: number | null): string => {
  if (count === undefined || count === null) {
    return '—'
  }
  const value = Number(count)
  if (!Number.isFinite(value)) {
    return '—'
  }
  if (value < 10) {
    return toArabicNumerals(value)
  }
  const roundedDown = Math.floor(value / 10) * 10
  return `+${toArabicNumerals(roundedDown.toLocaleString('en-US'))}`
}

export default function Home() {
  const navigate = useNavigate()
  const { isLoggedIn, user } = useAuthStore()
  const { departments, grades, fetchTaxonomy } = useTaxonomyStore()

  React.useEffect(() => {
    fetchTaxonomy()
  }, [fetchTaxonomy])
  
  // States
  const [stats, setStats] = React.useState<HomeStats | null>(null)
  const [featuredCourses, setFeaturedCourses] = React.useState<CourseItem[]>([])
  const [popularTeachers, setPopularTeachers] = React.useState<TeacherItem[]>([])
  const [loading, setLoading] = React.useState(true)

  // Multi-Category Cascading Filter States
  const [selectedCategory, setSelectedCategory] = React.useState('all')
  const [selectedGrade, setSelectedGrade] = React.useState('')
  const [subjects, setSubjects] = React.useState<string[]>([])
  const [selectedSubject, setSelectedSubject] = React.useState('')
  const [filteredTeachers, setFilteredTeachers] = React.useState<TeacherItem[]>([])
  const [selectedTeacherId, setSelectedTeacherId] = React.useState('')
  const [filterResults, setFilterResults] = React.useState<CourseItem[]>([])
  const [filterLoading, setFilterLoading] = React.useState(false)

  // Redirect if logged in
  React.useEffect(() => {
    if (isLoggedIn && user) {
      if (user.role === 'admin') {
        navigate('/admin/dashboard', { replace: true })
      } else if (user.role === 'teacher') {
        navigate('/teacher/dashboard', { replace: true })
      } else if (user.role === 'student') {
        navigate('/student/dashboard', { replace: true })
      }
    }
  }, [isLoggedIn, user, navigate])

  // Fetch initial home data
  React.useEffect(() => {
    API.get('/home')
      .then((res) => {
        setStats(res.data.stats)
        setFeaturedCourses(res.data.featured_courses || [])
        setPopularTeachers(res.data.popular_teachers || [])
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false))
  }, [])

  // Handle Category Selection
  const handleCategorySelect = async (catKey: string) => {
    setSelectedCategory(catKey)
    setSelectedGrade('')
    setSelectedSubject('')
    setFilteredTeachers([])
    setSelectedTeacherId('')
    setFilterResults([])
    setSubjects([])

    if (catKey === 'all') return

    if (catKey !== 'school') {
      setFilterLoading(true)
      try {
        const res = await API.get(`/filter/subjects?category=${catKey}`)
        const fetchedSubs = Array.isArray(res.data) ? res.data : []
        setSubjects(fetchedSubs)
      } catch (err) {
        console.error(err)
      } finally {
        setFilterLoading(false)
      }
    }
  }

  // Cascade 1: Grade -> Subjects (for School Category)
  const fetchSubjectsForGrade = async (grade: string) => {
    setSelectedGrade(grade)
    setSelectedSubject('')
    setFilteredTeachers([])
    setSelectedTeacherId('')
    setFilterResults([])
    setSubjects([])

    if (!grade) return

    setFilterLoading(true)
    try {
      const res = await API.get(`/filter/subjects?grade=${grade}&category=${selectedCategory}`)
      setSubjects(Array.isArray(res.data) ? res.data : [])
    } catch (err) {
      console.error(err)
    } finally {
      setFilterLoading(false)
    }
  }

  // Cascade 2: Subject -> Teachers
  const fetchTeachersForSubject = async (subject: string) => {
    setSelectedSubject(subject)
    setFilteredTeachers([])
    setSelectedTeacherId('')
    setFilterResults([])

    if (!subject) return

    setFilterLoading(true)
    try {
      const params = new URLSearchParams()
      if (selectedGrade) params.set('grade', selectedGrade)
      if (selectedCategory && selectedCategory !== 'all') params.set('category', selectedCategory)
      if (subject) params.set('subject', subject)

      const res = await API.get(`/filter/teachers?${params.toString()}`)
      setFilteredTeachers(Array.isArray(res.data) ? res.data : [])
    } catch (err) {
      console.error(err)
    } finally {
      setFilterLoading(false)
    }
  }

  // Cascade 3: Teacher -> Courses
  const fetchCoursesForTeacher = async (teacherId: string) => {
    setSelectedTeacherId(teacherId)
    setFilterResults([])

    if (!teacherId) return

    setFilterLoading(true)
    try {
      const params = new URLSearchParams()
      if (selectedGrade) params.set('grade', selectedGrade)
      if (selectedCategory && selectedCategory !== 'all') params.set('category', selectedCategory)
      if (selectedSubject) params.set('subject', selectedSubject)
      params.set('teacher_id', teacherId)

      const res = await API.get(`/courses?${params.toString()}`)
      setFilterResults(Array.isArray(res.data) ? res.data : [])
    } catch (err) {
      console.error(err)
    } finally {
      setFilterLoading(false)
    }
  }

  const safeFeaturedCourses = Array.isArray(featuredCourses) ? featuredCourses : []
  const safePopularTeachers = Array.isArray(popularTeachers) ? popularTeachers : []
  const safeSubjects = Array.isArray(subjects) ? subjects : []
  const safeFilteredTeachers = Array.isArray(filteredTeachers) ? filteredTeachers : []
  const safeFilterResults = Array.isArray(filterResults) ? filterResults : []

  const homeFaqs = React.useMemo(() => [
    {
      question: 'ما هي منصة خطوتك التعليمية؟',
      answer: 'منصة خطوتك (Khatwtak) هي منصة تعليمية مصرية أونلاين تقدم كورسات ومراجعات للمرحلتين الثانوية والإعدادية، إلى جانب مسارات البرمجة والأعمال والتصميم واللغات، مع امتحانات دورية وتصحيح فوري.',
    },
    {
      question: 'هل تقتصر منصة خطوتك على التعليم المدرسي فقط؟',
      answer: 'لا، منصة خطوتك تضم كورسات المناهج المدرسية (الإعدادية والثانوية العامة) بالإضافة إلى مجالات التعليم الجامعي، والبرمجة والتكنولوجيا، والتجارة والأعمال، والتصميم، واللغات.',
    },
    {
      question: 'كيف يمكنني شحن محفظتي لشراء الكورسات؟',
      answer: 'اشحن محفظتك مباشرة عبر أكواد الشحن المسبقة الدفع من المكاتب المعتمدة أو المشرفين؛ أدخل الكود في صفحة المحفظة داخل لوحة التحكم فيُضاف رصيدك فوراً للاشتراك في أي كورس أو باقة.',
    },
    {
      question: 'كيف أتابع نسبة تقدمي ومشاهدة الفيديوهات؟',
      answer: 'يتتبع نظام خطوتك تقدمك تلقائياً ويحفظ آخر موضع مشاهدة بالثانية داخل المحاضرات المحمية عبر Bunny Stream، لتعود بضغطة زر إلى نفس النقطة التي توقفت عندها.',
    },
    {
      question: 'ما هو نظام الامتحانات وكيف يتم تصحيحها؟',
      answer: 'تُصحّح أسئلة الاختيار من متعدد والصح والخطأ تلقائياً وفورياً بمجرد التسليم، بينما يراجع المعلم الأسئلة المقالية والواجبات ويضع درجتك وملاحظاته عليها.',
    },
  ], [])

  const homeSchema = React.useMemo(() => ({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'EducationalOrganization',
        '@id': `${SITE_URL}/#organization`,
        name: BRAND_NAME_AR,
        alternateName: BRAND_ALTERNATE_NAMES,
        url: `${SITE_URL}/`,
        logo: {
          '@type': 'ImageObject',
          url: ORGANIZATION_LOGO_URL,
          width: 512,
          height: 512,
        },
        description: 'منصة خطوتك (Khatwtak) منصة تعليمية مصرية أونلاين للثانوية العامة والإعدادية، تقدم محاضرات فيديو محمية وامتحانات إلكترونية بتصحيح فوري ومحفظة أكواد مسبقة الدفع مع نخبة المعلمين.',
        areaServed: 'EG',
        ...(SOCIAL_PROFILES.length > 0 ? { sameAs: SOCIAL_PROFILES } : {}),
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        url: `${SITE_URL}/`,
        name: BRAND_FULL_AR,
        alternateName: BRAND_ALTERNATE_NAMES,
        inLanguage: 'ar-EG',
        publisher: { '@id': `${SITE_URL}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: `${SITE_URL}/courses?search={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: homeFaqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      },
    ],
  }), [homeFaqs])

  return (
    <div className="min-h-screen bg-[var(--bg-color)] text-[var(--text-color)] space-y-20 pb-20 overflow-x-clip font-sans relative z-0 text-right transition-colors duration-200" dir="rtl">
      <SEO 
        title="خطوتك | منصة تعليمية للثانوية العامة والإعدادية – كورسات وامتحانات أونلاين"
        description="منصة خطوتك (Khatwtak) للتعليم الأونلاين في مصر: كورسات ومراجعات الثانوية العامة والإعدادية مع نخبة المعلمين، محاضرات فيديو محمية، وامتحانات بتصحيح فوري."
        canonicalUrl={`${SITE_URL}/`}
        schema={homeSchema}
      />

      {/* =========================================================================
          1. HERO SECTION (Centered with Subtle Doodles & Radial Glow)
         ========================================================================= */}
      <section className="relative pt-16 pb-14 lg:pt-24 lg:pb-20 overflow-hidden z-10 text-center">
        {/* Radial Hero Glow */}
        <div 
          className="pointer-events-none absolute top-[-80px] left-1/2 -translate-x-1/2 w-[900px] h-[500px] rounded-full blur-[130px] opacity-25 z-0"
          style={{ background: 'radial-gradient(circle, var(--primary-color) 0%, var(--primary-dark) 40%, transparent 70%)' }}
        />

        <div className="max-w-[1180px] mx-auto px-6 relative z-10">
          
          {/* Pill Badge */}
          <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[var(--card-bg)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-secondary)] mb-8 shadow-md">
            <span className="w-2 h-2 rounded-full bg-[var(--accent-color)] animate-ping" />
            <span>منصة خطوتك التعليمية ٢٠٢٦</span>
            <Sparkles className="w-3.5 h-3.5 text-[#ffd166]" />
          </div>

          {/* Large Main Heading */}
          <div className="relative max-w-4xl mx-auto space-y-4">
            {/* Subtle decorative doodles in corners */}
            <div className="hidden md:block absolute -top-8 -right-8 opacity-40 hover:opacity-100 transition-opacity pointer-events-none">
              <GraduationCap className="w-10 h-10 text-[var(--primary-color)]" />
            </div>
            <div className="hidden md:block absolute top-12 -left-6 opacity-30 hover:opacity-100 transition-opacity pointer-events-none">
              <Star className="w-8 h-8 text-[#ffd166]" />
            </div>
            <div className="hidden md:block absolute -bottom-4 right-10 opacity-30 pointer-events-none">
              <Rocket className="w-8 h-8 text-[var(--accent-color)]" />
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-[var(--text-color)] leading-[1.2] tracking-tight">
              خطوتك طريقك للقمة.. <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[var(--primary-color)] via-[#9488ff] to-[var(--accent-color)]">
                خطوة بخطوة نحو التفوق واحتراف المستقبل
              </span>
            </h1>

            <p className="text-sm sm:text-base lg:text-lg text-[var(--text-secondary)] max-w-2xl mx-auto leading-relaxed pt-2">
              منصة تعليمية متكاملة تجمع لك مناهج المراحل المدرسية مع مسارات البرمجة، إدارة الأعمال، التصميم، واللغات بإشراف نخبة من أفضل المعلمين والخبراء.
            </p>
          </div>

          {/* Action CTAs in Center */}
          <div className="flex flex-wrap items-center justify-center gap-4 pt-8">
            <Link 
              to="/register" 
              className="px-8 py-3.5 rounded-2xl font-black text-sm text-white bg-gradient-to-r from-[#6D5DFC] to-[#4a2ee0] hover:brightness-110 shadow-lg shadow-[#6D5DFC]/30 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
            >
              <Rocket className="w-4 h-4 text-white" />
              <span>ابدأ رحلتك الآن</span>
            </Link>

            <Link 
              to="/courses" 
              className="px-8 py-3.5 rounded-2xl font-bold text-sm text-[#b3a7ff] hover:text-white border-2 border-[#6D5DFC] hover:bg-gradient-to-r hover:from-[#6D5DFC] hover:to-[#4a2ee0] hover:border-transparent transition-all flex items-center gap-2 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>تصفح الكورسات</span>
            </Link>

            <Link
              to="/teacher"
              className="px-7 py-3.5 rounded-2xl font-bold text-sm text-[var(--text-color)] bg-[var(--card-bg)] hover:bg-[var(--card-inner-bg)] border border-[var(--border-color)] hover:border-[var(--primary-color)]/60 transition-all flex items-center gap-2 cursor-pointer"
            >
              <GraduationCap className="w-4 h-4 text-[var(--accent-color)]" />
              <span>هل أنت معلم؟ انضم كمدرس</span>
            </Link>
          </div>

          {/* Trust Highlights Strip */}
          <div className="pt-12 max-w-2xl mx-auto flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-xs font-bold text-[#8b90b8]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>فيديوهات HD مشفرة بالكامل</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#40c9ff]" />
              <span>امتحانات وتصحيح تفاعلي فوري</span>
            </div>
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#ffd166]" />
              <span>شحن فوري للمحفظة بالأكواد</span>
            </div>
          </div>

        </div>
      </section>

      {/* =========================================================================
          2. WIDE PURPLE BAND: "المجالات عندنا مش زي أي حد!"
         ========================================================================= */}
      <section className="max-w-[1180px] mx-auto px-6 relative z-10">
        <div className="rounded-[28px] sm:rounded-[36px] bg-gradient-to-br from-[#241463] via-[#351e82] to-[#4a2ee0] p-6 sm:p-10 lg:p-12 border border-white/15 shadow-2xl relative overflow-hidden">
          
          {/* Subtle background glow */}
          <div className="absolute top-0 right-0 w-80 h-80 bg-[#40c9ff]/15 rounded-full blur-3xl pointer-events-none" />

          {/* Header inside band */}
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-bold text-white border border-white/15">
                <Sparkles className="w-3.5 h-3.5 text-[#40c9ff]" />
                <span>تنوع حقيقي للمستقبل</span>
              </div>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white">
                المجالات عندنا مش زي أي حد!
              </h2>
              <p className="text-xs sm:text-sm text-[#e0e3ff]">
                اختر مجالك واكتشف مئات الكورسات المجهزة خصيصاً لتصل بك للاحتراف والتفوق
              </p>
            </div>

            <Link
              to="/courses"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all shrink-0 border border-white/15"
            >
              <span>عرض كل المجالات</span>
              <ChevronLeft className="w-4 h-4" />
            </Link>
          </div>

          {/* Category Cards Grid */}
          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {departments.filter(d => d.is_active).slice(0, 6).map((cat) => {
              const IconComp = getDepartmentIcon(cat.slug, cat.name)
              const isActive = selectedCategory === cat.slug

              return (
                <div
                  key={cat.id || cat.slug}
                  onClick={() => {
                    handleCategorySelect(cat.slug)
                    const el = document.getElementById('advanced-filter')
                    if (el) el.scrollIntoView({ behavior: 'smooth' })
                  }}
                  className={`p-5 rounded-2xl cursor-pointer transition-all duration-300 border flex flex-col justify-between group ${
                    isActive
                      ? 'bg-[var(--card-bg)] border-[var(--accent-color)] shadow-lg scale-[1.02]'
                      : 'bg-[var(--card-bg)] hover:bg-[var(--card-inner-bg)] border-[var(--border-color)] hover:border-[var(--primary-color)]/60 hover:-translate-y-1'
                  }`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[var(--primary-color)] to-[var(--accent-color)] flex items-center justify-center text-white shadow-md">
                      <IconComp className="w-6 h-6" />
                    </div>
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[var(--card-inner-bg)] border border-[var(--border-color)] text-[var(--text-secondary)]">
                      {cat.badge || 'مسار معتمد'}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="font-black text-base text-[var(--text-color)] group-hover:text-[var(--primary-color)] transition-colors">
                      {cat.name}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed">
                      {cat.description || 'شروحات وتدريبات احترافية مع كبار الخبراء والمعلمين.'}
                    </p>
                  </div>

                  <div className="pt-4 flex items-center justify-between border-t border-[var(--border-color)] mt-3 text-xs font-bold text-[var(--accent-color)]">
                    <span>استكشف المسار</span>
                    <ChevronLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                  </div>
                </div>
              )
            })}
          </div>

        </div>
      </section>

      {/* =========================================================================
          3. HOW IT WORKS: "إزاي خطوتك بتشتغل؟" (5 Numbered Cards)
         ========================================================================= */}
      <section className="max-w-[1180px] mx-auto px-6 relative z-10">
        
        {/* Section Header */}
        <div className="text-center space-y-2 mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--card-bg)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-secondary)]">
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-color)]" />
            <span>بساطة وسرعة</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-black text-[var(--text-color)]">
            إزاي خطوتك بتشتغل؟
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-lg mx-auto">
            ٥ خطوات بسيطة وسريعة تبدأ بيها وتضمن تفوقك الدراسي والمهني بدون أي تعقيد
          </p>
        </div>

        {/* 5 Step Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          
          {/* Step 1 */}
          <div className="p-5 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] hover:border-[var(--primary-color)]/40 transition-all flex flex-col justify-between space-y-3 group shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[var(--primary-color)] to-[var(--primary-dark)] flex items-center justify-center font-black text-base text-white shadow-md">
              {toArabicNumerals(1)}
            </div>
            <div>
              <h3 className="font-black text-sm text-[var(--text-color)] group-hover:text-[var(--primary-color)] transition-colors mb-1">
                اختار مجالك أو صفك
              </h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                حدد سنتك الدراسية أو تخصصك البرمجي/المهني من القائمة بسهولة.
              </p>
            </div>
          </div>

          {/* Step 2 */}
          <div className="p-5 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] hover:border-[var(--primary-color)]/40 transition-all flex flex-col justify-between space-y-3 group shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[var(--primary-dark)] to-[var(--primary-color)] flex items-center justify-center font-black text-base text-white shadow-md">
              {toArabicNumerals(2)}
            </div>
            <div>
              <h3 className="font-black text-sm text-[var(--text-color)] group-hover:text-[var(--primary-color)] transition-colors mb-1">
                تصفح المعلمين والكورسات
              </h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                اطلع على أفضل المدرسين والخبراء وتفاصيل المحاضرات والجدول.
              </p>
            </div>
          </div>

          {/* Step 3 */}
          <div className="p-5 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] hover:border-[var(--primary-color)]/40 transition-all flex flex-col justify-between space-y-3 group shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#ff8a5c] to-[#e0582e] flex items-center justify-center font-black text-base text-white shadow-md">
              {toArabicNumerals(3)}
            </div>
            <div>
              <h3 className="font-black text-sm text-[var(--text-color)] group-hover:text-[var(--primary-color)] transition-colors mb-1">
                اشترك من محفظتك
              </h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                اشحن محفظتك بأكواد الشحن السريعة واشترك فوراً بدون انتظار.
              </p>
            </div>
          </div>

          {/* Step 4 */}
          <div className="p-5 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] hover:border-[var(--primary-color)]/40 transition-all flex flex-col justify-between space-y-3 group shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#3ddc97] to-[#1cb070] flex items-center justify-center font-black text-base text-white shadow-md">
              {toArabicNumerals(4)}
            </div>
            <div>
              <h3 className="font-black text-sm text-[var(--text-color)] group-hover:text-[var(--primary-color)] transition-colors mb-1">
                ذاكر وامتحن أسبوعيًا
              </h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                شاهد الفيديوهات المشفرة وحل التمارين والاختبارات التفاعلية.
              </p>
            </div>
          </div>

          {/* Step 5 */}
          <div className="p-5 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] hover:border-[var(--primary-color)]/40 transition-all flex flex-col justify-between space-y-3 group shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#40c9ff] to-[#2594cc] flex items-center justify-center font-black text-base text-white shadow-md">
              {toArabicNumerals(5)}
            </div>
            <div>
              <h3 className="font-black text-sm text-[var(--text-color)] group-hover:text-[var(--primary-color)] transition-colors mb-1">
                تابع تقارير مستواك
              </h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                راقب درجاتك ونسبة حضورك وملاحظات المعلم أولاً بأول.
              </p>
            </div>
          </div>

        </div>

      </section>

      {/* =========================================================================
          4. CATEGORY-AWARE DISCOVERY STUDIO (#advanced-filter)
         ========================================================================= */}
      <section id="advanced-filter" className="max-w-[1180px] mx-auto px-6 relative z-10 scroll-mt-24">
        
        <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-[28px] sm:rounded-[32px] p-6 sm:p-8 lg:p-10 shadow-2xl relative overflow-hidden space-y-6">
          
          {/* Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 border-b border-[var(--border-color)] pb-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-[var(--primary-color)]/10 border border-[var(--primary-color)]/20 text-[var(--text-secondary)] text-xs font-bold rounded-full">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                <span>محرك الاكتشاف التفاعلي</span>
              </div>
              <h2 className="text-xl sm:text-3xl font-black text-[var(--text-color)]">استكشف الكورسات والمعلمين حسب المجال</h2>
              <p className="text-xs text-[var(--text-muted)]">حدد المجال والتخصص لمشاهدة المدرسين الشارحين والدروس المتاحة للالتحاق بها</p>
            </div>
            
            {(selectedCategory !== 'all' || selectedGrade || selectedSubject || selectedTeacherId) && (
              <button 
                onClick={() => {
                  setSelectedCategory('all')
                  setSelectedGrade('')
                  setSelectedSubject('')
                  setFilteredTeachers([])
                  setSelectedTeacherId('')
                  setFilterResults([])
                  setSubjects([])
                }}
                className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-400 text-xs font-bold rounded-xl transition-all cursor-pointer shrink-0 flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>إعادة ضبط الفلاتر</span>
              </button>
            )}
          </div>

          {/* Step 1: Category Chips */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[var(--primary-color)] text-white text-[10px] flex items-center justify-center font-black">١</span>
              <span>اختر المجال التعليمي:</span>
            </label>
            
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handleCategorySelect('all')}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  selectedCategory === 'all'
                    ? 'bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white border-transparent shadow-md'
                    : 'bg-[var(--card-inner-bg)] hover:bg-[var(--card-bg)] border-[var(--border-color)] text-[var(--text-secondary)] hover:border-[var(--primary-color)]/40'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                <span>جميع المجالات</span>
              </button>

              {departments.filter(d => d.is_active).map((cat) => {
                const isActive = selectedCategory === cat.slug
                const IconComp = getDepartmentIcon(cat.slug, cat.name)
                return (
                  <button
                    key={cat.id || cat.slug}
                    onClick={() => handleCategorySelect(cat.slug)}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      isActive
                        ? 'bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white border-transparent shadow-md'
                        : 'bg-[var(--card-inner-bg)] hover:bg-[var(--card-bg)] border-[var(--border-color)] text-[var(--text-secondary)] hover:border-[var(--primary-color)]/40'
                    }`}
                  >
                    <IconComp className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'opacity-80'}`} />
                    <span>{cat.name}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Step 2: Grade Selector (for School Category) */}
          {(selectedCategory === 'all' || selectedCategory === 'school') && (
            <div className="space-y-2.5 pt-2">
              <label className="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[var(--primary-dark)] text-white text-[10px] flex items-center justify-center font-black">٢</span>
                <span>اختر الصف الدراسي (التعليم المدرسي):</span>
              </label>
              
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {grades.filter(g => g.is_active).map((g) => {
                  const isActive = selectedGrade === g.slug
                  return (
                    <button
                      key={g.id || g.slug}
                      onClick={() => fetchSubjectsForGrade(g.slug)}
                      className={`p-3 rounded-xl border text-right transition-all cursor-pointer flex flex-col justify-between min-h-[4.5rem] ${
                        isActive
                          ? 'bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white border-transparent shadow-md scale-[1.02]'
                          : 'bg-[var(--card-inner-bg)] hover:bg-[var(--card-bg)] border-[var(--border-color)] text-[var(--text-secondary)] hover:border-[var(--primary-color)]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        {g.short_code && (
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            isActive ? 'bg-white/20 text-white' : 'bg-[var(--card-bg)] text-[var(--accent-color)] border border-[var(--border-color)]'
                          }`}>
                            {g.short_code}
                          </span>
                        )}
                      </div>
                      <span className={`text-xs font-bold ${isActive ? 'text-white' : 'text-[var(--text-secondary)]'}`}>
                        {g.name}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Step 3: Specialization / Subject Chips */}
          {(selectedGrade || (selectedCategory !== 'all' && selectedCategory !== 'school')) && (
            <div className="space-y-2.5 pt-2">
              <label className="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[var(--accent-color)] text-white text-[10px] flex items-center justify-center font-black">
                  {selectedCategory === 'school' ? '٣' : '٢'}
                </span>
                <span>اختر المادة / التخصص:</span>
              </label>

              {safeSubjects.length === 0 && !filterLoading ? (
                <div className="p-3 bg-[var(--card-inner-bg)] border border-[var(--border-color)] rounded-xl text-xs text-[var(--text-muted)]">
                  جاري تحميل التخصصات المتاحة لهذا المجال...
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {safeSubjects.map((sub) => {
                    const isActive = selectedSubject === sub
                    return (
                      <button
                        key={sub}
                        onClick={() => fetchTeachersForSubject(sub)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          isActive
                            ? 'bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white border-transparent shadow-md'
                            : 'bg-[var(--card-inner-bg)] hover:bg-[var(--card-bg)] border-[var(--border-color)] text-[var(--text-secondary)] hover:border-[var(--primary-color)]/40'
                        }`}
                      >
                        {formatSubjectName(sub) || SUBJECTS_TRANSLATION[sub] || sub}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* Step 4: Teachers Options */}
          {selectedSubject && (
            <div className="space-y-2.5 pt-2">
              <label className="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-500 text-white text-[10px] flex items-center justify-center font-black">
                  {selectedCategory === 'school' ? '٤' : '٣'}
                </span>
                <span>اختر المعلم / الخبير:</span>
              </label>

              {safeFilteredTeachers.length === 0 && !filterLoading ? (
                <div className="p-3 bg-[var(--card-inner-bg)] border border-[var(--border-color)] rounded-xl text-xs text-[var(--text-muted)]">
                  لا يوجد معلمون مسجلون لهذا التخصص حالياً.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {safeFilteredTeachers.map((t) => {
                    const isActive = selectedTeacherId === t.id.toString()
                    return (
                      <button
                        key={t.id}
                        onClick={() => fetchCoursesForTeacher(t.id.toString())}
                        className={`p-3 rounded-xl border text-right transition-all cursor-pointer flex items-center gap-2.5 ${
                          isActive
                            ? 'bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white border-transparent shadow-md'
                            : 'bg-[var(--card-inner-bg)] hover:bg-[var(--card-bg)] border-[var(--border-color)] text-[var(--text-secondary)] hover:border-[var(--primary-color)]/40'
                        }`}
                      >
                        <SafeAvatar
                          src={t.avatar}
                          name={t.name}
                          id={t.id}
                          width={32}
                          height={32}
                          className="w-8 h-8 rounded-full border border-[var(--border-color)]"
                          textClassName="text-xs"
                        />
                        <div className="min-w-0 flex-1">
                          <h4 className={`text-xs font-bold truncate ${isActive ? 'text-white' : 'text-[var(--text-color)]'}`}>{t.name}</h4>
                          <span className={`text-[10px] block truncate ${isActive ? 'text-white/80' : 'text-[var(--text-muted)]'}`}>{formatSubjectName(t.subject, { bio: t.bio })}</span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* Filtering Indicator */}
          {filterLoading && (
            <div className="py-8 flex justify-center items-center gap-3">
              <div className="w-5 h-5 border-2 border-[#6D5DFC] border-t-transparent rounded-full animate-spin"></div>
              <span className="text-xs font-bold text-[var(--text-muted)]">جاري تجميع الكورسات والمحاضرات...</span>
            </div>
          )}

          {/* Filtered Results Grid */}
          {!filterLoading && safeFilterResults.length > 0 && (
            <div className="space-y-4 pt-6 border-t border-[var(--border-color)]">
              <h3 className="text-base font-black flex items-center gap-2 text-[var(--text-color)]">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>الكورسات والمحتوى المتاح ({toArabicNumerals(safeFilterResults.length)}):</span>
              </h3>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {safeFilterResults.map((course) => (
                  <CourseCard
                    key={course.id}
                    id={course.id}
                    title={course.title}
                    description={course.description}
                    coverImage={course.cover_image}
                    price={course.price}
                    subject={course.subject}
                    teacherName={course.teacher?.name || ''}
                    teacherAvatar={course.teacher?.avatar}
                    teacherSlug={(course.teacher as any)?.slug}
                    teacherId={(course.teacher as any)?.id}
                    slug={course.slug}
                    enableDiscount={course.enable_discount === true}
                    discountType={course.discount_type ?? undefined}
                    discountValue={course.discount_value ?? undefined}
                    finalPrice={course.final_price ?? undefined}
                    availability={course.availability}
                    lessonsCount={course.lessons_count}
                    isBundle={course.is_bundle === true || course.is_bundle === 1 || course.is_bundle === '1'}
                    childCourses={course.child_courses}
                    bundleOriginalPrice={course.bundle_original_price}
                    bundleSavings={course.bundle_savings}
                  />
                ))}
              </div>
            </div>
          )}

          {!filterLoading && selectedTeacherId && safeFilterResults.length === 0 && (
            <div className="py-6">
              <EmptyState type="courses" title="لا يوجد كورسات متاحة حالياً" description="هذا المعلم لم يقم بنشر أي كورسات لهذا التخصص حالياً." />
            </div>
          )}

        </div>

      </section>

      {/* =========================================================================
          5. FEATURED COURSES: "كورسات مختارة مخصوص ليك"
         ========================================================================= */}
      <section className="max-w-[1180px] mx-auto px-6 relative z-10">
        
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8 border-b border-[var(--border-color)] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <h2 className="text-xl sm:text-3xl font-black text-[var(--text-color)]">كورسات مختارة مخصوص ليك</h2>
              <span className="px-3 py-0.5 rounded-full bg-[var(--card-bg)] border border-[var(--border-color)] text-xs font-bold text-[var(--accent-color)]">
                {toArabicNumerals(safeFeaturedCourses.length)} كورس
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">اشترك الآن في أحدث الشروحات التعليمية وتابع مع معلمك فوراً</p>
          </div>
          
          <Link 
            to="/courses" 
            className="text-xs font-bold text-[var(--primary-color)] hover:text-[var(--text-color)] flex items-center gap-1.5 border border-[var(--primary-color)]/40 hover:border-[var(--primary-color)] px-4 py-2 rounded-xl transition-all shrink-0"
          >
            <span>استعراض كل الكورسات</span>
            <ChevronLeft className="w-4 h-4" />
          </Link>
        </div>

        {safeFeaturedCourses.length === 0 ? (
          <EmptyState type="courses" title="لا توجد كورسات معروضة حالياً" description="لم يتم نشر أي كورسات في المنصة حتى الآن." />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {safeFeaturedCourses.map((course) => (
              <CourseCard
                key={course.id}
                id={course.id}
                title={course.title}
                description={course.description}
                coverImage={course.cover_image}
                price={course.price}
                subject={course.subject}
                teacherName={course.teacher.name}
                teacherAvatar={course.teacher.avatar}
                teacherSlug={(course.teacher as any)?.slug}
                teacherId={(course.teacher as any)?.id}
                slug={course.slug}
                enableDiscount={course.enable_discount === true}
                discountType={course.discount_type ?? undefined}
                discountValue={course.discount_value ?? undefined}
                finalPrice={course.final_price ?? undefined}
                availability={course.availability}
                lessonsCount={course.lessons_count}
                isBundle={course.is_bundle === true || course.is_bundle === 1 || course.is_bundle === '1'}
                childCourses={course.child_courses}
                bundleOriginalPrice={course.bundle_original_price}
                bundleSavings={course.bundle_savings}
              />
            ))}
          </div>
        )}

      </section>

      {/* =========================================================================
          6. STATS BAND: "أرقامنا بتتكلم!" (3 Cyan Numbers)
         ========================================================================= */}
      <section className="max-w-[1180px] mx-auto px-6 relative z-10">
        <div className="rounded-[28px] sm:rounded-[32px] bg-[var(--card-bg)] border border-[var(--border-color)] p-8 sm:p-12 shadow-2xl relative overflow-hidden">
          
          <div className="absolute -top-24 -left-24 w-72 h-72 bg-[var(--primary-color)]/15 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-col lg:flex-row items-center justify-between gap-8 relative z-10">
            
            <div className="space-y-2 text-center lg:text-right max-w-sm">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--card-inner-bg)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-secondary)]">
                <Sparkles className="w-3.5 h-3.5 text-[#ffd166]" />
                <span>إحصائيات حية</span>
              </div>
              <h2 className="text-2xl sm:text-4xl font-black text-[var(--text-color)]">
                أرقامنا بتتكلم!
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                آلاف الطلاب يثقون في خطوتك يومياً للتفوق المدرسي وتطوير المهارات
              </p>
            </div>

            {/* Stats Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-8 w-full lg:w-auto">
              {/* Stat 1 */}
              <div className="text-center p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)]">
                <div className="text-3xl sm:text-4xl font-black text-[var(--accent-color)] tracking-tight">
                  {loading ? '—' : formatStatCount(stats?.students_count)}
                </div>
                <div className="text-xs font-bold text-[var(--text-secondary)] mt-1">طالب مسجل</div>
                <div className="text-[11px] text-[var(--text-dim)]">يدرس ويتفوق معنا</div>
              </div>

              {/* Stat 2 */}
              <div className="text-center p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)]">
                <div className="text-3xl sm:text-4xl font-black text-[var(--accent-color)] tracking-tight">
                  {loading ? '—' : formatStatCount(stats?.courses_and_lessons_count ?? (Number(stats?.courses_count || 0) + Number(stats?.lessons_count || 0)))}
                </div>
                <div className="text-xs font-bold text-[var(--text-secondary)] mt-1">محاضرة وكورس</div>
                <div className="text-[11px] text-[var(--text-dim)]">شروحات شاملة ومسجلة</div>
              </div>

              {/* Stat 3 */}
              <div className="text-center p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)]">
                <div className="text-3xl sm:text-4xl font-black text-[var(--accent-color)] tracking-tight">
                  {loading ? '—' : formatStatCount(stats?.teachers_count)}
                </div>
                <div className="text-xs font-bold text-[var(--text-secondary)] mt-1">معلم وخبير</div>
                <div className="text-[11px] text-[var(--text-dim)]">نخبة الكوادر التعليمية</div>
              </div>
            </div>

            {/* CTA Button */}
            <div className="shrink-0">
              <Link
                to="/register"
                className="px-6 py-3.5 rounded-xl font-black text-sm text-white bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] hover:brightness-110 shadow-lg shadow-[var(--glow-color)] active:scale-95 transition-all inline-flex items-center gap-2"
              >
                <span>ابدأ دلوقتي مجاناً</span>
                <ChevronLeft className="w-4 h-4" />
              </Link>
            </div>

          </div>
        </div>
      </section>

      {/* =========================================================================
          7. FACULTY SHOWCASE: Teachers Carousel
         ========================================================================= */}
      <section className="max-w-[1180px] mx-auto px-6 relative z-10">
        <TeachersCarousel
          teachers={safePopularTeachers}
          loading={loading}
          title="هيئة التدريس ونخبة الخبراء"
          subtitle="معلمون ومحاضرون معتمدون في مختلف التخصصات لمساعدتك في رحلة التعلم"
          badge="الكادر التعليمي والخبراء"
          showFilters={true}
        />
      </section>

      {/* =========================================================================
          7B. ABOUT KHATWTAK (GEO / Factual Entity Summary)
         ========================================================================= */}
      <section aria-labelledby="about-khatwtak-heading" className="max-w-[1180px] mx-auto px-6 relative z-10">
        <div className="rounded-[28px] bg-[var(--card-bg)] border border-[var(--border-color)] p-6 sm:p-10 shadow-lg space-y-6">
          <div className="space-y-2 max-w-3xl">
            <h2 id="about-khatwtak-heading" className="text-2xl sm:text-3xl font-black text-[var(--text-color)]">
              عن منصة خطوتك (Khatwtak)
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              منصة خطوتك هي منصة تعليمية مصرية أونلاين مخصصة لطلاب المرحلة الإعدادية والثانوية العامة والتعليم الجامعي، بالإضافة إلى المسارات العملية في البرمجة والتصميم والأعمال واللغات.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm text-[var(--text-secondary)]">
            <div className="p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-1.5">
              <h3 className="font-black text-[var(--text-color)]">لمن صُممت المنصة؟</h3>
              <p className="leading-relaxed">
                لطلاب الصفوف الإعدادية والثانوية العامة في مصر الباحثين عن شرح منظم لمواد مثل الرياضيات والفيزياء والكيمياء والعلوم المتكاملة، وللمعلمين الراغبين في إدارة طلابهم أونلاين.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-1.5">
              <h3 className="font-black text-[var(--text-color)]">ماذا تقدم خطوتك؟</h3>
              <p className="leading-relaxed">
                محاضرات فيديو مسجلة بجودة عالية ومحمية عبر Bunny Stream، امتحانات دورية وشهرية بتصحيح فوري، صفحات مستقلة لكل معلم، ونظام محفظة شحن بالأكواد المسبقة الدفع بدون بطاقات بنكية.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-1.5">
              <h3 className="font-black text-[var(--text-color)]">كيف تبدأ الدراسة؟</h3>
              <p className="leading-relaxed">
                أنشئ حساب طالب مجاني خلال دقيقة، تصفح <Link to="/teachers" className="text-[var(--primary-color)] font-bold hover:underline">نخبة المعلمين</Link> و<Link to="/courses" className="text-[var(--primary-color)] font-bold hover:underline">الكورسات المتاحة</Link>، ثم اشحن محفظتك بكود التفعيل وابدأ المذاكرة فوراً.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          8. FAQS ACCORDION
         ========================================================================= */}
      <section className="max-w-[860px] mx-auto px-6 relative z-10">
        
        <div className="text-center space-y-2 mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--card-bg)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-secondary)]">
            <HelpCircle className="w-3.5 h-3.5 text-[var(--accent-color)]" />
            <span>إجابات واضحة</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-[var(--text-color)]">الأسئلة الشائعة والاستفسارات</h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">إجابات توضيحية حول طريقة الشراء والشحن والدراسة بالمنصة</p>
        </div>

        <div className="space-y-3">
          {homeFaqs.map((faq) => (
            <FAQItem
              key={faq.question}
              question={faq.question}
              answer={faq.answer}
            />
          ))}
        </div>

      </section>

      {/* =========================================================================
          9. BOTTOM CALL-TO-ACTION BANNER
         ========================================================================= */}
      <section className="max-w-[1180px] mx-auto px-6 relative z-10">
        
        <div className="rounded-[28px] sm:rounded-[36px] bg-gradient-to-br from-[#241463] via-[#351e82] to-[#4a2ee0] p-8 sm:p-14 text-center space-y-5 relative overflow-hidden shadow-2xl border border-white/15">
          
          <div className="absolute top-0 right-0 w-80 h-80 bg-[#40c9ff]/15 rounded-full blur-3xl pointer-events-none" />

          <h2 className="text-2xl sm:text-4xl lg:text-5xl font-black max-w-2xl mx-auto leading-tight text-white">
            ابدأ رحلتك التعليمية نحو التميز واحتراف المهارات الآن!
          </h2>
          
          <p className="text-xs sm:text-sm text-[#e0e3ff] font-medium max-w-lg mx-auto leading-relaxed">
            سجل حسابك كطالب مجاناً، واشحن محفظتك وابدأ بحضور شروحات المعلمين والخبراء الأفضل في مجالاتهم.
          </p>

          <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
            <Link 
              to="/register" 
              className="px-8 py-3.5 bg-white hover:bg-slate-100 text-[#241463] rounded-2xl font-black shadow-xl text-sm active:scale-95 transition-all inline-flex items-center gap-2 cursor-pointer"
            >
              <Rocket className="w-4 h-4 text-[#6D5DFC]" />
              <span>أنشئ حسابك المجاني اليوم</span>
            </Link>
            <Link
              to="/teacher"
              className="px-7 py-3.5 bg-white/10 hover:bg-white/20 text-white border border-white/25 rounded-2xl font-black text-sm active:scale-95 transition-all inline-flex items-center gap-2 cursor-pointer"
            >
              <GraduationCap className="w-4 h-4 text-[#40c9ff]" />
              <span>بوابة المعلمين</span>
            </Link>
          </div>

        </div>

      </section>

    </div>
  )
}

function FAQItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = React.useState(false)

  return (
    <div className="border border-[var(--border-color)] bg-[var(--card-bg)] rounded-2xl overflow-hidden transition-all duration-300 shadow-sm">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between p-4 sm:p-5 text-right font-bold text-sm sm:text-base cursor-pointer text-[var(--text-color)] hover:text-[var(--primary-color)] transition-colors"
      >
        <span className="font-bold text-sm sm:text-base">{question}</span>
        <ChevronDown className={`w-4 h-4 text-[var(--primary-color)] transition-transform duration-300 shrink-0 ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-[var(--border-color)] bg-[var(--card-inner-bg)]"
          >
            <p className="p-4 sm:p-5 text-xs sm:text-sm text-[var(--text-secondary)] font-medium leading-relaxed">
              {answer}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
