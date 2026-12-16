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
import {
  toArabicNumerals,
  formatSubjectName,
  formatSubjectList,
  formatGradeName,
  formatExperience,
  isIncompleteOrTestTeacher,
} from '../utils/formatters'
import { SafeAvatar } from '../components/ui/MediaPlaceholders'
import { SITE_URL, BRAND_FULL_AR, toAbsoluteUrl } from '../config/site'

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

  const teacherDisplayName = /^(مستر|أ\.|د\.|د\/|م\s*\/|أستاذ|دكتور|مهندس)/i.test(teacher.name.trim())
    ? teacher.name.trim()
    : `مستر ${teacher.name.trim()}`

  const subjectLabels = formatSubjectList(teacher.subject, { bio: teacher.bio })
  const displaySubject = formatSubjectName(teacher.subject, { bio: teacher.bio, fallback: 'معلم معتمد' })
  const displayExperience = formatExperience(teacher.experience)
  const cleanBio = teacher.bio && !/^[\d\s\-_.]+$/.test(teacher.bio.trim()) ? teacher.bio.trim() : ''
  const teacherGradesLabel = Array.isArray(teacher.grades) && teacher.grades.length > 0
    ? formatGradeName(teacher.grades[0])
    : ''

  const teacherSlugOrId = encodeURIComponent(String(teacher.slug || teacher.id))
  const teacherCanonical = `${SITE_URL}/teacher/${teacherSlugOrId}`
  const isNoindexTeacher = isIncompleteOrTestTeacher({
    ...teacher,
    courses_count: stats.courses_count || courses.length,
  })
  const teacherSeoTitle = `${teacherDisplayName} – مدرس ${displaySubject}${teacherGradesLabel ? ` ${teacherGradesLabel}` : ''} | ${BRAND_FULL_AR}`
  const teacherSeoDesc = cleanBio
    ? `${teacherDisplayName} مدرس ${displaySubject} على ${BRAND_FULL_AR}. ${cleanBio.slice(0, 100)} تصفح الكورسات والمحاضرات واشترك الآن.`
    : `${teacherDisplayName} مدرس ${displaySubject}${displayExperience ? ` (${displayExperience})` : ''} على ${BRAND_FULL_AR} التعليمية. تصفح الكورسات والمحاضرات المتاحة واشترك مباشرة.`

  // Calculate real total lectures count (no fake fallback numbers)
  const totalLectures = courses.reduce((acc, c) => acc + (c.lessons_count || 0), 0)
  const hasRealStudents = stats.students_count > 0

  return (
    <div className="w-full max-w-full overflow-x-clip text-right py-4 sm:py-8" dir="rtl">
      <SEO 
        title={teacherSeoTitle}
        description={teacherSeoDesc}
        ogType="profile"
        ogImage={teacher.avatar}
        canonicalUrl={teacherCanonical}
        noindex={isNoindexTeacher}
        schema={isNoindexTeacher ? undefined : {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "ProfilePage",
              "@id": `${teacherCanonical}#webpage`,
              "url": teacherCanonical,
              "name": teacherSeoTitle,
              "description": teacherSeoDesc,
              "mainEntity": { "@id": `${teacherCanonical}#person` }
            },
            {
              "@type": "Person",
              "@id": `${teacherCanonical}#person`,
              "name": teacher.name,
              "jobTitle": `مدرس ${displaySubject}`,
              ...(subjectLabels.length > 0 ? { "knowsAbout": subjectLabels } : {}),
              "description": teacherSeoDesc,
              "url": teacherCanonical,
              ...(teacher.avatar ? { "image": toAbsoluteUrl(teacher.avatar) } : {}),
              "worksFor": {
                "@type": "EducationalOrganization",
                "@id": `${SITE_URL}/#organization`,
                "name": BRAND_FULL_AR,
                "url": SITE_URL
              }
            },
            {
              "@type": "BreadcrumbList",
              "itemListElement": [
                { "@type": "ListItem", "position": 1, "name": "الرئيسية", "item": `${SITE_URL}/` },
                { "@type": "ListItem", "position": 2, "name": "نخبة المعلمين", "item": `${SITE_URL}/teachers` },
                { "@type": "ListItem", "position": 3, "name": teacherDisplayName, "item": teacherCanonical }
              ]
            }
          ]
        }}
      />

      <div className="max-w-[1180px] mx-auto px-4 sm:px-6 space-y-8 sm:space-y-10">

        {/* Breadcrumbs */}
        <nav aria-label="مسار التصفح" className="flex items-center gap-2 text-xs text-[var(--text-muted)] font-medium min-w-0 overflow-hidden">
          <Link to="/" className="hover:text-[var(--accent-color)] transition-colors shrink-0">الرئيسية</Link>
          <span className="shrink-0">/</span>
          <Link to="/teachers" className="hover:text-[var(--accent-color)] transition-colors shrink-0">نخبة المعلمين</Link>
          <span className="shrink-0">/</span>
          <span className="text-[var(--text-color)] font-bold truncate min-w-0">{teacherDisplayName}</span>
        </nav>

        {/* 1. Large Purple Gradient Hero Banner */}
        <div className="relative rounded-[30px] border border-white/[0.08] overflow-hidden p-6 sm:p-12 pb-20 sm:pb-24 shadow-2xl bg-gradient-to-br from-[#4a2ee0] via-[#2a1a80] to-[#161a3d]">
          {/* Subtle Dot Matrix Pattern */}
          <div className="absolute inset-0 bg-dots-pattern opacity-[0.13] pointer-events-none" />

          {/* Banner Content */}
          <div className="relative z-10 flex flex-col md:flex-row items-center md:items-start gap-6 sm:gap-8">
            
            {/* Right: Large Squircle Avatar */}
            <div className="w-[140px] h-[140px] sm:w-[150px] sm:h-[150px] rounded-[40px] border-[5px] border-white/20 p-1 bg-white/5 shadow-2xl shrink-0 overflow-hidden">
              <SafeAvatar
                src={teacher.avatar}
                name={teacher.name}
                id={teacher.id}
                alt={`صورة ${teacherDisplayName} - مدرس ${displaySubject}`}
                width={150}
                height={150}
                loading="eager"
                className="w-full h-full rounded-[34px]"
                imgClassName="w-full h-full rounded-[34px] object-cover object-top"
                textClassName="text-6xl"
              />
            </div>

            {/* Left: Teacher Info & Tags */}
            <div className="space-y-4 text-center md:text-right flex-1 min-w-0">
              {/* Category Badges */}
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                {(subjectLabels.length > 0 ? subjectLabels : [displaySubject]).map((subj) => (
                  <span key={subj} className="px-3.5 py-1 rounded-full bg-[#40c9ff]/15 border border-[#40c9ff]/30 text-[#40c9ff] text-xs font-black">
                    {subj}
                  </span>
                ))}
                {displayExperience && (
                  <span className="px-3 py-1 rounded-full bg-white/10 border border-white/20 text-white text-xs font-bold">
                    {displayExperience}
                  </span>
                )}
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
                  <span className="px-3 py-1 rounded-full bg-white/10 border border-white/25 text-white text-xs font-bold">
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
              <p className="text-sm sm:text-base text-[#e0e3ff] font-medium leading-relaxed max-w-2xl">
                {cleanBio || `مدرس ${displaySubject} على منصة خطوتك التعليمية.${displayExperience ? ` ${displayExperience}.` : ''}`}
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

        {/* 2. Overlapping Stats Card (Truthful real counts only) */}
        <div className="-mt-14 sm:-mt-16 mx-auto max-w-[540px] w-full relative z-20">
          <div className={`bg-[var(--card-bg)] border border-[var(--border-color)] rounded-[22px] shadow-[var(--card-shadow)] px-6 py-4 sm:py-5 grid ${hasRealStudents ? 'grid-cols-3' : 'grid-cols-2'} divide-x divide-x-reverse divide-[var(--border-color)] text-center`}>
            
            {/* Col 1: Courses count */}
            <div className="space-y-1 px-2">
              <div className="text-2xl sm:text-3xl font-black text-[var(--accent-color)]">
                {toArabicNumerals(stats.courses_count || courses.length)}
              </div>
              <div className="text-[11.5px] sm:text-xs text-[var(--text-muted)] font-bold">
                عدد الكورسات
              </div>
            </div>

            {/* Col 2: Students count (only when real students exist) */}
            {hasRealStudents && (
              <div className="space-y-1 px-2">
                <div className="text-2xl sm:text-3xl font-black text-[var(--accent-color)]">
                  +{toArabicNumerals(stats.students_count)}
                </div>
                <div className="text-[11.5px] sm:text-xs text-[var(--text-muted)] font-bold">
                  طالب مشترك
                </div>
              </div>
            )}

            {/* Col 3: Recorded lectures */}
            <div className="space-y-1 px-2">
              <div className="text-2xl sm:text-3xl font-black text-[var(--accent-color)]">
                {toArabicNumerals(totalLectures)}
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
