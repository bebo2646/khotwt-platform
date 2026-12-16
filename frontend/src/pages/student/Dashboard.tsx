import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { checkExamAvailability } from '../../utils/exam'
import { motion, AnimatePresence } from 'framer-motion'
import API from '../../services/api'
import { formatWatchedTimeArabic } from '../../utils/video'
import { formatCurrencyEGP, formatGradeName, formatSubjectName, normalizeStageName } from '../../utils/formatters'
import {
  BookOpen,
  Wallet,
  Sparkles,
  GraduationCap,
  Play,
  Video,
  Clock,
  Award,
  Percent,
  TrendingUp,
  ChevronLeft,
  Package,
  ClipboardList,
  Edit3,
  CheckCircle2,
  X,
  Loader2,
  Lock,
  HelpCircle,
} from 'lucide-react'
import CourseCard from '../../components/ui/CourseCard'
import PackageCard from '../../components/ui/PackageCard'
import { useAuthStore } from '../../store/authStore'
import { useTaxonomyStore } from '../../store/taxonomyStore'
import { useModalStore } from '../../store/modalStore'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { DashboardSkeleton } from '../../components/ui/Skeleton'
import { SafeCourseCover } from '../../components/ui/MediaPlaceholders'

interface CourseProgress {
  id: number
  title: string
  cover_image: string
  subject: string
  grade: string
  teacher: {
    name: string
    avatar?: string
  }
  progress_percentage: number
  watched_seconds?: number
  total_duration_seconds?: number
  description?: string
  purchase_type?: string
  package_id?: number | null
  lesson_id?: number | null
}

interface DashboardData {
  wallet_balance: string
  courses: CourseProgress[]
  last_watched?:
    | Array<{
        course_id: number
        course_title: string
        course_cover?: string | null
        video_id: number
        video_title: string
        watched_seconds: number
        duration_seconds: number
        progress_percentage: number
        lesson_id: number
        package_id?: number | null
        purchase_type: string
        teacher_name: string
      }>
    | {
        course_id: number
        course_title: string
        course_cover?: string | null
        video_id: number
        video_title: string
        watched_seconds: number
        duration_seconds: number
        progress_percentage: number
        lesson_id: number
        package_id?: number | null
        purchase_type: string
        teacher_name: string
      }
    | null
  overall_progress_percentage: number
  stats: {
    enrolled_courses_count: number
    completed_lectures_count: number
    exams_solved_count: number
    average_score: number
  }
  upcoming_exams: Array<{
    id: number
    title: string
    type: 'quiz' | 'homework' | 'monthly_exam'
    time_limit_minutes: number
    max_score: number
    lesson: {
      title: string
      unit: {
        course: {
          title: string
        }
      }
    }
  }>
  exam_history: Array<{
    id: number
    exam_title: string
    course_title: string
    score: number | null
    max_score: number
    percentage: number | null
    submitted_at: string
  }>
  homework_history: Array<{
    id: number
    exam_title: string
    course_title: string
    score: number | null
    max_score: number
    percentage: number | null
    submitted_at: string
  }>
  watch_history: Array<{
    id: number
    video_title: string
    course_title: string
    views_count: number
    watched_percentage: number
    updated_at: string
  }>
}

interface StageCourse {
  id: number
  title: string
  slug?: string
  description?: string
  cover_image: string
  price: string
  subject: string
  lessons_count: number
  enable_discount?: boolean
  discount_type?: 'percentage' | 'fixed' | null
  discount_value?: number | null
  final_price?: number | null
  teacher: {
    id: number
    name: string
    avatar?: string
    slug?: string
  }
  grade?: string
  availability?: 'online' | 'center' | 'both'
  is_bundle?: boolean | number | string
  child_courses?: Array<{ id: number; title: string; price?: number | string; final_price?: number | string }>
  bundle_original_price?: number | string | null
  bundle_savings?: number | string | null
}

interface StagePackage {
  id: number
  title: string
  description?: string
  price: string | number
  discount?: string | number
  original_lessons_total?: string | number
  lessons_count: number
  course_id: number
  course_title: string
  course_subject: string
  grade?: string
  teacher_name: string
  teacher_avatar?: string | null
  package_thumbnail?: string | null
  cover_image?: string | null
}

interface StageMonthlyExam {
  id: number
  title: string
  description?: string | null
  month?: string | null
  grade?: string | null
  subject?: string | null
  time_limit_minutes?: number | null
  max_score?: number | null
  price: number | string
  is_paid: boolean
  questions_count: number
  is_purchased: boolean
  teacher?: {
    id: number
    name: string
    avatar?: string | null
  } | null
}

interface StageFeedResponse {
  stage_missing: boolean
  courses: StageCourse[]
  packages: StagePackage[]
  monthly_exams: StageMonthlyExam[]
  profile_info?: {
    has_grade: boolean
    grade_key?: string | null
    grade_name?: string
    stage_name?: string
    is_university?: boolean
    sector?: 'school' | 'university'
  }
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08 },
  },
}

const cardItemVariants = {
  hidden: { y: 20, opacity: 0 },
  visible: {
    y: 0,
    opacity: 1,
    transition: { type: 'spring' as const, stiffness: 80, damping: 15 },
  },
}

export default function StudentDashboard() {
  const { user, updateUser } = useAuthStore()
  const { stages, grades, fetchTaxonomy, getGradeName } = useTaxonomyStore()
  const { showToast } = useModalStore()
  const { submitting: savingStage, run: runSaveStage } = useSubmitGuard({ keyPrefix: 'student_stage' })
  const navigate = useNavigate()

  const [dbData, setDbData] = React.useState<DashboardData | null>(null)
  const [stageFeed, setStageFeed] = React.useState<StageFeedResponse>({
    stage_missing: false,
    courses: [],
    packages: [],
    monthly_exams: [],
  })
  const [activeTab, setActiveTab] = React.useState<
    'courses' | 'recent_watched' | 'upcoming_exams' | 'exam_history' | 'homework_history'
  >('courses')
  const [loading, setLoading] = React.useState(true)
  const [stageLoading, setStageLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  // Stage picker state (used both in modal and inline when stage is missing)
  const [stageModalOpen, setStageModalOpen] = React.useState(false)
  const [selectedStageId, setSelectedStageId] = React.useState<number | ''>('')
  const [selectedGradeSlug, setSelectedGradeSlug] = React.useState<string>('')
  const [stageModalError, setStageModalError] = React.useState<string | null>(null)

  const fetchData = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    fetchTaxonomy()
    try {
      const [dbRes, feedRes] = await Promise.all([
        API.get('/student/dashboard'),
        API.get('/student/recommended-courses'),
      ])
      setDbData(dbRes.data)
      setStageFeed({
        stage_missing: Boolean(feedRes.data?.stage_missing),
        courses: Array.isArray(feedRes.data?.courses) ? feedRes.data.courses : [],
        packages: Array.isArray(feedRes.data?.packages) ? feedRes.data.packages : [],
        monthly_exams: Array.isArray(feedRes.data?.monthly_exams) ? feedRes.data.monthly_exams : [],
        profile_info: feedRes.data?.profile_info,
      })
    } catch (err: any) {
      console.error('Error loading student home page:', err)
      setError(
        err.response?.data?.message ||
          err.message ||
          'فشل الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت أو تحديث الصفحة.'
      )
    } finally {
      setLoading(false)
    }
  }, [fetchTaxonomy])

  React.useEffect(() => {
    fetchData()
  }, [fetchData])

  const activeStages = React.useMemo(
    () => (stages || []).filter((s) => s.is_active).sort((a, b) => (a.order || 0) - (b.order || 0)),
    [stages]
  )

  const activeGrades = React.useMemo(
    () => (grades || []).filter((g) => g.is_active).sort((a, b) => (a.order || 0) - (b.order || 0)),
    [grades]
  )

  // Current persisted grade/stage from server or auth store
  const currentGradeKey = stageFeed.profile_info?.grade_key || user?.grades?.[0] || ''

  // Initialize picker ONLY when taxonomy finishes loading and picker has no stage yet
  // (NEVER include selectedStageId in deps that reset back to currentGradeKey!)
  const initializedRef = React.useRef(false)
  React.useEffect(() => {
    if (initializedRef.current || activeStages.length === 0) return
    if (currentGradeKey) {
      const matched = activeGrades.find((g) => g.slug === currentGradeKey)
      if (matched) {
        setSelectedStageId(matched.stage_id)
        setSelectedGradeSlug(matched.slug)
        initializedRef.current = true
        return
      }
    }
    setSelectedStageId(activeStages[0].id)
    setSelectedGradeSlug('')
    initializedRef.current = true
  }, [currentGradeKey, activeGrades, activeStages])

  const openStageModal = React.useCallback(() => {
    setStageModalError(null)
    if (currentGradeKey) {
      const matched = activeGrades.find((g) => g.slug === currentGradeKey)
      if (matched) {
        setSelectedStageId(matched.stage_id)
        setSelectedGradeSlug(matched.slug)
      } else {
        setSelectedStageId(activeStages[0]?.id ?? '')
        setSelectedGradeSlug(currentGradeKey)
      }
    } else {
      setSelectedStageId(activeStages[0]?.id ?? '')
      setSelectedGradeSlug('')
    }
    setStageModalOpen(true)
  }, [currentGradeKey, activeGrades, activeStages])

  const handleSelectStage = React.useCallback((stageId: number) => {
    setStageModalError(null)
    setSelectedStageId((prevStageId) => {
      if (prevStageId !== stageId) {
        // Switching stage MUST clear previously selected grade so user picks a grade of the NEW stage
        setSelectedGradeSlug('')
      }
      return stageId
    })
  }, [])

  // Strict filtering: show ONLY grades belonging to selectedStageId (never fall back to other stages!)
  const gradesInSelectedStage = React.useMemo(() => {
    if (selectedStageId === '') return []
    return activeGrades.filter((g) => g.stage_id === selectedStageId)
  }, [activeGrades, selectedStageId])

  const selectedStageObj = React.useMemo(
    () => activeStages.find((s) => s.id === selectedStageId) || null,
    [activeStages, selectedStageId]
  )

  const selectedGradeBelongsToStage = React.useMemo(() => {
    if (!selectedGradeSlug || selectedStageId === '') return false
    return gradesInSelectedStage.some((g) => g.slug === selectedGradeSlug)
  }, [gradesInSelectedStage, selectedGradeSlug, selectedStageId])

  const handleSaveStage = async (gradeToSave?: string) => {
    const targetGrade = (gradeToSave || selectedGradeSlug || '').trim()
    if (selectedStageId === '' || !selectedStageObj) {
      setStageModalError('يرجى اختيار المرحلة الدراسية أولاً.')
      return
    }
    if (!targetGrade || !gradesInSelectedStage.some((g) => g.slug === targetGrade)) {
      setStageModalError('يرجى اختيار صف دراسي تابع للمرحلة المختارة قبل الحفظ.')
      return
    }

    setStageModalError(null)
    await runSaveStage(async (idempotencyKey) => {
      try {
        const res = await API.post(
          '/student/profile/stage',
          {
            stage: selectedStageObj.slug,
            stage_id: selectedStageObj.id,
            grade: targetGrade,
          },
          { headers: { 'Idempotency-Key': idempotencyKey } }
        )

        const updatedUser = res.data?.user
        if (updatedUser) {
          updateUser(updatedUser)
        } else {
          updateUser({
            grades: [targetGrade],
            category: selectedStageObj.sector === 'university' ? 'university' : 'school',
          })
        }

        // Optimistically update profile_info immediately so header pill & welcome copy refresh with zero flicker
        if (res.data?.profile_info) {
          setStageFeed((prev) => ({
            ...prev,
            stage_missing: false,
            profile_info: res.data.profile_info,
          }))
        }

        setStageModalOpen(false)
        setStageModalError(null)
        showToast(res.data?.message || 'تم تحديث مرحلتك وصفك الدراسي بنجاح.', 'success')

        // Re-fetch strictly server-filtered stage content AND dashboard stats
        setStageLoading(true)
        try {
          const [feedRes, dashRes] = await Promise.all([
            API.get('/student/recommended-courses'),
            API.get('/student/dashboard'),
          ])
          setStageFeed({
            stage_missing: Boolean(feedRes.data?.stage_missing),
            courses: Array.isArray(feedRes.data?.courses) ? feedRes.data.courses : [],
            packages: Array.isArray(feedRes.data?.packages) ? feedRes.data.packages : [],
            monthly_exams: Array.isArray(feedRes.data?.monthly_exams)
              ? feedRes.data.monthly_exams
              : [],
            profile_info: feedRes.data?.profile_info,
          })
          if (dashRes?.data) {
            setDbData(dashRes.data)
          }
        } finally {
          setStageLoading(false)
        }
      } catch (err: any) {
        console.error('Failed to update student stage:', err)
        const errMsg =
          err.response?.data?.message || 'تعذر حفظ المرحلة الدراسية. يرجى المحاولة مرة أخرى.'
        setStageModalError(errMsg)
        showToast(errMsg, 'error')
      }
    })
  }

  if (loading) {
    return <DashboardSkeleton />
  }

  if (error) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-6 space-y-6">
        <div className="p-4 bg-rose-500/10 text-rose-500 rounded-full">
          <svg className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
        </div>
        <h3 className="text-lg font-black text-[var(--text-color)]">فشل الاتصال بالخادم</h3>
        <p className="text-xs text-[var(--text-secondary)] max-w-sm leading-relaxed">{error}</p>
        <button
          type="button"
          onClick={fetchData}
          className="px-6 py-3 bg-[var(--primary-color)] hover:brightness-110 text-white text-xs font-black rounded-2xl cursor-pointer shadow-lg transition-all"
        >
          إعادة المحاولة
        </button>
      </div>
    )
  }

  const safeCourses = Array.isArray(dbData?.courses) ? dbData.courses : []
  const safeWatchHistory = Array.isArray(dbData?.watch_history) ? dbData.watch_history : []
  const safeUpcomingExams = Array.isArray(dbData?.upcoming_exams) ? dbData.upcoming_exams : []
  const safeExamHistory = Array.isArray(dbData?.exam_history) ? dbData.exam_history : []
  const safeHomeworkHistory = Array.isArray(dbData?.homework_history) ? dbData.homework_history : []

  const stageMissing = stageFeed.stage_missing || !stageFeed.profile_info?.has_grade
  const stageCourses = stageMissing ? [] : stageFeed.courses
  const stagePackages = stageMissing ? [] : stageFeed.packages
  const stageMonthlyExams = stageMissing ? [] : stageFeed.monthly_exams

  const profileInfo = stageFeed.profile_info
  const effectiveGradeName =
    profileInfo?.grade_name ||
    (currentGradeKey ? getGradeName(currentGradeKey) || formatGradeName(currentGradeKey) : '')
  const effectiveStageLabel = [normalizeStageName(profileInfo?.stage_name), effectiveGradeName]
    .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
    .join(' — ')

  const enrolledCourseIds = new Set(safeCourses.map((c) => c.id))
  const lastWatchedList = dbData?.last_watched
    ? (Array.isArray(dbData.last_watched) ? dbData.last_watched : [dbData.last_watched]).filter(
        Boolean
      )
    : []

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="min-h-screen w-full max-w-full overflow-x-clip bg-background py-8 sm:py-10 space-y-12 text-right font-sans"
      dir="rtl"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 min-w-0 box-border">
        {/* ====================================
            1. HERO SECTION + VISIBLE STAGE CHIP
            ==================================== */}
        <div className="relative rounded-3xl overflow-hidden border border-border-color bg-gradient-to-br from-[var(--card-bg)]/90 via-[var(--bg-color)]/95 to-[var(--card-bg)]/90 p-6 sm:p-10 shadow-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-6 sm:gap-8 min-w-0">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(109,93,252,0.14),transparent_45%)] pointer-events-none" />

          <div className="space-y-4 max-w-xl relative z-10 min-w-0 w-full">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--primary-color)]/10 border border-[var(--primary-color)]/25 text-xs text-[var(--primary-color)] font-black">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>خطوتك هي أول خطوة في طريق النجاح</span>
              </span>

              {/* Visible Current Stage Chip with quick change action */}
              <button
                type="button"
                onClick={openStageModal}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-black border transition-all cursor-pointer max-w-full ${
                  stageMissing
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
                    : 'bg-[var(--card-inner-bg)] border-[var(--primary-color)]/40 text-[var(--text-color)] hover:border-[var(--primary-color)]'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5 text-[var(--accent-color)] shrink-0" />
                <span className="truncate">
                  {stageMissing
                    ? 'لم يتم تحديد مرحلتك الدراسية بعد'
                    : `مرحلتك: ${effectiveStageLabel || effectiveGradeName}`}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[var(--primary-color)] shrink-0 border-r border-[var(--border-color)] pr-2">
                  <Edit3 className="w-3 h-3" />
                  <span>{stageMissing ? 'تحديد الآن' : 'تغيير'}</span>
                </span>
              </button>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black text-foreground leading-tight tracking-normal break-words">
              مرحباً بك مجدداً، يا{' '}
              <span className="text-[var(--primary-color)]">{user?.name || 'طالبنا العزيز'}</span>
            </h1>

            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {stageMissing
                ? 'حدّد مرحلتك وصفك الدراسي لنعرض لك الكورسات والباقات والامتحانات الشهرية المخصصة لصفك فقط.'
                : `تم تخصيص هذه الصفحة لتعرض لك فقط الكورسات والباقات والامتحانات الشهرية الخاصة بـ ${effectiveGradeName}.`}
            </p>
          </div>

          {/* Wallet Widget */}
          <div className="relative shrink-0 w-full md:w-72 bg-[var(--card-bg)] border border-[var(--border-color)] p-5 sm:p-6 rounded-3xl shadow-xl space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="p-3 bg-[var(--primary-color)]/15 text-[var(--primary-color)] rounded-2xl border border-[var(--primary-color)]/25 shrink-0">
                <Wallet className="h-5 w-5" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <span className="text-[11px] text-[var(--text-muted)] font-bold block">
                  رصيد محفظتك الحالي
                </span>
                <div className="text-2xl font-black text-[var(--accent-color)] tabular-money">
                  {formatCurrencyEGP(dbData?.wallet_balance ?? 0)}
                </div>
              </div>
            </div>

            <Link
              to="/student/wallet"
              className="w-full block text-center py-3 bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] hover:brightness-110 text-white rounded-2xl text-xs font-black shadow-lg transition-all"
            >
              شحن محفظتك الآن
            </Link>
          </div>
        </div>

        {/* ====================================
            2. STUDENT STATS SECTION
            ==================================== */}
        {dbData && dbData.stats && (
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6"
          >
            <motion.div
              variants={cardItemVariants}
              className="bg-[var(--card-bg)] border border-[var(--border-color)] p-4 sm:p-6 rounded-3xl flex items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <span className="text-[11px] text-[var(--text-muted)] font-bold block">
                  الكورسات المشترك بها
                </span>
                <div className="text-2xl sm:text-3xl font-black text-[var(--text-color)] tabular-money" dir="ltr">
                  {dbData.stats.enrolled_courses_count}
                </div>
              </div>
              <div className="p-3 bg-[var(--primary-color)]/15 text-[var(--primary-color)] rounded-2xl border border-[var(--primary-color)]/20 shrink-0">
                <BookOpen className="h-5 w-5" />
              </div>
            </motion.div>

            <motion.div
              variants={cardItemVariants}
              className="bg-[var(--card-bg)] border border-[var(--border-color)] p-4 sm:p-6 rounded-3xl flex items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <span className="text-[11px] text-[var(--text-muted)] font-bold block">
                  المحاضرات المكتملة
                </span>
                <div className="text-2xl sm:text-3xl font-black text-[var(--text-color)] tabular-money" dir="ltr">
                  {dbData.stats.completed_lectures_count}
                </div>
              </div>
              <div className="p-3 bg-[var(--accent-color)]/15 text-[var(--accent-color)] rounded-2xl border border-[var(--accent-color)]/20 shrink-0">
                <Video className="h-5 w-5" />
              </div>
            </motion.div>

            <motion.div
              variants={cardItemVariants}
              className="bg-[var(--card-bg)] border border-[var(--border-color)] p-4 sm:p-6 rounded-3xl flex items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <span className="text-[11px] text-[var(--text-muted)] font-bold block">
                  الامتحانات المحلولة
                </span>
                <div className="text-2xl sm:text-3xl font-black text-[var(--text-color)] tabular-money" dir="ltr">
                  {dbData.stats.exams_solved_count}
                </div>
              </div>
              <div className="p-3 bg-indigo-500/15 text-indigo-400 rounded-2xl border border-indigo-500/20 shrink-0">
                <Award className="h-5 w-5" />
              </div>
            </motion.div>

            <motion.div
              variants={cardItemVariants}
              className="bg-[var(--card-bg)] border border-[var(--border-color)] p-4 sm:p-6 rounded-3xl flex items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <span className="text-[11px] text-[var(--text-muted)] font-bold block">
                  متوسط الدرجات
                </span>
                <div className="text-2xl sm:text-3xl font-black text-amber-400 tabular-money" dir="ltr">
                  {dbData.stats.average_score}%
                </div>
              </div>
              <div className="p-3 bg-amber-500/15 text-amber-400 rounded-2xl border border-amber-500/20 shrink-0">
                <Percent className="h-5 w-5" />
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* ====================================
            3. CONTINUE LEARNING
            ==================================== */}
        {lastWatchedList.length > 0 && (
          <div className="space-y-5">
            <h2 className="text-lg sm:text-xl font-black text-[var(--text-color)] flex flex-wrap items-center gap-2 border-r-4 border-[var(--primary-color)] pr-3">
              <span>استكمال التعليم</span>
              <span className="text-xs text-[var(--text-muted)] font-medium">
                تابع من حيث توقفت في آخر محاضرة شاهدتها
              </span>
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {lastWatchedList.map((item, idx) => (
                <div
                  key={`${item.course_id}-${item.package_id}-${idx}`}
                  className="group bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl overflow-hidden flex flex-col sm:flex-row hover:border-[var(--primary-color)]/40 shadow-lg transition-all"
                >
                  <div className="sm:w-44 md:w-52 sm:min-h-[156px] aspect-video sm:aspect-auto bg-[var(--card-inner-bg)] relative overflow-hidden shrink-0">
                    <SafeCourseCover
                      src={item.course_cover}
                      title={item.course_title}
                      id={item.course_id}
                      width={480}
                      height={270}
                      className="w-full h-full min-h-[156px]"
                      imgClassName="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4 min-w-0">
                    <div className="space-y-1.5 min-w-0">
                      <span className="text-[11px] text-[var(--primary-color)] font-bold block truncate">
                        مدرس المادة: {item.teacher_name}
                      </span>
                      <h3 className="font-black text-sm text-[var(--text-color)] line-clamp-1">
                        {item.course_title}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] line-clamp-1">
                        {item.video_title}
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex justify-between items-center text-[11px] font-bold text-[var(--text-secondary)]">
                        <span>
                          شاهدت: {formatWatchedTimeArabic(item.watched_seconds)} من{' '}
                          {formatWatchedTimeArabic(item.duration_seconds)}
                        </span>
                        <span className="text-[var(--primary-color)] tabular-money" dir="ltr">
                          {Math.round(item.progress_percentage)}%
                        </span>
                      </div>

                      <div className="w-full bg-[var(--card-inner-bg)] rounded-full h-1.5 overflow-hidden border border-[var(--border-color)]">
                        <div
                          style={{ width: `${Math.min(100, Math.max(0, item.progress_percentage))}%` }}
                          className="bg-gradient-to-r from-[var(--primary-color)] to-[var(--accent-color)] h-full rounded-full transition-all"
                        />
                      </div>

                      <div className="flex justify-end pt-1">
                        <Link
                          to={`/course/${item.course_id}?video_id=${item.video_id}&lesson_id=${item.lesson_id}${
                            item.package_id ? `&package_id=${item.package_id}` : ''
                          }`}
                          className="px-4 py-2 bg-[var(--primary-color)] hover:brightness-110 text-white rounded-xl text-xs font-black transition-all inline-flex items-center gap-1.5"
                        >
                          <span>متابعة المشاهدة</span>
                          <Play className="h-3 w-3 fill-current" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ====================================
            4. STAGE-FILTERED CONTENT (SERVER-FILTERED ONLY)
            ==================================== */}
        {stageMissing ? (
          /* Clear Prompt when Stage is Empty — NEVER silently falls back to showing all courses */
          <div className="rounded-3xl bg-[var(--card-bg)] border-2 border-amber-500/35 p-6 sm:p-10 shadow-xl space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                <GraduationCap className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl sm:text-2xl font-black text-[var(--text-color)]">
                  حدد مرحلتك وصفك الدراسي لعرض المحتوى المناسب لك
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  صفحتك الرئيسية تعرض فقط الكورسات والباقات والامتحانات الشهرية المخصصة لصفك الدراسي.
                  اختر مرحلتك وصفك الآن لتظهر لك فوراً.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-secondary)] block">
                  المرحلة الدراسية
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {activeStages.map((stage) => {
                    const isActive = selectedStageId === stage.id
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        onClick={() => handleSelectStage(stage.id)}
                        className={`px-3 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer text-center ${
                          isActive
                            ? 'bg-[var(--primary-color)] text-white border-transparent shadow-md'
                            : 'bg-[var(--card-inner-bg)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[var(--primary-color)]/40'
                        }`}
                      >
                        {normalizeStageName(stage.name)}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-secondary)] block">
                  الصف / الفرقة الدراسية
                </label>
                {gradesInSelectedStage.length === 0 ? (
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs font-semibold">
                    لا توجد صفوف دراسية متاحة لهذه المرحلة حالياً. يرجى اختيار مرحلة أخرى.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {gradesInSelectedStage.map((grade) => {
                      const isActive = selectedGradeSlug === grade.slug
                      return (
                        <button
                          key={grade.id || grade.slug}
                          type="button"
                          onClick={() => {
                            setStageModalError(null)
                            setSelectedGradeSlug(grade.slug)
                          }}
                          className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            isActive
                              ? 'bg-[var(--accent-color)]/20 text-[var(--accent-color)] border-[var(--accent-color)]'
                              : 'bg-[var(--card-inner-bg)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[var(--primary-color)]/40'
                          }`}
                        >
                          {grade.name}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--border-color)]">
              <button
                type="button"
                disabled={savingStage || !selectedGradeBelongsToStage}
                onClick={() => handleSaveStage()}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] hover:brightness-110 text-white text-xs sm:text-sm font-black shadow-lg transition-all inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingStage ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري الحفظ...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>حفظ المرحلة وعرض المحتوى</span>
                  </>
                )}
              </button>

              <Link
                to="/courses"
                className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--primary-color)] inline-flex items-center gap-1"
              >
                <span>أو تصفح جميع كورسات المنصة</span>
                <ChevronLeft className="w-4 h-4" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-12 relative">
            {stageLoading && (
              <div className="flex items-center justify-center gap-2 py-4 text-xs font-bold text-[var(--primary-color)]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري تحديث المحتوى لمرحلتك الدراسية...</span>
              </div>
            )}

            {/* 4A. COURSES FOR STUDENT'S STAGE */}
            <section className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-r-4 border-[var(--primary-color)] pr-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-black text-[var(--text-color)]">
                      كورسات {effectiveGradeName}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--primary-color)]/15 border border-[var(--primary-color)]/25 text-[var(--primary-color)] text-xs font-black tabular-money" dir="ltr">
                      {stageCourses.length}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    الكورسات المتاحة لمرحلتك الدراسية الحالية فقط
                  </p>
                </div>

                <Link
                  to="/courses"
                  className="text-xs font-bold text-[var(--primary-color)] hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
                >
                  <span>تصفح جميع الكورسات والمراحل</span>
                  <ChevronLeft className="w-4 h-4" />
                </Link>
              </div>

              {stageCourses.length === 0 ? (
                <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-8 text-center space-y-3">
                  <BookOpen className="w-9 h-9 text-[var(--text-muted)] mx-auto" />
                  <p className="text-sm font-black text-[var(--text-color)]">
                    لا توجد كورسات منشورة حالياً لـ {effectiveGradeName}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    يمكنك تغيير مرحلتك من الأعلى أو تصفح جميع كورسات المنصة.
                  </p>
                  <div className="pt-1 flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setStageModalOpen(true)}
                      className="px-4 py-2 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-color)] hover:border-[var(--primary-color)] cursor-pointer"
                    >
                      تغيير المرحلة
                    </button>
                    <Link
                      to="/courses"
                      className="px-4 py-2 rounded-xl bg-[var(--primary-color)] text-white text-xs font-black"
                    >
                      تصفح كل الكورسات
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {stageCourses.map((course) => (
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
                      teacherSlug={course.teacher?.slug}
                      teacherId={course.teacher?.id}
                      slug={course.slug}
                      isSubscribed={enrolledCourseIds.has(course.id)}
                      lessonsCount={course.lessons_count}
                      enableDiscount={course.enable_discount === true}
                      discountType={course.discount_type ?? undefined}
                      discountValue={course.discount_value ?? undefined}
                      finalPrice={course.final_price ?? undefined}
                      grade={course.grade}
                      availability={course.availability}
                      isBundle={
                        course.is_bundle === true ||
                        course.is_bundle === 1 ||
                        course.is_bundle === '1'
                      }
                      childCourses={course.child_courses}
                      bundleOriginalPrice={course.bundle_original_price}
                      bundleSavings={course.bundle_savings}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* 4B. PACKAGES FOR STUDENT'S STAGE */}
            <section className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-r-4 border-[var(--accent-color)] pr-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-black text-[var(--text-color)]">
                      باقات {effectiveGradeName}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-color)]/15 border border-[var(--accent-color)]/25 text-[var(--accent-color)] text-xs font-black tabular-money" dir="ltr">
                      {stagePackages.length}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    الباقات الشهرية والمجمعة المتاحة لصفك الدراسي
                  </p>
                </div>
              </div>

              {stagePackages.length === 0 ? (
                <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-7 text-center space-y-2">
                  <Package className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
                  <p className="text-sm font-bold text-[var(--text-color)]">
                    لا توجد باقات متاحة حالياً لـ {effectiveGradeName}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    عندما يضيف معلمو مرحلتك باقات شهرية ستظهر لك هنا مباشرة.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {stagePackages.map((pkg) => (
                    <PackageCard
                      key={pkg.id}
                      id={pkg.id}
                      title={pkg.title}
                      description={pkg.description}
                      price={pkg.price}
                      discount={pkg.discount}
                      originalLessonsTotal={pkg.original_lessons_total}
                      lessonsCount={pkg.lessons_count}
                      courseId={pkg.course_id}
                      courseTitle={pkg.course_title}
                      courseSubject={pkg.course_subject}
                      teacherName={pkg.teacher_name}
                      teacherAvatar={pkg.teacher_avatar || undefined}
                      packageThumbnail={pkg.package_thumbnail || undefined}
                      coverImage={pkg.cover_image || undefined}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* 4C. MONTHLY EXAMS FOR STUDENT'S STAGE */}
            <section className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-r-4 border-indigo-400 pr-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-black text-[var(--text-color)]">
                      الامتحانات الشهرية لـ {effectiveGradeName}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/25 text-indigo-400 text-xs font-black tabular-money" dir="ltr">
                      {stageMonthlyExams.length}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    الامتحانات الشهرية الشاملة المخصصة لصفك الدراسي
                  </p>
                </div>

                <Link
                  to="/exams"
                  className="text-xs font-bold text-[var(--primary-color)] hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
                >
                  <span>عرض صفحة الامتحانات</span>
                  <ChevronLeft className="w-4 h-4" />
                </Link>
              </div>

              {stageMonthlyExams.length === 0 ? (
                <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-7 text-center space-y-2">
                  <ClipboardList className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
                  <p className="text-sm font-bold text-[var(--text-color)]">
                    لا توجد امتحانات شهرية متاحة حالياً لـ {effectiveGradeName}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    ستظهر هنا جميع الامتحانات الشهرية المنشورة لصفك الدراسي فور إتاحتها.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {stageMonthlyExams.map((exam) => {
                    const isFree = !exam.is_paid || Number(exam.price || 0) <= 0
                    const canStart = isFree || exam.is_purchased
                    return (
                      <div
                        key={exam.id}
                        className="rounded-3xl bg-[var(--card-bg)] border border-[var(--border-color)] hover:border-[var(--primary-color)]/50 p-5 flex flex-col justify-between gap-4 shadow-md transition-all min-w-0"
                      >
                        <div className="space-y-3 min-w-0">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="px-2.5 py-1 rounded-full bg-[var(--primary-color)]/15 text-[var(--primary-color)] text-[11px] font-black">
                              {formatSubjectName(exam.subject) || 'امتحان شهري'}
                            </span>
                            {exam.month && (
                              <span className="text-[11px] font-bold text-[var(--text-muted)]">
                                {exam.month}
                              </span>
                            )}
                          </div>

                          <h3 className="text-base font-black text-[var(--text-color)] leading-snug break-words">
                            {exam.title}
                          </h3>

                          {exam.teacher?.name && (
                            <p className="text-xs font-bold text-[var(--text-secondary)] truncate">
                              المعلم: {exam.teacher.name}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)] font-semibold pt-1">
                            {exam.time_limit_minutes ? (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                                <span dir="ltr">{exam.time_limit_minutes}</span> دقيقة
                              </span>
                            ) : null}
                            <span className="inline-flex items-center gap-1">
                              <HelpCircle className="w-3.5 h-3.5 text-[var(--primary-color)]" />
                              <span dir="ltr">{exam.questions_count}</span> سؤال
                            </span>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-[var(--border-color)] flex items-center justify-between gap-3">
                          <span className="text-sm font-black text-[var(--accent-color)] tabular-money">
                            {isFree ? 'مجاني' : formatCurrencyEGP(exam.price)}
                          </span>

                          {canStart ? (
                            <Link
                              to={`/monthly-exams/${exam.id}/player`}
                              className="px-4 py-2 rounded-xl bg-[var(--primary-color)] hover:brightness-110 text-white text-xs font-black transition-all inline-flex items-center gap-1.5"
                            >
                              <span>ابدأ الامتحان</span>
                              <Play className="w-3 h-3 fill-current" />
                            </Link>
                          ) : (
                            <Link
                              to="/exams"
                              className="px-4 py-2 rounded-xl bg-[var(--card-inner-bg)] hover:bg-[var(--primary-color)] border border-[var(--border-color)] text-[var(--text-color)] hover:text-white text-xs font-black transition-all inline-flex items-center gap-1.5"
                            >
                              <Lock className="w-3 h-3" />
                              <span>اشتراك بالامتحان</span>
                            </Link>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ====================================
            5. TABS & ACTIVITIES LOG
            ==================================== */}
        <div className="space-y-6 bg-[var(--card-bg)] border border-[var(--border-color)] p-5 sm:p-8 rounded-3xl shadow-xl min-w-0">
          <h2 className="text-lg font-black text-[var(--text-color)] flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-[var(--primary-color)] shrink-0" />
            <span>سجلات الأنشطة ومتابعة الامتحانات</span>
          </h2>

          <div className="flex gap-2 border-b border-[var(--border-color)] pb-3 overflow-x-auto scrollbar-thin">
            {[
              { id: 'courses', label: 'كورساتي الحالية', count: dbData?.courses.length || 0 },
              { id: 'recent_watched', label: 'شوهد مؤخراً', count: dbData?.watch_history?.length || 0 },
              { id: 'upcoming_exams', label: 'امتحانات قادمة', count: dbData?.upcoming_exams?.length || 0 },
              { id: 'exam_history', label: 'سجل الاختبارات', count: dbData?.exam_history?.length || 0 },
              { id: 'homework_history', label: 'سجل الواجبات', count: dbData?.homework_history?.length || 0 },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-4 py-2 text-xs font-black transition-all border-b-2 cursor-pointer shrink-0 pb-3 relative ${
                  activeTab === tab.id
                    ? 'text-[var(--primary-color)] border-[var(--primary-color)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-color)]'
                }`}
              >
                <span>
                  {tab.label} (<span dir="ltr" className="inline-block">{tab.count}</span>)
                </span>
              </button>
            ))}
          </div>

          <div className="pt-2 min-h-[140px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
              >
                {activeTab === 'courses' && (
                  <div>
                    {safeCourses.length === 0 ? (
                      <div className="text-center py-10 text-[var(--text-muted)] text-xs">
                        أنت غير مشترك في أي كورسات حالياً.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {safeCourses.map((course) => (
                          <div
                            key={course.id}
                            className="bg-[var(--card-inner-bg)] border border-[var(--border-color)] p-4 rounded-2xl flex items-center justify-between gap-3 hover:border-[var(--primary-color)]/35 transition-all"
                          >
                            <div className="space-y-1 min-w-0">
                              <h4 className="font-black text-xs text-[var(--text-color)] truncate">
                                {course.title}
                              </h4>
                              <span className="text-[11px] text-[var(--text-muted)] block">
                                الإنجاز:{' '}
                                <span dir="ltr" className="inline-block font-bold">
                                  {course.progress_percentage}%
                                </span>
                              </span>
                            </div>
                            <Link
                              to={`/course/${course.id}${
                                course.purchase_type === 'package'
                                  ? `?package_id=${course.package_id}`
                                  : course.purchase_type === 'lesson'
                                    ? `?lesson_id=${course.lesson_id}`
                                    : ''
                              }`}
                              className="p-2.5 bg-[var(--primary-color)]/15 text-[var(--primary-color)] hover:bg-[var(--primary-color)] hover:text-white rounded-xl transition-all shrink-0"
                              aria-label="دخول الكورس"
                            >
                              <Play className="h-4 w-4 fill-current" />
                            </Link>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'recent_watched' && (
                  <div>
                    {safeWatchHistory.length === 0 ? (
                      <div className="text-center py-10 text-[var(--text-muted)] text-xs">
                        لا يوجد محاضرات تمت مشاهدتها بعد.
                      </div>
                    ) : (
                      <>
                        {/* Desktop table */}
                        <div className="hidden md:block overflow-x-auto rounded-2xl border border-[var(--border-color)] bg-[var(--card-inner-bg)]/40">
                          <table className="w-full text-right border-collapse">
                            <thead>
                              <tr className="border-b border-[var(--border-color)] text-[11px] font-bold text-[var(--text-muted)]">
                                <th className="p-4">اسم المحاضرة / الفيديو</th>
                                <th className="p-4">اسم الكورس</th>
                                <th className="p-4 text-center">عدد المشاهدات</th>
                                <th className="p-4 text-center">التقدم</th>
                                <th className="p-4 text-left">آخر مشاهدة</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border-color)] text-xs">
                              {safeWatchHistory.map((progress) => (
                                <tr key={progress.id}>
                                  <td className="p-4 font-black text-[var(--text-color)]">
                                    {progress.video_title}
                                  </td>
                                  <td className="p-4 text-[var(--text-secondary)]">
                                    {progress.course_title}
                                  </td>
                                  <td className="p-4 text-center font-bold text-[var(--primary-color)]">
                                    <span dir="ltr">{progress.views_count}</span> مرات
                                  </td>
                                  <td className="p-4 text-center">
                                    <span className="font-black px-2 py-0.5 rounded-lg bg-[var(--card-bg)] border border-[var(--border-color)]" dir="ltr">
                                      {progress.watched_percentage}%
                                    </span>
                                  </td>
                                  <td className="p-4 text-left text-[var(--text-muted)]">
                                    {new Date(progress.updated_at).toLocaleDateString('ar-EG')}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* Mobile cards */}
                        <div className="md:hidden space-y-3">
                          {safeWatchHistory.map((progress) => (
                            <div
                              key={progress.id}
                              className="p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-2 text-xs"
                            >
                              <div className="font-black text-[var(--text-color)]">
                                {progress.video_title}
                              </div>
                              <div className="text-[var(--text-secondary)]">
                                {progress.course_title}
                              </div>
                              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-color)] text-[11px]">
                                <span className="text-[var(--primary-color)] font-bold">
                                  التقدم: <span dir="ltr">{progress.watched_percentage}%</span>
                                </span>
                                <span className="text-[var(--text-muted)]">
                                  {new Date(progress.updated_at).toLocaleDateString('ar-EG')}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {activeTab === 'upcoming_exams' && (
                  <div>
                    {safeUpcomingExams.length === 0 ? (
                      <div className="text-center py-10 text-[var(--text-muted)] text-xs">
                        رائع! لا يوجد امتحانات معلقة حالياً.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {safeUpcomingExams.map((exam) => (
                          <div
                            key={exam.id}
                            className="bg-[var(--card-inner-bg)] border border-[var(--border-color)] p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4"
                          >
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                                    exam.type === 'homework'
                                      ? 'bg-amber-500/15 text-amber-400 border border-amber-500/25'
                                      : 'bg-[var(--primary-color)]/15 text-[var(--primary-color)] border border-[var(--primary-color)]/25'
                                  }`}
                                >
                                  {exam.type === 'homework'
                                    ? 'واجب منزلي'
                                    : exam.type === 'monthly_exam'
                                      ? 'امتحان شهري'
                                      : 'اختبار تفاعلي'}
                                </span>
                                <span className="text-[11px] text-[var(--text-muted)]">
                                  {exam.lesson?.unit?.course?.title} - {exam.lesson?.title}
                                </span>
                              </div>
                              <h4 className="font-black text-sm text-[var(--text-color)]">
                                {exam.title}
                              </h4>
                              <p className="text-[11px] text-[var(--text-secondary)]">
                                المدة: <span dir="ltr">{exam.time_limit_minutes}</span> دقيقة | الدرجة
                                القصوى: <span dir="ltr">{exam.max_score}</span>
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                checkExamAvailability(exam.id).then((allowed) => {
                                  if (allowed) {
                                    navigate(`/student/exams/${exam.id}`)
                                  }
                                })
                              }}
                              className="px-5 py-2.5 bg-[var(--primary-color)] hover:brightness-110 text-white rounded-xl text-xs font-black transition-all cursor-pointer shrink-0"
                            >
                              ابدأ الحل الآن
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'exam_history' && (
                  <AttemptsList
                    attempts={safeExamHistory}
                    emptyLabel="لا يوجد سجل امتحانات محلولة حتى الآن."
                    titleHeader="اسم الامتحان"
                  />
                )}

                {activeTab === 'homework_history' && (
                  <AttemptsList
                    attempts={safeHomeworkHistory}
                    emptyLabel="لا يوجد واجبات تم تسليمها حتى الآن."
                    titleHeader="اسم الواجب"
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* ====================================
          STAGE CHANGER MODAL
          ==================================== */}
      {stageModalOpen && (
        <div
          className="fixed inset-0 z-[1100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !savingStage && setStageModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-[var(--card-bg)] border border-[var(--border-color)] p-6 shadow-2xl space-y-5 text-right"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-color)] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--primary-color)]/15 text-[var(--primary-color)] flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-[var(--text-color)]">
                    تغيير المرحلة والصف الدراسي
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    سيتم تحديث الكورسات والباقات والامتحانات في الرئيسية فوراً
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={savingStage}
                onClick={() => setStageModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-color)] cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {stageModalError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-bold"
                >
                  {stageModalError}
                </div>
              )}

              <div className="space-y-2">
                <label className="text-xs font-bold text-[var(--text-secondary)] block">
                  ١. اختر المرحلة الدراسية
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {activeStages.map((stage) => {
                    const isActive = selectedStageId === stage.id
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        onClick={() => handleSelectStage(stage.id)}
                        className={`px-3 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer text-center ${
                          isActive
                            ? 'bg-[var(--primary-color)] text-white border-transparent shadow-sm'
                            : 'bg-[var(--card-inner-bg)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[var(--primary-color)]/40'
                        }`}
                      >
                        {normalizeStageName(stage.name)}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-[var(--text-secondary)] block">
                  ٢. اختر الصف / الفرقة الدراسية
                </label>
                {gradesInSelectedStage.length === 0 ? (
                  <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs font-semibold text-center leading-relaxed">
                    لا توجد صفوف دراسية متاحة لهذه المرحلة حالياً. يرجى اختيار مرحلة أخرى أو التواصل مع الإدارة.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                    {gradesInSelectedStage.map((grade) => {
                      const isActive = selectedGradeSlug === grade.slug
                      return (
                        <button
                          key={grade.id || grade.slug}
                          type="button"
                          onClick={() => {
                            setStageModalError(null)
                            setSelectedGradeSlug(grade.slug)
                          }}
                          className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border text-right transition-all cursor-pointer flex items-center justify-between gap-2 ${
                            isActive
                              ? 'bg-[var(--primary-color)]/15 text-[var(--text-color)] border-[var(--primary-color)]'
                              : 'bg-[var(--card-inner-bg)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[var(--primary-color)]/40'
                          }`}
                        >
                          <span>{grade.name}</span>
                          {isActive && <CheckCircle2 className="w-4 h-4 text-[var(--primary-color)] shrink-0" />}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-color)]">
              <button
                type="button"
                disabled={savingStage}
                onClick={() => setStageModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={savingStage || !selectedGradeBelongsToStage}
                onClick={() => handleSaveStage()}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white text-xs font-black shadow-md inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingStage ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>جاري الحفظ...</span>
                  </>
                ) : (
                  <span>حفظ المرحلة</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  )
}

function AttemptsList({
  attempts,
  emptyLabel,
  titleHeader,
}: {
  attempts: Array<{
    id: number
    exam_title: string
    course_title: string
    score: number | null
    max_score: number
    percentage: number | null
    submitted_at: string
  }>
  emptyLabel: string
  titleHeader: string
}) {
  if (attempts.length === 0) {
    return <div className="text-center py-10 text-[var(--text-muted)] text-xs">{emptyLabel}</div>
  }

  return (
    <>
      <div className="hidden md:block overflow-x-auto rounded-2xl border border-[var(--border-color)] bg-[var(--card-inner-bg)]/40">
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-color)] text-[11px] font-bold text-[var(--text-muted)]">
              <th className="p-4">{titleHeader}</th>
              <th className="p-4">الكورس</th>
              <th className="p-4 text-center">الدرجة</th>
              <th className="p-4 text-center">النسبة</th>
              <th className="p-4 text-left">التاريخ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-color)] text-xs">
            {attempts.map((attempt) => (
              <tr key={attempt.id}>
                <td className="p-4 font-black text-[var(--text-color)]">{attempt.exam_title}</td>
                <td className="p-4 text-[var(--text-secondary)]">{attempt.course_title}</td>
                <td className="p-4 text-center font-bold text-[var(--text-color)]">
                  {attempt.score !== null ? (
                    <span dir="ltr">
                      {attempt.score} / {attempt.max_score}
                    </span>
                  ) : (
                    'لم ترصد بعد'
                  )}
                </td>
                <td className="p-4 text-center">
                  {attempt.percentage !== null ? (
                    <span
                      dir="ltr"
                      className={`font-black px-2 py-0.5 rounded-lg text-[11px] inline-block ${
                        attempt.percentage >= 50
                          ? 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/25'
                          : 'text-rose-400 bg-rose-500/10 border border-rose-500/25'
                      }`}
                    >
                      {attempt.percentage}%
                    </span>
                  ) : (
                    <span className="text-[var(--text-muted)]">-</span>
                  )}
                </td>
                <td className="p-4 text-left text-[var(--text-muted)]">
                  {new Date(attempt.submitted_at).toLocaleDateString('ar-EG')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-3">
        {attempts.map((attempt) => (
          <div
            key={attempt.id}
            className="p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-2 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="font-black text-[var(--text-color)]">{attempt.exam_title}</div>
              {attempt.percentage !== null && (
                <span
                  dir="ltr"
                  className={`font-black px-2 py-0.5 rounded-lg text-[11px] shrink-0 ${
                    attempt.percentage >= 50
                      ? 'text-emerald-400 bg-emerald-500/10'
                      : 'text-rose-400 bg-rose-500/10'
                  }`}
                >
                  {attempt.percentage}%
                </span>
              )}
            </div>
            <div className="text-[var(--text-secondary)]">{attempt.course_title}</div>
            <div className="flex items-center justify-between pt-2 border-t border-[var(--border-color)] text-[11px] text-[var(--text-muted)]">
              <span>
                الدرجة:{' '}
                {attempt.score !== null ? (
                  <span dir="ltr" className="font-bold text-[var(--text-color)]">
                    {attempt.score} / {attempt.max_score}
                  </span>
                ) : (
                  'لم ترصد بعد'
                )}
              </span>
              <span>{new Date(attempt.submitted_at).toLocaleDateString('ar-EG')}</span>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
