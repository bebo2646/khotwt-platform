import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import API from '../../services/api'
import { BookOpen, Users, Wallet, TrendingUp, Award, ClipboardList, Package, Edit3, Trash2, Check, AlertCircle, BarChart3, CreditCard } from 'lucide-react'
import { formatCurrencyEGP } from '../../utils/formatters'
import { useModalStore } from '../../store/modalStore'
import { useAuthStore } from '../../store/authStore'
import { 
  BarChart, 
  Bar, 
  LineChart, 
  Line, 
  AreaChart, 
  Area, 
  PieChart, 
  Pie, 
  Cell, 
  CartesianGrid, 
  Tooltip as RechartsTooltip, 
  Legend, 
  XAxis, 
  YAxis 
} from 'recharts'
import { SafeResponsiveContainer } from '../../components/ui/SafeResponsiveContainer'

const COLORS = ['#6366F1', '#10B981', '#F59E0B', '#EF4444', '#EC4899', '#8B5CF6']

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload
    return (
      <div className="bg-[var(--card-bg)] border border-[var(--border-color)] p-4 rounded-2xl shadow-xl text-right text-xs space-y-1.5" dir="rtl">
        <p className="font-black text-[var(--text-color)]">الشهر: {label}</p>
        <p className="font-bold text-brand-success">الإيراد: <span className="tabular-money">{formatCurrencyEGP(data.revenue)}</span></p>
        <p className="font-bold text-indigo-400">الاشتراكات: {data.subscriptions} طالب</p>
      </div>
    )
  }
  return null
}

const GrowthTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload
    return (
      <div className="bg-[var(--card-bg)] border border-[var(--border-color)] p-4 rounded-2xl shadow-xl text-right text-xs space-y-1.5" dir="rtl">
        <p className="font-black text-[var(--text-color)]">الشهر: {label}</p>
        <p className="font-bold text-indigo-400">الاشتراكات الجديدة: {data.subscriptions} طالب</p>
        <p className={`font-bold ${data.growth >= 0 ? 'text-brand-success' : 'text-rose-500'}`}>
          معدل النمو: {data.growth >= 0 ? '+' : ''}{data.growth}%
        </p>
      </div>
    )
  }
  return null
}

const PieTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload
    return (
      <div className="bg-[var(--card-bg)] border border-[var(--border-color)] p-4 rounded-2xl shadow-xl text-right text-xs" dir="rtl">
        <p className="font-black text-[var(--text-color)]">{data.name}</p>
        <p className="font-bold text-indigo-400 mt-1">الطلاب المشتركون: {data.value} طالب</p>
      </div>
    )
  }
  return null
}

interface PackageItem {
  id: number
  course_id: number
  title: string
  price: string
  lessons_count?: number
  lessons?: any[]
  enrollments_count?: number
  course?: {
    id: number
    title: string
  }
  description?: string
  cover_image?: string
  package_thumbnail?: string
}

interface DashboardStats {
  courses_count: number
  students_count: number
  active_students_count: number
  free_vs_paid_students?: {
    active_students: number
    paid_students: number
    free_only_students: number
    student_cap: number
  }
  payable_balance?: number
  non_cash_unpayable_earnings?: number
  total_revenue: string
  monthly_revenue: string
  course_sales: string
  exam_sales: string
  total_watch_hours: number
  quizzes_count: number
  average_grade: number
  packages?: PackageItem[]
  enrollments_chart?: { month: string, count: number }[]
  revenue_chart?: { month: string, total: string }[]
  course_performance?: { id: number, title: string, students_count: number, avg_progress: number, is_bundle?: boolean | number | string }[]
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { user, updateUser } = useAuthStore()
  const [subscriptionSummary, setSubscriptionSummary] = React.useState<{ planName?: string; dueFormatted?: string } | null>(null)

  // Redirect to /teacher/subscription ONLY when due_amount > 0 or period expired
  React.useEffect(() => {
    let active = true
    API.get('/teacher/subscription')
      .then((res) => {
        if (!active) return
        const subData = res.data
        const dueAmount = Number(subData?.due_amount ?? 0)
        const isExpired = Boolean(subData?.is_expired)
        if (dueAmount > 0 || isExpired) {
          navigate('/teacher/subscription', { replace: true })
          return
        }
        setSubscriptionSummary({
          planName: subData?.plan?.name,
          dueFormatted: subData?.due_amount_formatted,
        })
      })
      .catch(() => {
        // Non-blocking if subscription endpoint fails temporarily
      })
    return () => {
      active = false
    }
  }, [navigate])
  const [showProfileModal, setShowProfileModal] = React.useState(false)
  const [profileName, setProfileName] = React.useState(user?.name || '')
  const [profilePhone, setProfilePhone] = React.useState(user?.phone || '')
  const [profileExperience, setProfileExperience] = React.useState(user?.experience || '')
  const [profileBio, setProfileBio] = React.useState(user?.bio || '')
  const [profileTeachingMode, setProfileTeachingMode] = React.useState(user?.teaching_mode || 'online')
  const [profileSaving, setProfileSaving] = React.useState(false)

  const [stats, setStats] = React.useState<DashboardStats | null>(null)
  const [loading, setLoading] = React.useState(true)

  // Package editing state
  const [showPackageForm, setShowPackageForm] = React.useState(false)
  const [editPackageMode, setEditPackageMode] = React.useState<PackageItem | null>(null)
  const [packageTitle, setPackageTitle] = React.useState('')
  const [packagePrice, setPackagePrice] = React.useState('')
  const [packageDesc, setPackageDesc] = React.useState('')
  const [packageCoverImage, setPackageCoverImage] = React.useState('')
  const [packageThumbnail, setPackageThumbnail] = React.useState('')
  const [uploadingThumbnail, setUploadingThumbnail] = React.useState(false)
  const [isDragOver, setIsDragOver] = React.useState(false)
  const [selectedLessons, setSelectedLessons] = React.useState<number[]>([])
  const [courseLessons, setCourseLessons] = React.useState<any[]>([])
  const [actionLoading, setActionLoading] = React.useState(false)

  const fetchStats = () => {
    API.get('/teacher/dashboard')
      .then((res) => {
        setStats(res.data)
      })
      .catch((err) => console.error(err))
  }

  const growthRate = React.useMemo(() => {
    if (!stats || !stats.enrollments_chart || stats.enrollments_chart.length < 2) return '0%'
    const len = stats.enrollments_chart.length
    const current = stats.enrollments_chart[len - 1].count
    const previous = stats.enrollments_chart[len - 2].count
    if (previous === 0) return current > 0 ? '+100%' : '0%'
    const pct = ((current - previous) / previous) * 100
    return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`
  }, [stats])

  const getCurrentMonthArabic = () => {
    const months = [
      'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
      'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
    ]
    return months[new Date().getMonth()]
  }

  const getPreviousMonthArabic = () => {
    const months = [
      'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
      'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
    ]
    const d = new Date()
    d.setMonth(d.getMonth() - 1)
    return months[d.getMonth()]
  }

  const mergedChartData = React.useMemo(() => {
    if (!stats) return []
    
    let revs = stats.revenue_chart || []
    let enrolls = stats.enrollments_chart || []
    
    // Support the { labels: [], datasets: [] } API format
    const apiRaw: any = stats
    if (apiRaw.labels && Array.isArray(apiRaw.labels) && apiRaw.datasets && Array.isArray(apiRaw.datasets)) {
      const result = apiRaw.labels.map((label: string, idx: number) => {
        const revenue = apiRaw.datasets[0]?.data?.[idx] ?? 0
        const subscriptions = apiRaw.datasets[1]?.data?.[idx] ?? 0
        return {
          month: label,
          revenue: parseFloat(revenue) || 0,
          subscriptions: parseInt(subscriptions) || 0,
          growth: 0
        }
      })
      
      for (let i = 0; i < result.length; i++) {
        if (i === 0) {
          result[i].growth = 0
        } else {
          const prev = result[i - 1].subscriptions
          const curr = result[i].subscriptions
          if (prev === 0) {
            result[i].growth = curr > 0 ? 100 : 0
          } else {
            result[i].growth = parseFloat((((curr - prev) / prev) * 100).toFixed(1))
          }
        }
      }
      
      if (result.length > 0) {
        return result
      }
    }

    const totalRevVal = parseFloat(stats.total_revenue) || 0
    const totalStudentsVal = stats.students_count || 0
    const hasDataPoints = revs.length > 0 || enrolls.length > 0

    // Fallback: If no data points exist, but totals exist, generate fallback
    if (!hasDataPoints && (totalRevVal > 0 || totalStudentsVal > 0)) {
      const prevMonth = getPreviousMonthArabic()
      const currMonth = getCurrentMonthArabic()
      return [
        {
          month: prevMonth,
          revenue: 0,
          subscriptions: 0,
          growth: 0
        },
        {
          month: currMonth,
          revenue: totalRevVal,
          subscriptions: totalStudentsVal,
          growth: totalStudentsVal > 0 ? 100 : 0
        }
      ]
    }

    const dataMap = new Map<string, { month: string, revenue: number, subscriptions: number, growth: number }>()
    
    revs.forEach(r => {
      dataMap.set(r.month, {
        month: r.month,
        revenue: parseFloat(r.total) || 0,
        subscriptions: 0,
        growth: 0
      })
    })
    
    enrolls.forEach(e => {
      const existing = dataMap.get(e.month)
      if (existing) {
        existing.subscriptions = e.count
      } else {
        dataMap.set(e.month, {
          month: e.month,
          revenue: 0,
          subscriptions: e.count,
          growth: 0
        })
      }
    })
    
    const arr = Array.from(dataMap.values())
    
    for (let i = 0; i < arr.length; i++) {
      if (i === 0) {
        arr[i].growth = 0
      } else {
        const prev = arr[i - 1].subscriptions
        const curr = arr[i].subscriptions
        if (prev === 0) {
          arr[i].growth = curr > 0 ? 100 : 0
        } else {
          arr[i].growth = parseFloat((((curr - prev) / prev) * 100).toFixed(1))
        }
      }
    }
    
    // Prepend previous month if only 1 data point exists to ensure nice chart rendering
    if (arr.length === 1 && (totalRevVal > 0 || totalStudentsVal > 0)) {
      const prevMonth = getPreviousMonthArabic()
      return [
        {
          month: prevMonth,
          revenue: 0,
          subscriptions: 0,
          growth: 0
        },
        arr[0]
      ]
    }
    
    return arr
  }, [stats])

  const pieData = React.useMemo(() => {
    if (!stats || !stats.course_performance) return []
    return stats.course_performance.map(c => ({
      name: c.title,
      value: c.students_count
    }))
  }, [stats])

  const hasEnoughData = mergedChartData.length > 1

  React.useEffect(() => {
    setLoading(true)
    API.get('/teacher/dashboard')
      .then((res) => {
        setStats(res.data)
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false))
  }, [])

  const handleEditPackageClick = async (pkg: PackageItem) => {
    setEditPackageMode(pkg)
    setPackageTitle(pkg.title)
    setPackagePrice(pkg.price)
    setPackageDesc(pkg.description || '')
    setPackageCoverImage(pkg.cover_image || '')
    setPackageThumbnail(pkg.package_thumbnail || '')
    setSelectedLessons(pkg.lessons ? pkg.lessons.map((l: any) => l.id) : [])
    
    try {
      const res = await API.get(`/courses/${pkg.course_id}`)
      const lessons = res.data.units.flatMap((u: any) => u.lessons)
      setCourseLessons(lessons)
      setShowPackageForm(true)
    } catch (err) {
      console.error(err)
      useModalStore.getState().showToast('حدث خطأ أثناء تحميل محاضرات الكورس.', 'error')
    }
  }

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editPackageMode || !packageTitle.trim() || selectedLessons.length === 0) return

    setActionLoading(true)
    try {
      await API.put(`/teacher/packages/${editPackageMode.id}`, {
        title: packageTitle,
        price: packagePrice || '0.00',
        description: packageDesc,
        cover_image: packageCoverImage,
        package_thumbnail: packageThumbnail,
        lesson_ids: selectedLessons,
      })
      useModalStore.getState().showToast('تم تعديل الباقة المجمعة بنجاح.', 'success')
      setShowPackageForm(false)
      setEditPackageMode(null)
      setPackageTitle('')
      setPackagePrice('')
      setPackageDesc('')
      setPackageCoverImage('')
      setPackageThumbnail('')
      fetchStats()
    } catch (err) {
      console.error(err)
      useModalStore.getState().showToast('فشل تعديل الباقة.', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleDeletePackage = (packageId: number) => {
    useModalStore.getState().showConfirm({
      title: 'حذف الباقة المجمعة',
      description: 'هل أنت متأكد من حذف هذه الباقة؟ لن يؤثر حذف الباقة على اشتراكات الطلاب الحالية ولكن لن يتمكن طلاب جدد من الاشتراك بها.',
      confirmText: 'حذف الباقة',
      cancelText: 'إلغاء',
      type: 'delete',
      onConfirm: async () => {
        setLoading(true)
        try {
          await API.delete(`/teacher/packages/${packageId}`)
          fetchStats()
          useModalStore.getState().showToast('تم حذف الباقة بنجاح.', 'success')
        } catch (err) {
          console.error(err)
          useModalStore.getState().showToast('فشل حذف الباقة.', 'error')
        } finally {
          setLoading(false)
        }
      }
    })
  }

  const toggleLessonInPackage = (lessonId: number) => {
    setSelectedLessons((prev) => {
      if (prev.includes(lessonId)) {
        return prev.filter((id) => id !== lessonId)
      } else {
        return [...prev, lessonId]
      }
    })
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 space-y-12 animate-pulse text-right" dir="rtl">
        {/* Header Skeleton */}
        <div className="space-y-2">
          <div className="h-8 bg-slate-800 rounded-lg w-48"></div>
          <div className="h-4 bg-slate-800 rounded-lg w-80"></div>
        </div>

        {/* Stats Grid Skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-6">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="bg-brand-card border border-[var(--border-color)] p-5 rounded-3xl h-28 flex flex-col justify-between">
              <div className="flex justify-between items-center">
                <div className="h-3 bg-slate-800 rounded w-16"></div>
                <div className="w-8 h-8 bg-slate-800 rounded-xl"></div>
              </div>
              <div className="h-6 bg-slate-800 rounded w-24"></div>
            </div>
          ))}
        </div>

        {/* Spacing */}
        <div className="h-px bg-slate-800 my-8"></div>

        {/* Charts Grid Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-brand-card border border-[var(--border-color)] p-6 rounded-3xl h-80 flex flex-col justify-between">
            <div className="h-5 bg-slate-800 rounded w-48 mb-6"></div>
            <div className="flex-1 bg-slate-850 rounded-2xl"></div>
          </div>
          <div className="bg-brand-card border border-[var(--border-color)] p-6 rounded-3xl h-80 flex flex-col justify-between">
            <div className="h-5 bg-slate-800 rounded w-48 mb-6"></div>
            <div className="flex-1 bg-slate-850 rounded-2xl"></div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-12 space-y-12">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-color)] pb-6" dir="rtl">
        <div>
          <h1 className="text-3xl font-black">لوحة التحكم للمعلم</h1>
          <p className="text-sm text-slate-400 font-light mt-1">مرحباً بك مجدداً. تابع مبيعاتك وحضور طلابك في حصصك ومحاضراتك</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/teacher/subscription"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--primary-color)]/15 hover:bg-[var(--primary-color)] text-[var(--primary-color)] hover:text-white border border-[var(--primary-color)]/30 rounded-xl text-xs font-black transition-all duration-200 shadow-sm"
          >
            <CreditCard className="w-4 h-4" />
            <span>
              {subscriptionSummary?.planName ? `اشتراكي (${subscriptionSummary.planName})` : 'إدارة الاشتراك والفواتير'}
            </span>
          </Link>
          <button
            onClick={() => {
              setProfileName(user?.name || '')
              setProfilePhone(user?.phone || '')
              setProfileExperience(user?.experience || '')
              setProfileBio(user?.bio || '')
              setProfileTeachingMode(user?.teaching_mode || 'online')
              setShowProfileModal(true)
            }}
            className="px-5 py-2.5 bg-slate-900/60 hover:bg-slate-900 border border-slate-800 hover:border-brand-primary text-slate-200 hover:text-white rounded-xl text-xs font-black transition-all duration-200 cursor-pointer shadow-sm"
          >
            ⚙️ إعدادات الملف الشخصي
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-6">
          
          {/* Courses */}
          <div className="bg-slate-900/50 backdrop-blur-md border border-slate-800/80 p-5 rounded-3xl space-y-3.5 shadow-sm flex flex-col justify-between hover:border-brand-primary/30 hover:shadow-[0_0_20px_rgba(99,102,241,0.12)] transition-all duration-300">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400 font-semibold">المواد الدراسية</span>
              <div className="p-2 bg-brand-primary/10 text-brand-primary rounded-xl border border-brand-primary/20">
                <BookOpen className="h-4.5 w-4.5" />
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="text-xl font-black text-slate-100">{stats.courses_count}</div>
              <div className="text-[10px] text-slate-500 font-light">كورسات مفعلة بالمنصة</div>
            </div>
          </div>

          {/* Students (Total & Active) */}
          <div className="bg-slate-900/50 backdrop-blur-md border border-slate-800/80 p-5 rounded-3xl space-y-3.5 shadow-sm flex flex-col justify-between hover:border-brand-primary/30 hover:shadow-[0_0_20px_rgba(99,102,241,0.12)] transition-all duration-300">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400 font-semibold">الطلاب (نشط/كلي)</span>
              <div className="p-2 bg-brand-primary/10 text-brand-primary rounded-xl border border-brand-primary/20">
                <Users className="h-4.5 w-4.5" />
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="text-xl font-black text-slate-100">
                <span>{stats.active_students_count}</span>
                <span className="text-xs text-slate-500 font-normal"> / {stats.students_count}</span>
              </div>
              <div className="text-[10px] text-slate-500 font-light">طالب مسجل (النشطين 30 يوم)</div>
              {stats.free_vs_paid_students && (
                <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-bold">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    مدفوع: {stats.free_vs_paid_students.paid_students}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/20">
                    مجاني: {stats.free_vs_paid_students.free_only_students}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Total Rev */}
          <div className="bg-slate-900/50 backdrop-blur-md border border-slate-800/80 p-5 rounded-3xl space-y-3.5 shadow-sm flex flex-col justify-between hover:border-brand-success/30 hover:shadow-[0_0_20px_rgba(16,185,129,0.12)] transition-all duration-300">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400 font-semibold">إجمالي الأرباح</span>
              <div className="p-2 bg-emerald-500/10 text-brand-success rounded-xl border border-emerald-500/20">
                <Wallet className="h-4.5 w-4.5" />
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="text-xl font-black text-brand-success">{parseFloat(stats.total_revenue).toFixed(2)} ج.م</div>
              <div className="text-[10px] text-slate-500 font-light">الأرباح التراكمية بالكامل</div>
            </div>
          </div>

          {/* Course Sales vs Exam Sales */}
          <div className="bg-slate-900/50 backdrop-blur-md border border-slate-800/80 p-5 rounded-3xl space-y-3.5 shadow-sm flex flex-col justify-between hover:border-brand-primary/30 hover:shadow-[0_0_20px_rgba(99,102,241,0.12)] transition-all duration-300">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400 font-semibold">مبيعات الكورسات / الامتحانات</span>
              <div className="p-2 bg-brand-primary/10 text-brand-primary rounded-xl border border-brand-primary/20">
                <TrendingUp className="h-4.5 w-4.5" />
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="text-sm font-bold text-slate-200">
                <div className="text-xs text-slate-400">الكورسات: <span className="font-black text-brand-primary">{parseFloat(stats.course_sales || '0').toFixed(0)}</span></div>
                <div className="text-xs text-slate-400">الامتحانات: <span className="font-black text-amber-500">{parseFloat(stats.exam_sales || '0').toFixed(0)}</span></div>
              </div>
            </div>
          </div>

          {/* Quizzes & Grade */}
          <div className="bg-slate-900/50 backdrop-blur-md border border-slate-800/80 p-5 rounded-3xl space-y-3.5 shadow-sm flex flex-col justify-between hover:border-brand-primary/30 hover:shadow-[0_0_20px_rgba(99,102,241,0.12)] transition-all duration-300">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400 font-semibold">الاختبارات / متوسط الدرجات</span>
              <div className="p-2 bg-brand-primary/10 text-brand-primary rounded-xl border border-brand-primary/20">
                <ClipboardList className="h-4.5 w-4.5" />
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="text-xl font-black text-slate-100">
                <span>{stats.quizzes_count}</span>
                <span className="text-xs text-slate-500 font-normal"> ({stats.average_grade}%)</span>
              </div>
              <div className="text-[10px] text-slate-500 font-light">عدد الاختبارات ومتوسط الحل</div>
            </div>
          </div>

          {/* Watch Statistics */}
          <div className="bg-slate-900/50 backdrop-blur-md border border-slate-800/80 p-5 rounded-3xl space-y-3.5 shadow-sm flex flex-col justify-between hover:border-brand-primary/30 hover:shadow-[0_0_20px_rgba(99,102,241,0.12)] transition-all duration-300">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400 font-semibold">إحصائيات المشاهدة</span>
              <div className="p-2 bg-brand-primary/10 text-brand-primary rounded-xl border border-brand-primary/20">
                <Award className="h-4.5 w-4.5" />
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="text-xl font-black text-slate-100">{stats.total_watch_hours} ساعة</div>
              <div className="text-[10px] text-slate-500 font-light">إجمالي زمن مشاهدة الطلاب للفيديوهات</div>
            </div>
          </div>

        </div>
      )}

      {/* Action links shortcuts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-6">
        
        {/* Card 1 */}
        <Link to="/teacher/courses" className="bg-brand-card border border-[var(--border-color)] hover:border-brand-primary/30 p-8 rounded-3xl space-y-4 shadow-sm flex flex-col justify-between group">
          <div className="space-y-2">
            <h3 className="font-bold text-base group-hover:text-brand-primary transition-colors">إدارة الكورسات ومحاضرات الشرح</h3>
            <p className="text-xs text-slate-400 font-light leading-relaxed">أنشئ مواد جديدة، أضف الوحدات الدراسية، ارفع فيديوهات شرح ومذكرات ملخصة.</p>
          </div>
          <span className="text-xs text-brand-primary font-bold mt-4 flex items-center gap-1">المتابعة والتعديل ←</span>
        </Link>

        {/* Card 2 */}
        <Link to="/teacher/students" className="bg-brand-card border border-[var(--border-color)] hover:border-brand-primary/30 p-8 rounded-3xl space-y-4 shadow-sm flex flex-col justify-between group">
          <div className="space-y-2">
            <h3 className="font-bold text-base group-hover:text-brand-primary transition-colors">قائمة الطلاب ومتابعة تقدمهم</h3>
            <p className="text-xs text-slate-400 font-light leading-relaxed">شاهد إحصائيات ونسبة إتمام المشاهدة بالفيديو لكل طالب ونتائج اختباراتهم الأسبوعية والنهائية.</p>
          </div>
          <span className="text-xs text-brand-primary font-bold mt-4 flex items-center gap-1">عرض الطلاب والتقارير ←</span>
        </Link>

        {/* Card 3 */}
        <Link to="/teacher/exams" className="bg-brand-card border border-[var(--border-color)] hover:border-brand-primary/30 p-8 rounded-3xl space-y-4 shadow-sm flex flex-col justify-between group">
          <div className="space-y-2">
            <h3 className="font-bold text-base group-hover:text-brand-primary transition-colors">إدارة الاختبارات وتصحيح الواجبات يدوياً</h3>
            <p className="text-xs text-slate-400 font-light leading-relaxed">أنشئ اختبارات MCQ، صح وخطأ، أو أسئلة مقالية. تصفح حلول الواجبات ورصد درجاتها وكتابة ملاحظاتك للطلاب.</p>
          </div>
          <span className="text-xs text-brand-primary font-bold mt-4 flex items-center gap-1">تصحيح الامتحانات ←</span>
        </Link>

      </div>

      {/* Statistics Above Charts */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-6 border-t border-[var(--border-color)]">
          {/* Card: Total Revenue */}
          <div className="bg-brand-card border border-[var(--border-color)] p-6 rounded-3xl space-y-4 hover:border-brand-primary/20 transition-all shadow-sm">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400 font-bold">💰 إجمالي الأرباح</span>
              <div className="p-2.5 bg-emerald-500/10 text-brand-success rounded-2xl">
                <Wallet className="h-5 w-5" />
              </div>
            </div>
            <div className="text-2xl font-black text-brand-success">
              {parseFloat(stats.total_revenue).toFixed(2)} ج.م
            </div>
          </div>

          {/* Card: Total Students */}
          <div className="bg-brand-card border border-[var(--border-color)] p-6 rounded-3xl space-y-4 hover:border-brand-primary/20 transition-all shadow-sm">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400 font-bold">👨‍🎓 إجمالي الطلاب</span>
              <div className="p-2.5 bg-indigo-500/10 text-indigo-400 rounded-2xl">
                <Users className="h-5 w-5" />
              </div>
            </div>
            <div className="text-2xl font-black text-indigo-400">
              {stats.students_count} طالب
            </div>
          </div>

          {/* Card: Growth Rate */}
          <div className="bg-brand-card border border-[var(--border-color)] p-6 rounded-3xl space-y-4 hover:border-brand-primary/20 transition-all shadow-sm">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400 font-bold">📈 معدل النمو</span>
              <div className="p-2.5 bg-amber-500/10 text-amber-500 rounded-2xl">
                <TrendingUp className="h-5 w-5" />
              </div>
            </div>
            <div className="text-2xl font-black text-amber-500">
              {growthRate}
            </div>
          </div>

          {/* Card: Total Courses */}
          <div className="bg-brand-card border border-[var(--border-color)] p-6 rounded-3xl space-y-4 hover:border-brand-primary/20 transition-all shadow-sm">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400 font-bold">📚 إجمالي الكورسات</span>
              <div className="p-2.5 bg-rose-500/10 text-rose-400 rounded-2xl">
                <BookOpen className="h-5 w-5" />
              </div>
            </div>
            <div className="text-2xl font-black text-rose-400">
              {stats.courses_count} كورس
            </div>
          </div>
        </div>
      )}

      {/* Suggested Layout for Charts */}
      {stats && (
        <div className="space-y-8 pt-8">
          {!hasEnoughData ? (
            <motion.div 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              className="bg-gradient-to-b from-brand-card/60 to-brand-card/30 border border-[var(--border-color)] min-h-[350px] p-8 text-center rounded-[32px] flex flex-col items-center justify-center space-y-5 shadow-2xl relative overflow-hidden"
            >
              {/* Decorative background glow */}
              <div className="absolute -top-24 -left-24 w-48 h-48 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />
              
              {/* Illustration / Icon Wrapper */}
              <div className="relative flex items-center justify-center w-20 h-20 rounded-2.5xl bg-gradient-to-tr from-indigo-500/10 to-indigo-500/20 text-indigo-400 border border-indigo-500/20 shadow-[0_8px_30px_rgba(99,102,241,0.08)]">
                <BarChart3 className="h-10 w-10 animate-pulse text-indigo-400" />
                <div className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-indigo-500 border-2 border-[var(--bg-color)] flex items-center justify-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                </div>
              </div>

              <div className="space-y-2 max-w-sm">
                <h3 className="text-lg font-black text-[var(--text-color)] tracking-wide">
                  📊 لا توجد بيانات كافية لعرض الإحصائيات
                </h3>
                <p className="text-xs text-[var(--text-secondary)] font-semibold leading-relaxed">
                  سيتم إنشاء الرسوم البيانية تلقائياً بعد وجود بيانات أكثر.
                </p>
              </div>
            </motion.div>
          ) : (
            <>
              {/* Revenue Bar Chart */}
              <div className="bg-brand-card border border-[var(--border-color)] p-6 sm:p-8 rounded-3xl space-y-6 shadow-sm">
                <div className="flex justify-between items-center border-b border-[var(--border-color)] pb-4">
                  <h3 className="font-bold text-base text-slate-200">📊 المبيعات والأرباح الشهرية</h3>
                  <span className="text-xs text-slate-400">الإيراد بالجنيه المصري (EGP)</span>
                </div>
                <div className="w-full">
                  <SafeResponsiveContainer height={320}>
                    <BarChart data={mergedChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#2E333D" vertical={false} />
                      <XAxis dataKey="month" stroke="#94A3B8" fontSize={12} tickLine={false} />
                      <YAxis stroke="#94A3B8" fontSize={12} tickLine={false} />
                      <RechartsTooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.02)' }} />
                      <Legend verticalAlign="top" height={36} align="right" wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
                      <Bar name="صافي الإيراد (ج.م)" dataKey="revenue" fill="#10B981" radius={[8, 8, 0, 0]} maxBarSize={60} animationDuration={1000} />
                    </BarChart>
                  </SafeResponsiveContainer>
                </div>
              </div>

              {/* Student Growth Line Chart */}
              <div className="bg-brand-card border border-[var(--border-color)] p-6 sm:p-8 rounded-3xl space-y-6 shadow-sm">
                <div className="flex justify-between items-center border-b border-[var(--border-color)] pb-4">
                  <h3 className="font-bold text-base text-slate-200">📈 نمو الاشتراكات الطلابية الجديدة</h3>
                  <span className="text-xs text-slate-400">معدل الانضمام الشهري</span>
                </div>
                <div className="w-full">
                  <SafeResponsiveContainer height={320}>
                    <AreaChart data={mergedChartData} margin={{ top: 15, right: 10, left: -10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorGrowth" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#6366F1" stopOpacity={0.3}/>
                          <stop offset="95%" stopColor="#6366F1" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#2E333D" vertical={false} />
                      <XAxis dataKey="month" stroke="#94A3B8" fontSize={12} tickLine={false} />
                      <YAxis stroke="#94A3B8" fontSize={12} tickLine={false} />
                      <RechartsTooltip content={<GrowthTooltip />} />
                      <Legend verticalAlign="top" height={36} align="right" wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
                      <Area name="الاشتراكات الجديدة" type="monotone" dataKey="subscriptions" stroke="#6366F1" strokeWidth={3} dot={{ r: 5, strokeWidth: 2, fill: '#1E293B' }} activeDot={{ r: 7 }} fillOpacity={1} fill="url(#colorGrowth)" animationDuration={1200} />
                    </AreaChart>
                  </SafeResponsiveContainer>
                </div>
              </div>

              {/* Revenue by Course Pie Chart */}
              {pieData.length > 0 && (
                <div className="bg-brand-card border border-[var(--border-color)] p-6 sm:p-8 rounded-3xl space-y-6 shadow-sm">
                  <div className="flex justify-between items-center border-b border-[var(--border-color)] pb-4">
                    <h3 className="font-bold text-base text-slate-200">🍰 توزيع الأرباح حسب الكورس</h3>
                    <span className="text-xs text-slate-400">نسبة المشتركين بالمواد</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                    <div className="w-full">
                      <SafeResponsiveContainer height={288}>
                        <PieChart>
                          <Pie
                            data={pieData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={90}
                            paddingAngle={5}
                            dataKey="value"
                            animationDuration={1500}
                          >
                            {pieData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <RechartsTooltip content={<PieTooltip />} />
                          <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
                        </PieChart>
                      </SafeResponsiveContainer>
                    </div>
                    {/* Course list summary table inside Pie section */}
                    <div className="space-y-3">
                      <h4 className="font-bold text-xs text-slate-400 border-b border-[var(--border-color)] pb-2">جدول التوزيع التفصيلي للكورسات</h4>
                      <div className="divide-y divide-[var(--border-color)] max-h-56 overflow-y-auto pr-1">
                        {stats.course_performance?.map((c, index) => (
                          <div key={c.id} className="py-2.5 flex justify-between items-center text-xs">
                            <div className="flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                              <span className="font-semibold text-slate-350 flex items-center gap-1.5 flex-wrap">
                                <span>{c.title}</span>
                                {(c.is_bundle === true || c.is_bundle === 1 || c.is_bundle === '1') && (
                                  <span className="px-2 py-0.5 bg-brand-primary/15 border border-brand-primary/30 rounded text-[9px] font-bold text-brand-primary shrink-0">
                                    📦 كورس مجمع
                                  </span>
                                )}
                              </span>
                            </div>
                            <span className="font-bold text-slate-200">{c.students_count} مشترك</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Monthly Packages Section */}
      {stats && stats.packages && (
        <div className="space-y-6 pt-12 border-t border-[var(--border-color)]">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Package className="h-5 w-5 text-brand-primary" />
                <span>الباقات المجمعة النشطة (الاشتراكات الشهرية)</span>
              </h2>
              <p className="text-xs text-slate-400 font-light mt-1">تصفح وعدل الباقات الشهرية المفعلة لطلابك بكافة الكورسات</p>
            </div>
            <Link
              to="/teacher/courses"
              className="px-4 py-2 bg-brand-primary hover:bg-brand-primary-hover text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer flex items-center gap-1"
            >
              <span>+ بناء باقة جديدة</span>
            </Link>
          </div>

          {stats.packages.length === 0 ? (
            <div className="bg-brand-card border border-[var(--border-color)] p-12 text-center rounded-3xl text-slate-500 font-light text-sm">
              لا توجد أي باقات مجمعة منشأة حالياً. اذهب لصفحة إدارة الكورسات لبناء أول باقة.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {stats.packages.map((pkg) => (
                <div key={pkg.id} className="bg-brand-card border border-border-color rounded-3xl overflow-hidden hover:border-brand-primary/30 hover:shadow-xl transition-all duration-300 group flex flex-col justify-between shadow-md">
                  {/* Thumbnail area */}
                  <div className="aspect-video bg-brand-surface relative overflow-hidden">
                    <img 
                      src={pkg.package_thumbnail || pkg.cover_image || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=500'} 
                      alt={pkg.title} 
                      className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500" 
                    />
                    <div className="absolute top-3 right-3 px-3 py-1 bg-black/60 text-white rounded-full text-[10px] font-black border border-white/10">
                      باقة مجمعة
                    </div>
                  </div>

                  <div className="p-6 space-y-4 flex-grow flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <h3 className="font-bold text-base text-foreground group-hover:text-brand-primary transition-colors">{pkg.title}</h3>
                          <span className="text-[10px] text-text-secondary font-light block mt-0.5">الكورس: {pkg.course?.title}</span>
                        </div>
                        <span className="text-xs font-bold text-brand-success bg-brand-success/10 px-2 py-1 rounded-lg shrink-0">
                          {pkg.price} ج.م
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[10px] text-text-secondary font-light pt-2">
                        <div>عدد الكورسات: 1</div>
                        <div>عدد المحاضرات: {pkg.lessons?.length || pkg.lessons_count || 0}</div>
                        <div className="col-span-2">عدد المشتركين: {pkg.enrollments_count || 0} طالباً</div>
                      </div>
                    </div>

                    <div className="flex gap-3 pt-4 border-t border-border-color">
                      <button
                        onClick={() => handleEditPackageClick(pkg)}
                        className="flex-1 py-2.5 bg-brand-primary/10 hover:bg-brand-primary text-brand-primary hover:text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1"
                      >
                        <Edit3 className="h-4 w-4" /> <span>تعديل</span>
                      </button>
                      <button
                        onClick={() => handleDeletePackage(pkg.id)}
                        className="flex-1 py-2.5 bg-red-500/10 hover:bg-red-600 text-red-500 hover:text-white border border-red-500/10 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1"
                      >
                        <Trash2 className="h-4 w-4" /> <span>حذف</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Package Edit Form Modal */}
      {showPackageForm && editPackageMode && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="fixed inset-0 bg-transparent" onClick={() => { setShowPackageForm(false); setEditPackageMode(null); }} />
          <div className="relative bg-brand-card border border-[var(--border-color)] rounded-3xl p-8 max-w-lg w-full space-y-6 shadow-2xl overflow-y-auto max-h-[90vh] z-10 text-right">
            <h3 className="text-lg font-black border-b border-[var(--border-color)] pb-3">تعديل الباقة المجمعة</h3>
            
            <form onSubmit={handleSavePackage} className="space-y-4 text-right">
              
              <div className="space-y-1">
                <label className="text-xs font-semibold">عنوان الباقة</label>
                <input
                  type="text"
                  required
                  value={packageTitle}
                  onChange={(e) => setPackageTitle(e.target.value)}
                  placeholder="مثال: باقة محاضرات شهر أكتوبر كيمياء..."
                  className="w-full bg-[rgba(255,255,255,0.02)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">سعر الباقة المجمعة (ج.م)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={packagePrice}
                  onChange={(e) => setPackagePrice(e.target.value)}
                  placeholder="مثال: 80.00"
                  className="w-full bg-[rgba(255,255,255,0.02)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">وصف الباقة المجمعة</label>
                <textarea
                  value={packageDesc}
                  onChange={(e) => setPackageDesc(e.target.value)}
                  placeholder="مثال: تشمل الباقة جميع محاضرات الباب الأول في الكيمياء العضوية..."
                  rows={3}
                  className="w-full bg-[rgba(255,255,255,0.02)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs focus:outline-none resize-none text-right"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">رابط غلاف الباقة (اختياري)</label>
                <input
                  type="text"
                  value={packageCoverImage}
                  onChange={(e) => setPackageCoverImage(e.target.value)}
                  placeholder="رابط الصورة أو اتركها فارغة لاستخدام غلاف الكورس"
                  className="w-full bg-[rgba(255,255,255,0.02)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold block">صورة الباقة المجمعة (تحميل مباشر)</label>
                
                {/* Drag & Drop area */}
                <div 
                  onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={async (e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) {
                      const formData = new FormData();
                      formData.append('file', file);
                      setUploadingThumbnail(true);
                      try {
                        const res = await API.post('/upload', formData, {
                          headers: { 'Content-Type': 'multipart/form-data' },
                        });
                        setPackageThumbnail(res.data.url);
                        useModalStore.getState().showToast('تم رفع صورة الباقة بنجاح.', 'success');
                      } catch (err) {
                        useModalStore.getState().showToast('فشل الرفع.', 'error');
                      } finally {
                        setUploadingThumbnail(false);
                      }
                    }
                  }}
                  className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all ${
                    isDragOver ? 'border-brand-primary bg-brand-primary/5' : 'border-border-color bg-brand-surface/10'
                  }`}
                >
                  {packageThumbnail ? (
                    <div className="space-y-3">
                      <img src={packageThumbnail} alt="Preview" className="h-28 mx-auto rounded-xl object-cover aspect-video border border-border-color" />
                      <button 
                        type="button" 
                        onClick={() => setPackageThumbnail('')}
                        className="px-3 py-1 bg-red-500 hover:bg-red-600 text-white rounded-lg text-[10px] font-black"
                      >
                        إزالة الصورة
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <span className="text-[10px] text-text-secondary block font-bold">اسحب صورة الباقة وأفلتها هنا، أو اضغط على الزر أدناه</span>
                      <label className="inline-block px-4 py-2 bg-brand-primary hover:bg-brand-primary-hover text-white rounded-xl text-xs font-bold cursor-pointer transition-all shadow shadow-brand-primary/10">
                        <span>اختر صورة للباقة</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          className="hidden" 
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const formData = new FormData();
                              formData.append('file', file);
                              setUploadingThumbnail(true);
                              try {
                                const res = await API.post('/upload', formData, {
                                  headers: { 'Content-Type': 'multipart/form-data' },
                                });
                                setPackageThumbnail(res.data.url);
                                useModalStore.getState().showToast('تم رفع صورة الباقة بنجاح.', 'success');
                              } catch (err) {
                                useModalStore.getState().showToast('فشل الرفع.', 'error');
                              } finally {
                                setUploadingThumbnail(false);
                              }
                            }
                          }}
                        />
                      </label>
                      {uploadingThumbnail && (
                        <div className="text-[10px] text-brand-primary animate-pulse font-bold">جاري رفع الصورة...</div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 block">اختر المحاضرات التابعة للباقة:</label>
                
                <div className="space-y-2 border border-[var(--border-color)] p-4 rounded-2xl max-h-40 overflow-y-auto bg-[rgba(0,0,0,0.05)]">
                  {courseLessons.length === 0 ? (
                    <div className="text-center py-4 text-[10px] text-slate-500 font-light">لا توجد محاضرات مضافة بالكورس لتضمينها بالباقة بعد.</div>
                  ) : (
                    courseLessons.map((lesson) => {
                      const isChecked = selectedLessons.includes(lesson.id)
                      return (
                        <button
                          type="button"
                          key={lesson.id}
                          onClick={() => toggleLessonInPackage(lesson.id)}
                          className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-right transition-colors ${
                            isChecked ? 'border-brand-primary bg-brand-primary/5 text-slate-100 font-bold' : 'border-[var(--border-color)] text-slate-400'
                          }`}
                        >
                          <span className="text-xs">{lesson.title}</span>
                          {isChecked && <Check className="h-4 w-4 text-brand-primary" />}
                        </button>
                      )
                    })
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[var(--border-color)]">
                <button type="button" onClick={() => { setShowPackageForm(false); setEditPackageMode(null); }} className="px-4 py-2.5 bg-[rgba(255,255,255,0.02)] border border-[var(--border-color)] text-xs rounded-xl">إلغاء</button>
                <button type="submit" disabled={actionLoading} className="px-5 py-2.5 bg-brand-primary text-white text-xs font-bold rounded-xl">
                  {actionLoading ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* Profile Edit Modal */}
      <AnimatePresence>
        {showProfileModal && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowProfileModal(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-fade-in"
            />

            {/* Content */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl overflow-y-auto max-h-[90vh] z-10"
              dir="rtl"
            >
              <div>
                <h3 className="text-lg font-black text-slate-100">تعديل الملف الشخصي</h3>
                <p className="text-xs text-slate-400 font-light mt-1">تحديث بياناتك الشخصية ونظام التدريس الخاص بك والمظهر العام للطلاب</p>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  const trimmedName = profileName.trim()
                  if (!trimmedName || trimmedName.length < 2) {
                    useModalStore.getState().showToast('يرجى إدخال اسمك بالكامل.', 'warning')
                    return
                  }
                  if (/[0-9\u0660-\u0669\u06F0-\u06F9]/.test(trimmedName)) {
                    useModalStore.getState().showToast('اسم المعلم غير صالح: يجب أن يتكون الاسم من أحرف فقط ولا يمكن أن يحتوي على أرقام.', 'error')
                    return
                  }

                  const cleanedPhone = profilePhone.trim().replace(/\s+/g, '')
                  if (cleanedPhone && !/^01[0125][0-9]{8}$/.test(cleanedPhone)) {
                    useModalStore.getState().showToast('رقم الهاتف غير صحيح: يجب إدخال رقم هاتف مصري صالح مكون من 11 رقماً (مثال: 01012345678).', 'error')
                    return
                  }

                  setProfileSaving(true)
                  try {
                    const res = await API.post('/teacher/profile/update', {
                      name: trimmedName,
                      phone: cleanedPhone || undefined,
                      experience: profileExperience,
                      bio: profileBio,
                      teaching_mode: profileTeachingMode
                    })
                    updateUser(res.data.user)
                    useModalStore.getState().showToast('تم تحديث الملف الشخصي بنجاح.', 'success')
                    setShowProfileModal(false)
                  } catch (err: any) {
                    console.error(err)
                    const errMsg = err.response?.data?.errors 
                      ? Object.values(err.response.data.errors).flat().join('\n')
                      : (err.response?.data?.message || 'حدث خطأ أثناء تحديث البيانات.')
                    useModalStore.getState().showToast(errMsg, 'error')
                  } finally {
                    setProfileSaving(false)
                  }
                }}
                className="space-y-4 text-right"
              >
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">الاسم بالكامل <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full bg-[rgba(255,255,255,0.02)] border border-slate-800 focus:border-brand-primary rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">رقم الهاتف / الواتساب</label>
                  <input
                    type="text"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    placeholder="010XXXXXXXX"
                    dir="ltr"
                    className="w-full bg-[rgba(255,255,255,0.02)] border border-slate-800 focus:border-brand-primary rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none text-left"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">نظام التدريس</label>
                  <select
                    value={profileTeachingMode}
                    onChange={(e) => setProfileTeachingMode(e.target.value as 'online' | 'center' | 'both')}
                    className="w-full bg-[rgba(255,255,255,0.02)] border border-slate-800 focus:border-brand-primary rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none"
                  >
                    <option value="online">أونلاين فقط</option>
                    <option value="center">سنتر فقط</option>
                    <option value="both">أونلاين + سنتر</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">الخبرة وسنوات التدريس</label>
                  <input
                    type="text"
                    required
                    value={profileExperience}
                    onChange={(e) => setProfileExperience(e.target.value)}
                    className="w-full bg-[rgba(255,255,255,0.02)] border border-slate-800 focus:border-brand-primary rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">النبذة التعريفية للملف (Bio)</label>
                  <textarea
                    rows={3}
                    value={profileBio}
                    onChange={(e) => setProfileBio(e.target.value)}
                    className="w-full bg-[rgba(255,255,255,0.02)] border border-slate-800 focus:border-brand-primary rounded-xl p-4 text-xs text-slate-200 focus:outline-none"
                  />
                </div>

                <div className="flex gap-3 pt-4 justify-end">
                  <button
                    type="button"
                    onClick={() => setShowProfileModal(false)}
                    className="px-5 py-2.5 border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-xs font-black rounded-xl cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="px-5 py-2.5 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black rounded-xl cursor-pointer flex items-center gap-2"
                  >
                    {profileSaving && <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-white"></div>}
                    حفظ التغييرات
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  )
}
