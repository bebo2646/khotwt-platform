import React from 'react'
import { useSearchParams, useParams, useNavigate, Link } from 'react-router-dom'
import API from '../services/api'
import { Search, ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import EmptyState from '../components/EmptyState'
import CourseCard from '../components/ui/CourseCard'
import PackageCard from '../components/ui/PackageCard'
import SEO from '../components/SEO'
import { useAuthStore } from '../store/authStore'
import { useTaxonomyStore } from '../store/taxonomyStore'
import { toArabicNumerals, formatSubjectName, formatGradeName } from '../utils/formatters'
import { SITE_URL, BRAND_FULL_AR } from '../config/site'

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
    id?: number
    name: string
    avatar?: string
    subject: string
    slug?: string
  }
  availability?: 'online' | 'center' | 'both'
  lessons_count?: number
  is_bundle?: boolean | number | string
  child_courses?: Array<{ id: number; title: string; price?: number | string; final_price?: number | string }>
  bundle_original_price?: number | string
  bundle_savings?: number | string
}

const GRADE_MAP: Record<string, string> = {
  'first-preparatory': 'first_preparatory',
  'second-preparatory': 'second_preparatory',
  'third-preparatory': 'third_preparatory',
  'first-secondary': 'first_secondary',
  'second-secondary': 'second_secondary',
  'third-secondary': 'third_secondary',
  'first_preparatory': 'first_preparatory',
  'second_preparatory': 'second_preparatory',
  'third_preparatory': 'third_preparatory',
  'first_secondary': 'first_secondary',
  'second_secondary': 'second_secondary',
  'third_secondary': 'third_secondary',
}

const DEFAULT_SUBJECTS = [
  { key: 'chemistry', val: 'الكيمياء' },
  { key: 'physics', val: 'الفيزياء' },
  { key: 'integrated_science', val: 'علوم متكاملة' },
  { key: 'biology', val: 'الأحياء' },
  { key: 'math', val: 'الرياضيات' },
  { key: 'science', val: 'العلوم' },
  { key: 'arabic', val: 'اللغة العربية' },
  { key: 'english', val: 'اللغة الإنجليزية' },
]

interface CoursesProps {
  subjectDefault?: string
  gradeDefault?: string
}

export default function Courses({ subjectDefault, gradeDefault }: CoursesProps = {}) {
  const { user } = useAuthStore()
  const { 
    departments, 
    grades, 
    subjects, 
    fetchTaxonomy, 
    getGradeName, 
    getDepartmentName,
    coursesPageHeading,
    coursesPageDescription,
    isLoading: taxonomyLoading 
  } = useTaxonomyStore()
  const { subjectId, gradeId } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  
  const [courses, setCourses] = React.useState<CourseItem[]>([])
  const [teachersList, setTeachersList] = React.useState<Array<{ id: number; name: string; subject?: string }>>([])
  const [enrolledCourseIds, setEnrolledCourseIds] = React.useState<Set<number>>(new Set())
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    fetchTaxonomy()
    API.get('/teachers')
      .then((res) => {
        if (Array.isArray(res.data)) {
          setTeachersList(res.data)
        }
      })
      .catch((err) => console.error('Failed to fetch teachers for filter:', err))
  }, [fetchTaxonomy])

  const dynamicCategories = React.useMemo(() => {
    const activeDepts = (departments || [])
      .filter((d) => d.is_active)
      .sort((a, b) => (a.order || 0) - (b.order || 0))

    return [
      { key: 'all', label: 'الكل' },
      ...activeDepts.map((d) => ({
        key: d.slug,
        label: d.name,
      })),
    ]
  }, [departments])

  const resolvedGrade = React.useMemo(() => {
    const raw = gradeId || gradeDefault || searchParams.get('grade') || ''
    const mapped = GRADE_MAP[raw.toLowerCase().replace('_', '-')] || GRADE_MAP[raw.toLowerCase()]
    return mapped || raw
  }, [gradeId, gradeDefault, searchParams])

  const resolvedSubject = React.useMemo(() => {
    return subjectId || subjectDefault || searchParams.get('subject') || ''
  }, [subjectId, subjectDefault, searchParams])

  const resolvedCategory = searchParams.get('category') || 'all'
  const resolvedTeacherId = searchParams.get('teacher_id') || ''
  const searchQuery = searchParams.get('search') || ''

  React.useEffect(() => {
    setLoading(true)
    const catParam = resolvedCategory === 'all' ? '' : resolvedCategory
    const query = new URLSearchParams()
    if (resolvedGrade) query.set('grade', resolvedGrade)
    if (resolvedSubject) query.set('subject', resolvedSubject)
    if (catParam) query.set('category', catParam)
    if (resolvedTeacherId) query.set('teacher_id', resolvedTeacherId)
    if (searchQuery) query.set('search', searchQuery)
    
    const fetchPromises: Promise<any>[] = [
      API.get(`/courses?${query.toString()}`)
    ]
    
    if (user && user.role === 'student') {
      fetchPromises.push(API.get('/student/courses'))
    }
    
    Promise.all(fetchPromises)
      .then(([coursesRes, enrolledRes]) => {
        setCourses(Array.isArray(coursesRes.data) ? coursesRes.data : [])
        if (enrolledRes && Array.isArray(enrolledRes.data)) {
          setEnrolledCourseIds(new Set(enrolledRes.data.map((e: any) => e.course?.id).filter(Boolean)))
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false))
  }, [resolvedGrade, resolvedSubject, resolvedCategory, resolvedTeacherId, searchQuery, user])

  const handleCategorySelect = (catKey: string) => {
    const nextParams = new URLSearchParams(searchParams)
    if (catKey === 'all') {
      nextParams.delete('category')
    } else {
      nextParams.set('category', catKey)
    }
    setSearchParams(nextParams)
  }

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const searchVal = (formData.get('search-input') as string || '').trim()
    const nextParams = new URLSearchParams(searchParams)
    if (searchVal) {
      nextParams.set('search', searchVal)
    } else {
      nextParams.delete('search')
    }
    setSearchParams(nextParams)
  }

  // Group courses by category when viewing "all"
  const groupedSections = React.useMemo(() => {
    if (resolvedCategory !== 'all' || courses.length === 0) {
      return null
    }

    const activeDepts = (departments || [])
      .filter((d) => d.is_active)
      .sort((a, b) => (a.order || 0) - (b.order || 0))

    const groups: Record<string, { title: string; courses: CourseItem[] }> = {}
    activeDepts.forEach((d) => {
      groups[d.slug] = { title: d.name, courses: [] }
    })
    groups['other'] = { title: 'كورسات أخرى', courses: [] }

    courses.forEach((c) => {
      const cat = (c.category || '').toLowerCase()
      if (cat && groups[cat]) {
        groups[cat].courses.push(c)
      } else {
        const sub = (c.subject || '').toLowerCase()
        const title = (c.title || '').toLowerCase()
        let matchedSlug = ''
        for (const d of activeDepts) {
          const dSlug = d.slug.toLowerCase()
          const dName = d.name.toLowerCase()
          if (
            (dSlug === 'programming' && (sub.includes('برمج') || title.includes('برمج') || title.includes('ويب') || title.includes('python'))) ||
            (dSlug === 'school' && (sub.includes('كيمياء') || sub.includes('فيزياء') || sub.includes('math') || title.includes('ثانوي'))) ||
            (dSlug === 'business' && (sub.includes('تجار') || title.includes('تسويق'))) ||
            (dSlug === 'design' && (sub.includes('تصميم') || title.includes('جرافيك'))) ||
            (dSlug === 'languages' && (sub.includes('لغات') || title.includes('إنجليز'))) ||
            (dName && (title.includes(dName) || sub.includes(dName)))
          ) {
            matchedSlug = d.slug
            break
          }
        }
        if (matchedSlug && groups[matchedSlug]) {
          groups[matchedSlug].courses.push(c)
        } else {
          groups['other'].courses.push(c)
        }
      }
    })

    const populated = Object.entries(groups).filter(([_, g]) => g.courses.length > 0)
    return populated.length > 1 ? populated : null
  }, [courses, resolvedCategory, departments])

  const activeCategoryTitle = dynamicCategories.find(c => c.key === resolvedCategory)?.label || 'الكورسات'
  const activeSubjectLabel = resolvedSubject ? formatSubjectName(resolvedSubject) : ''
  const activeGradeLabel = resolvedGrade ? (getGradeName(resolvedGrade) !== resolvedGrade ? getGradeName(resolvedGrade) : formatGradeName(resolvedGrade)) : ''

  const dynamicSeoTitle = activeSubjectLabel
    ? `كورسات مادة ${activeSubjectLabel} | ${BRAND_FULL_AR}`
    : activeGradeLabel
    ? `كورسات ${activeGradeLabel} | ${BRAND_FULL_AR}`
    : `الكورسات والمراجعات | ${BRAND_FULL_AR}`

  const dynamicSeoDesc = activeSubjectLabel
    ? `تصفح أفضل كورسات وشروحات مادة ${activeSubjectLabel} للثانوية العامة والإعدادية مع نخبة المعلمين واختبارات دورية على ${BRAND_FULL_AR}.`
    : activeGradeLabel
    ? `جميع كورسات ومراجعات ${activeGradeLabel} في مختلف المواد الدراسية مع نخبة المعلمين وتصحيح فوري للامتحانات على ${BRAND_FULL_AR}.`
    : `تصفح الكورسات والمراجعات الشاملة للثانوية العامة والإعدادية والمجالات المتخصصة مع نخبة المعلمين على ${BRAND_FULL_AR} التعليمية.`

  const dynamicCanonical = typeof window !== 'undefined'
    ? `${SITE_URL}${window.location.pathname}`
    : `${SITE_URL}/courses`

  return (
    <div className="w-full text-right py-6 sm:py-10" dir="rtl">
      <SEO 
        title={dynamicSeoTitle}
        description={dynamicSeoDesc}
        canonicalUrl={dynamicCanonical}
      />

      <div className="max-w-[1180px] mx-auto px-4 sm:px-6 space-y-10">

        {/* 1. Centered Page Header with Gradient Text (Spec Match) */}
        <div className="text-center space-y-3 pt-2">
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-[var(--text-color)]">
            {coursesPageHeading ? (
              coursesPageHeading.includes('منصة خطوتك') ? (
                <>
                  <span>{coursesPageHeading.replace('منصة خطوتك', '').trim()} </span>
                  <span className="bg-gradient-to-r from-[#6D5DFC] to-[#40c9ff] bg-clip-text text-transparent">
                    منصة خطوتك
                  </span>
                </>
              ) : (
                coursesPageHeading
              )
            ) : (
              <>
                <span>كورسات </span>
                <span className="bg-gradient-to-r from-[#6D5DFC] to-[#40c9ff] bg-clip-text text-transparent">
                  منصة خطوتك
                </span>
              </>
            )}
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-muted)] font-medium max-w-xl mx-auto">
            {coursesPageDescription || 'اختار الكورس اللي يناسبك وابدأ رحلتك.. خطوتك الجاية أهم'}
          </p>
        </div>

        {/* 2. Filter Chips Row */}
        <div className="flex items-center justify-center flex-wrap gap-2 sm:gap-2.5 pt-1 min-h-[40px]">
          {taxonomyLoading && dynamicCategories.length <= 1 ? (
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-8 w-20 bg-[var(--card-inner-bg)] animate-pulse rounded-full border border-[var(--border-color)]" />
              ))}
            </div>
          ) : (
            dynamicCategories.map((cat) => {
              const isActive = resolvedCategory === cat.key
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => handleCategorySelect(cat.key)}
                  className={`px-5 py-2 rounded-full text-xs sm:text-sm font-bold transition-all duration-200 cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white shadow-[0_4px_16px_var(--glow-color)] scale-105'
                      : 'bg-[var(--card-bg)] text-[var(--text-secondary)] border border-[var(--border-color)] hover:bg-[var(--card-inner-bg)] hover:text-[var(--text-color)]'
                  }`}
                >
                  {cat.label}
                </button>
              )
            })
          )}
        </div>

        {/* Search & Filters Bar (Stage/Grade, Teacher, Subject) */}
        <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-80 flex items-center">
              <input
                type="text"
                name="search-input"
                defaultValue={searchQuery}
                placeholder="ابحث عن كورس..."
                className="w-full bg-[var(--card-inner-bg)] border border-[var(--border-color)] focus:border-[var(--primary-color)] rounded-full px-4 py-2 text-xs text-[var(--text-color)] placeholder-[var(--placeholder-color)] focus:outline-none transition-all pl-10"
              />
              <button type="submit" className="absolute left-3 text-[var(--text-muted)] hover:text-[var(--accent-color)] transition-colors cursor-pointer" aria-label="بحث">
                <Search className="w-4 h-4" />
              </button>
            </form>

            {(resolvedGrade || resolvedSubject || resolvedTeacherId || searchQuery || resolvedCategory !== 'all') && (
              <button
                type="button"
                onClick={() => setSearchParams(new URLSearchParams())}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-bold text-rose-400 transition-all cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                <span>مسح الفلاتر</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            {/* Stage / Grade Filter */}
            <div className="space-y-1 text-right">
              <label className="text-[11px] font-bold text-[var(--text-muted)]">المرحلة / الصف الدراسي</label>
              <div className="relative">
                <select
                  value={resolvedGrade}
                  onChange={(e) => {
                    const nextParams = new URLSearchParams(searchParams)
                    if (e.target.value) nextParams.set('grade', e.target.value)
                    else nextParams.delete('grade')
                    setSearchParams(nextParams)
                  }}
                  className="w-full bg-[var(--card-inner-bg)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs text-[var(--text-color)] appearance-none focus:outline-none focus:border-[var(--primary-color)] cursor-pointer"
                >
                  <option value="">جميع المراحل والصفوف</option>
                  {grades.filter(g => g.is_active).map((g) => (
                    <option key={g.id || g.slug} value={g.slug}>{g.name}</option>
                  ))}
                </select>
                <ChevronDown className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
              </div>
            </div>

            {/* Teacher Filter */}
            <div className="space-y-1 text-right">
              <label className="text-[11px] font-bold text-[var(--text-muted)]">المعلم</label>
              <div className="relative">
                <select
                  value={resolvedTeacherId}
                  onChange={(e) => {
                    const nextParams = new URLSearchParams(searchParams)
                    if (e.target.value) nextParams.set('teacher_id', e.target.value)
                    else nextParams.delete('teacher_id')
                    setSearchParams(nextParams)
                  }}
                  className="w-full bg-[var(--card-inner-bg)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs text-[var(--text-color)] appearance-none focus:outline-none focus:border-[var(--primary-color)] cursor-pointer"
                >
                  <option value="">جميع المعلمين</option>
                  {teachersList.map((t) => {
                    const subj = formatSubjectName(t.subject)
                    return (
                      <option key={t.id} value={String(t.id)}>
                        {t.name}{subj ? ` — ${subj}` : ''}
                      </option>
                    )
                  })}
                </select>
                <ChevronDown className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
              </div>
            </div>

            {/* Subject Filter */}
            <div className="space-y-1 text-right">
              <label className="text-[11px] font-bold text-[var(--text-muted)]">المادة الدراسية</label>
              <div className="relative">
                <select
                  value={resolvedSubject}
                  onChange={(e) => {
                    const nextParams = new URLSearchParams(searchParams)
                    if (e.target.value) nextParams.set('subject', e.target.value)
                    else nextParams.delete('subject')
                    setSearchParams(nextParams)
                  }}
                  className="w-full bg-[var(--card-inner-bg)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs text-[var(--text-color)] appearance-none focus:outline-none focus:border-[var(--primary-color)] cursor-pointer"
                >
                  <option value="">جميع المواد والتخصصات</option>
                  {subjects && subjects.length > 0 ? (
                    subjects.filter(s => s.is_active).map((s) => (
                      <option key={s.id || s.slug} value={s.slug}>{s.name}</option>
                    ))
                  ) : (
                    DEFAULT_SUBJECTS.map((s) => (
                      <option key={s.key} value={s.key}>{s.val}</option>
                    ))
                  )}
                </select>
                <ChevronDown className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
              </div>
            </div>
          </div>
        </div>

        {/* 3. Course Sections & Grids */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-[430px] rounded-[24px] bg-[var(--card-bg)] border border-[var(--border-color)] animate-pulse" />
            ))}
          </div>
        ) : courses.length === 0 ? (
          <div className="py-16 text-center">
            <EmptyState
              type="courses"
              title="لم يتم العثور على كورسات"
              description="لا توجد كورسات متاحة حاليًا وفقًا للبحث أو الفلاتر المحددة."
            />
          </div>
        ) : groupedSections ? (
          /* Grouped by Section (e.g. Programming, School, etc.) */
          <div className="space-y-14">
            {groupedSections.map(([key, group]) => (
              <div key={key} className="space-y-6">
                {/* Section Header with Gradient Line */}
                <div className="flex items-center gap-3">
                  <h2 className="text-xl sm:text-2xl font-black text-[var(--text-color)] flex items-center gap-1.5">
                    <span>{group.title.split(' ')[0]} </span>
                    <span className="text-[#40c9ff]">{group.title.split(' ').slice(1).join(' ')}</span>
                  </h2>
                  <span className="px-3 py-0.5 rounded-full bg-[var(--card-inner-bg)] text-[var(--accent-color)] border border-[var(--border-color)] text-xs font-black">
                    {toArabicNumerals(group.courses.length)} {group.courses.length === 1 ? 'كورس' : group.courses.length === 2 ? 'كورسين' : 'كورسات'}
                  </span>
                  <div className="flex-1 h-[1px] bg-gradient-to-l from-transparent via-[#6D5DFC]/60 to-[#6D5DFC]/10" />
                </div>

                {/* 3-Column Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {group.courses.map((course) => (
                    <CourseCard
                      key={course.id}
                      id={course.id}
                      title={course.title}
                      description={course.description}
                      coverImage={course.cover_image}
                      price={course.price}
                      subject={course.subject}
                      teacherName={course.teacher?.name}
                      teacherAvatar={course.teacher?.avatar}
                      teacherSlug={course.teacher?.slug}
                      teacherId={course.teacher?.id}
                      isSubscribed={enrolledCourseIds.has(course.id)}
                      lessonsCount={course.lessons_count}
                      slug={course.slug}
                      enableDiscount={course.enable_discount}
                      discountType={course.discount_type || 'percentage'}
                      discountValue={course.discount_value || 0}
                      finalPrice={course.final_price || 0}
                      grade={course.grade}
                      availability={course.availability}
                      isBundle={Boolean(course.is_bundle)}
                      childCourses={course.child_courses}
                      bundleOriginalPrice={course.bundle_original_price}
                      bundleSavings={course.bundle_savings}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Filtered Single Grid */
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <h2 className="text-xl sm:text-2xl font-black text-[var(--text-color)] flex items-center gap-1.5">
                <span>كورسات </span>
                <span className="text-[#40c9ff]">{activeCategoryTitle}</span>
              </h2>
              <span className="px-3 py-0.5 rounded-full bg-[var(--card-inner-bg)] text-[var(--accent-color)] border border-[var(--border-color)] text-xs font-black">
                {toArabicNumerals(courses.length)} {courses.length === 1 ? 'كورس' : courses.length === 2 ? 'كورسين' : 'كورسات'}
              </span>
              <div className="flex-1 h-[1px] bg-gradient-to-l from-transparent via-[#6D5DFC]/60 to-[#6D5DFC]/10" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {courses.map((course) => (
                <CourseCard
                  key={course.id}
                  id={course.id}
                  title={course.title}
                  description={course.description}
                  coverImage={course.cover_image}
                  price={course.price}
                  subject={course.subject}
                  teacherName={course.teacher?.name}
                  teacherAvatar={course.teacher?.avatar}
                  teacherSlug={course.teacher?.slug}
                  teacherId={course.teacher?.id}
                  isSubscribed={enrolledCourseIds.has(course.id)}
                  lessonsCount={course.lessons_count}
                  slug={course.slug}
                  enableDiscount={course.enable_discount}
                  discountType={course.discount_type || 'percentage'}
                  discountValue={course.discount_value || 0}
                  finalPrice={course.final_price || 0}
                  grade={course.grade}
                  availability={course.availability}
                  isBundle={Boolean(course.is_bundle)}
                  childCourses={course.child_courses}
                  bundleOriginalPrice={course.bundle_original_price}
                  bundleSavings={course.bundle_savings}
                />
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  )
}
