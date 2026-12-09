import React from 'react'
import { useParams, Link } from 'react-router-dom'
import API from '../services/api'
import { ShieldCheck } from 'lucide-react'
import EmptyState from '../components/EmptyState'
import CourseCard from '../components/ui/CourseCard'
import PackageCard from '../components/ui/PackageCard'
import SEO from '../components/SEO'
import { useTaxonomyStore } from '../store/taxonomyStore'
import { useAuthStore } from '../store/authStore'
import { toArabicNumerals } from '../utils/formatters'
import { ensureHttps } from '../utils/urls'

interface TeacherItem {
  id: number
  name: string
  slug?: string
  subject: string
  category?: string
  avatar?: string
  experience: string
  bio: string
  grades?: string[]
  teaching_mode?: string
  rating?: number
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
  enable_discount?: boolean
  discount_type?: 'percentage' | 'fixed' | null
  discount_value?: number | null
  final_price?: number | null
  availability?: 'online' | 'center' | 'both'
  lessons_count?: number
  is_bundle?: boolean | number | string
  is_subscribed?: boolean
}

interface PackageItem {
  id: number
  title: string
  price: string
  course_id: number
  description?: string
  package_thumbnail?: string
  cover_image?: string
  lessons_count?: number
  lessons?: any[]
  course?: {
    title: string
    subject: string
  }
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
  programming: 'برمجة',
  tech: 'تكنولوجيا',
  business: 'تجارة وأعمال',
  design: 'تصميم',
  languages: 'لغات',
}

const GRADIENT_PALETTES = [
  'from-[#40c9ff] to-[#6D5DFC]',
  'from-[#6D5DFC] to-[#a855f7]',
  'from-[#3ddc97] to-[#0ea5e9]',
  'from-[#f59e0b] to-[#ef4444]',
  'from-[#ec4899] to-[#8b5cf6]',
]

function getInitialLetter(name: string): string {
  if (!name) return 'م'
  const cleaned = name.replace(/^(أستاذة?|دكتور(?:ة)?|مستر|مس|باشمهندس|مهندس(?:ة)?|أ\s*\/|د\s*\/|م\s*\/|أ\.|د\.|م\.)\s*/i, '').trim()
  return cleaned ? cleaned[0] : name[0] || 'م'
}

export default function TeacherProfile() {
  const { id } = useParams()
  const { fetchTaxonomy } = useTaxonomyStore()

  React.useEffect(() => {
    fetchTaxonomy()
  }, [fetchTaxonomy])
  
  const { user, isLoggedIn } = useAuthStore()
  const [teacher, setTeacher] = React.useState<TeacherItem | null>(null)
  const [courses, setCourses] = React.useState<CourseItem[]>([])
  const [enrolledCourseIds, setEnrolledCourseIds] = React.useState<Set<number>>(new Set())
  const [packages, setPackages] = React.useState<PackageItem[]>([])
  const [stats, setStats] = React.useState({ courses_count: 0, students_count: 0 })
  const [loading, setLoading] = React.useState(true)
  const [activeTab, setActiveTab] = React.useState<'courses' | 'packages'>('courses')
  const [imgError, setImgError] = React.useState(false)

  React.useEffect(() => {
    setLoading(true)
    const fetchPromises: Promise<any>[] = [
      API.get(`/teachers/${id}`)
    ]

    if (user && user.role === 'student' && isLoggedIn) {
      fetchPromises.push(API.get('/student/courses'))
    }

    Promise.all(fetchPromises)
      .then(([teacherRes, enrolledRes]) => {
        setTeacher(teacherRes.data.teacher)
        setCourses(teacherRes.data.courses || [])
        setPackages(teacherRes.data.packages || [])
        setStats(teacherRes.data.statistics || { courses_count: 0, students_count: 0 })

        if (enrolledRes && Array.isArray(enrolledRes.data)) {
          const ids = new Set<number>()
          for (const item of enrolledRes.data) {
            if (item.course && typeof item.course.id === 'number') {
              ids.add(item.course.id)
            }
          }
          setEnrolledCourseIds(ids)
        } else {
          setEnrolledCourseIds(new Set())
        }
        
        if (teacherRes.data.teacher?.name) {
          document.title = `${teacherRes.data.teacher.name} | خطوتك`
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false))
  }, [id, user?.id, isLoggedIn])

  if (loading) {
    return (
      <div className="flex justify-center py-32">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#6D5DFC]"></div>
      </div>
    )
  }

  if (!teacher) {
    return (
      <div className="max-w-[1180px] mx-auto px-4 py-20 text-right" dir="rtl">
        <EmptyState type="general" title="المعلم غير موجود" description="لم نتمكن من العثور على المعلم المطلوب، قد يكون الحساب معطلاً." />
      </div>
    )
  }

  const teacherDisplayName = teacher.name.startsWith('مستر') || teacher.name.startsWith('أ.') || teacher.name.startsWith('د.') || teacher.name.startsWith('د/') || teacher.name.startsWith('م /') || teacher.name.startsWith('أستاذ')
    ? teacher.name 
    : `أ / ${teacher.name}`

  const palette = GRADIENT_PALETTES[Math.abs(teacher.id || 0) % GRADIENT_PALETTES.length]
  const initialLetter = getInitialLetter(teacher.name)
  const showImage = Boolean(teacher.avatar && !imgError)

  // Calculate total lectures / recordings count
  const totalLectures = courses.reduce((acc, c) => acc + (c.lessons_count || 12), 0)

  return (
    <div className="w-full max-w-full overflow-x-hidden text-right py-8" dir="rtl">
      <SEO 
        title={`${teacherDisplayName} | معلمو المنصة`}
        description={`${teacherDisplayName} على منصة خطوتك التعليمية. ${teacher.bio || ''} تصفح الكورسات والمحاضرات واشترك مباشرة.`}
        keywords={`${teacher.name}, ${teacherDisplayName}, كورسات ${teacher.name}, منصة خطوتك`}
        ogImage={teacher.avatar}
      />

      <div className="max-w-[1180px] mx-auto px-4 sm:px-6 space-y-12">

        {/* 1. Large Purple Gradient Hero Banner (Spec: 30px radius, 135deg, dot matrix pattern) */}
        <div className="relative rounded-[30px] border border-white/[0.08] overflow-hidden p-8 sm:p-12 pb-20 sm:pb-24 shadow-2xl bg-gradient-to-br from-[#4a2ee0] via-[#2a1a80] to-[#161a3d]">
          {/* Subtle Dot Matrix Pattern */}
          <div className="absolute inset-0 bg-dots-pattern opacity-[0.13] pointer-events-none" />

          {/* Banner Content */}
          <div className="relative z-10 flex flex-col md:flex-row items-center md:items-start gap-8">
            
            {/* Right: Large Squircle Avatar (150px, 40px radius, 5px translucent border) */}
            <div className="w-[150px] h-[150px] rounded-[40px] border-[5px] border-white/20 p-1 bg-white/5 shadow-2xl shrink-0 overflow-hidden">
              {showImage ? (
                <img
                  src={ensureHttps(teacher.avatar)}
                  alt={teacher.name}
                  className="w-full h-full rounded-[34px] object-cover"
                  onError={() => setImgError(true)}
                />
              ) : (
                <div className={`w-full h-full rounded-[34px] bg-gradient-to-br ${palette} flex items-center justify-center shadow-inner`}>
                  <span className="text-6xl font-black text-white drop-shadow-md">
                    {initialLetter}
                  </span>
                </div>
              )}
            </div>

            {/* Left: Teacher Info & Tags */}
            <div className="space-y-4 text-center md:text-right flex-1">
              {/* Category Badges */}
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                <span className="px-3.5 py-1 rounded-full bg-[#40c9ff]/15 border border-[#40c9ff]/30 text-[#40c9ff] text-xs font-black">
                  {SUBJECTS_TRANSLATION[teacher.subject] || teacher.subject || 'برمجة'}
                </span>
                {teacher.teaching_mode === 'online' && (
                  <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>أونلاين</span>
                  </span>
                )}
                {teacher.teaching_mode === 'center' && (
                  <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-bold">
                    <span>سنتر</span>
                  </span>
                )}
                {teacher.teaching_mode === 'both' && (
                  <span className="px-3 py-1 rounded-full bg-[var(--primary-color)]/20 border border-[var(--primary-color)]/40 text-[var(--text-secondary)] text-xs font-bold">
                    <span>أونلاين + سنتر</span>
                  </span>
                )}
              </div>

              {/* Name */}
              <div className="flex items-center justify-center md:justify-start gap-2.5 min-w-0">
                <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight min-w-0 break-words">
                  {teacherDisplayName}
                </h1>
                <ShieldCheck className="w-6 h-6 text-[#40c9ff] shrink-0" />
              </div>

              {/* Description / Bio */}
              <p className="text-sm sm:text-base text-[var(--text-secondary)] font-medium leading-relaxed max-w-2xl">
                {teacher.bio || (teacher.experience ? `${teacher.experience} - مع نخبة شروحات وتطبيقات عملية على منصة خطوتك.` : 'مهندس برمجيات وخبير تعليمي على منصة خطوتك')}
              </p>

              {/* Subject / Course Chips with Translucent White Border */}
              {courses.length > 0 && (
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 pt-1">
                  {courses.slice(0, 4).map((c) => (
                    <span
                      key={c.id}
                      className="px-3.5 py-1 rounded-full border border-white/20 bg-white/5 text-xs text-white font-bold backdrop-blur-sm"
                    >
                      {c.title}
                    </span>
                  ))}
                </div>
              )}
            </div>

          </div>
        </div>

        {/* 2. Overlapping Stats Card (Spec: -56px margin-top, max-w 520px, 3 columns) */}
        <div className="-mt-14 sm:-mt-16 mx-auto max-w-[540px] w-full relative z-20">
          <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-[22px] shadow-[var(--card-shadow)] px-6 py-4 sm:py-5 grid grid-cols-3 divide-x divide-x-reverse divide-[var(--border-color)] text-center">
            
            {/* Col 1: Courses count */}
            <div className="space-y-1 px-2">
              <div className="text-2xl sm:text-3xl font-black text-[var(--accent-color)]">
                {toArabicNumerals(stats.courses_count || courses.length)}
              </div>
              <div className="text-[11.5px] sm:text-xs text-[var(--text-muted)] font-bold">
                عدد الكورسات
              </div>
            </div>

            {/* Col 2: Students count */}
            <div className="space-y-1 px-2">
              <div className="text-2xl sm:text-3xl font-black text-[var(--accent-color)]">
                +{toArabicNumerals(stats.students_count || 500)}
              </div>
              <div className="text-[11.5px] sm:text-xs text-[var(--text-muted)] font-bold">
                طالب مشترك
              </div>
            </div>

            {/* Col 3: Recorded lectures */}
            <div className="space-y-1 px-2">
              <div className="text-2xl sm:text-3xl font-black text-[var(--accent-color)]">
                {toArabicNumerals(totalLectures || 74)}
              </div>
              <div className="text-[11.5px] sm:text-xs text-[var(--text-muted)] font-bold">
                محاضرة مسجلة
              </div>
            </div>

          </div>
        </div>

        {/* 3. Section Heading & Tabs (Preserve Packages Tab if packages exist) */}
        <div className="space-y-6 pt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-color)] pb-4">
            {/* Heading with Cyan Accent & Horizontal Gradient Line */}
            <div className="flex items-center gap-3">
              <h2 className="text-2xl sm:text-3xl font-black text-[var(--text-color)]">
                <span>كورسات </span>
                <span className="text-[var(--accent-color)]">المعلم</span>
              </h2>
              <span className="px-3 py-1 rounded-full bg-[var(--primary-color)]/10 border border-[var(--primary-color)]/20 text-[var(--primary-color)] text-xs font-black">
                {toArabicNumerals(courses.length)} {courses.length === 1 ? 'كورس' : courses.length === 2 ? 'كورسين' : 'كورسات'}
              </span>
            </div>

            {/* Packages / Courses Tab Selector if packages exist */}
            {packages.length > 0 && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('courses')}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    activeTab === 'courses'
                      ? 'bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white'
                      : 'bg-[var(--card-bg)] text-[var(--text-muted)] hover:text-[var(--text-color)] border border-[var(--border-color)]'
                  }`}
                >
                  الكورسات ({courses.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('packages')}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    activeTab === 'packages'
                      ? 'bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white'
                      : 'bg-[var(--card-bg)] text-[var(--text-muted)] hover:text-[var(--text-color)] border border-[var(--border-color)]'
                  }`}
                >
                  الباقات الشهرية ({packages.length})
                </button>
              </div>
            )}
          </div>

          {/* 4. Course Grid (3 Columns Desktop, 2 Tablet, 1 Mobile) */}
          {activeTab === 'courses' ? (
            courses.length === 0 ? (
              <EmptyState 
                type="courses" 
                title="لا يوجد كورسات منشورة بعد" 
                description="لم يقم المعلم بنشر أي كورسات تفصيلية حتى الآن." 
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {courses.map((course) => (
                  <CourseCard
                    key={course.id}
                    id={course.id}
                    title={course.title}
                    description={course.description}
                    coverImage={course.cover_image}
                    price={course.price}
                    subject={course.subject || teacher.subject}
                    teacherName={teacher.name}
                    teacherAvatar={teacher.avatar}
                    teacherSlug={teacher.slug}
                    teacherId={teacher.id}
                    isSubscribed={enrolledCourseIds.has(course.id) || course.is_subscribed}
                    lessonsCount={course.lessons_count}
                    slug={course.slug}
                    enableDiscount={course.enable_discount}
                    discountType={course.discount_type || 'percentage'}
                    discountValue={course.discount_value || 0}
                    finalPrice={course.final_price || 0}
                    grade={course.grade}
                    availability={course.availability}
                    isBundle={Boolean(course.is_bundle)}
                  />
                ))}
              </div>
            )
          ) : (
            packages.length === 0 ? (
              <EmptyState
                type="general"
                title="لا توجد باقات حالياً"
                description="لم يتم إتاحة باقات مجمعة لهذا المعلم بعد."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {packages.map((pkg) => (
                  <PackageCard
                    key={pkg.id}
                    id={pkg.id}
                    title={pkg.title}
                    price={pkg.price}
                    courseId={pkg.course_id}
                    description={pkg.description}
                    packageThumbnail={pkg.package_thumbnail}
                    coverImage={pkg.cover_image}
                    lessonsCount={pkg.lessons_count || (pkg.lessons ? pkg.lessons.length : 0)}
                    courseTitle={pkg.course?.title || teacher?.subject || ''}
                    courseSubject={pkg.course?.subject || teacher?.subject || ''}
                    teacherName={teacher?.name || ''}
                    teacherAvatar={teacher?.avatar}
                  />
                ))}
              </div>
            )
          )}

        </div>

      </div>
    </div>
  )
}
