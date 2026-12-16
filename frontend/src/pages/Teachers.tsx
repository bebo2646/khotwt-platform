import React from 'react'
import { useSearchParams } from 'react-router-dom'
import API from '../services/api'
import SEO from '../components/SEO'
import { SITE_URL } from '../config/site'
import TeacherCard from '../components/ui/TeacherCard'
import EmptyState from '../components/EmptyState'

export interface TeacherItem {
  id: number
  name: string
  subject: string
  category?: string
  avatar?: string
  experience?: string
  bio?: string
  students_count?: number
  courses_count?: number
  published_courses_count?: number
  slug?: string
  teaching_mode?: string
  rating?: number
}

const CATEGORIES = [
  { key: 'all', label: 'الكل' },
  { key: 'school', label: 'مناهج مدرسية' },
  { key: 'programming', label: 'برمجة' },
  { key: 'tech', label: 'تكنولوجيا' },
  { key: 'business', label: 'تجارة' },
  { key: 'design', label: 'تصميم' },
  { key: 'languages', label: 'لغات' },
]

export default function Teachers() {
  const [teachers, setTeachers] = React.useState<TeacherItem[]>([])
  const [loading, setLoading] = React.useState(true)
  const [searchParams, setSearchParams] = useSearchParams()
  const activeCategory = searchParams.get('category') || 'all'
  const searchQuery = searchParams.get('search') || ''

  React.useEffect(() => {
    API.get('/teachers')
      .then((res) => {
        setTeachers(Array.isArray(res.data) ? res.data : [])
      })
      .catch((err) => {
        console.error('Failed to fetch teachers:', err)
      })
      .finally(() => setLoading(false))
  }, [])

  // Filter teachers by category & search query
  const filteredTeachers = React.useMemo(() => {
    let result = teachers

    // Category filter
    if (activeCategory !== 'all') {
      result = result.filter((t) => {
        const cat = (t.category || '').toLowerCase()
        const sub = (t.subject || '').toLowerCase()
        const bio = (t.bio || '').toLowerCase()

        if (activeCategory === 'school') {
          return cat === 'school' || sub.includes('chemistry') || sub.includes('physics') || sub.includes('math') ||
                 sub.includes('biology') || sub.includes('كيمياء') || sub.includes('فيزياء') || sub.includes('رياضيات') ||
                 sub.includes('أحياء') || sub.includes('عربي') || sub.includes('ثانوي') || sub.includes('إعدادي')
        }
        if (activeCategory === 'programming') {
          return cat === 'programming' || sub.includes('برمج') || sub.includes('كود') || sub.includes('بايثون') ||
                 sub.includes('ويب') || sub.includes('python') || sub.includes('web') || bio.includes('برمج')
        }
        if (activeCategory === 'tech') {
          return cat === 'tech' || sub.includes('تكنول') || sub.includes('شبكات') || sub.includes('أمن') ||
                 sub.includes('حاسب') || bio.includes('تكنولوج')
        }
        if (activeCategory === 'business') {
          return cat === 'business' || sub.includes('تجار') || sub.includes('أعمال') || sub.includes('تسويق') ||
                 sub.includes('محاسب') || bio.includes('تسويق') || bio.includes('تجارة')
        }
        if (activeCategory === 'design') {
          return cat === 'design' || sub.includes('تصميم') || sub.includes('جرافيك') || sub.includes('ui') ||
                 bio.includes('تصميم') || bio.includes('ميديا')
        }
        if (activeCategory === 'languages') {
          return cat === 'languages' || sub.includes('لغات') || sub.includes('إنجليز') || sub.includes('فرنس') ||
                 sub.includes('ألمان') || sub.includes('english') || bio.includes('لغة')
        }
        return cat === activeCategory
      })
    }

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase()
      result = result.filter((t) => 
        (t.name || '').toLowerCase().includes(q) ||
        (t.subject || '').toLowerCase().includes(q) ||
        (t.bio || '').toLowerCase().includes(q)
      )
    }

    return result
  }, [teachers, activeCategory, searchQuery])

  const handleCategoryClick = (catKey: string) => {
    const nextParams = new URLSearchParams(searchParams)
    if (catKey === 'all') {
      nextParams.delete('category')
    } else {
      nextParams.set('category', catKey)
    }
    setSearchParams(nextParams)
  }

  return (
    <div className="w-full text-right py-10" dir="rtl">
      <SEO 
        title="نخبة المعلمين | منصة خطوتك"
        description="تعرّف على نخبة المعلمين والمدرسين المعتمدين على منصة خطوتك التعليمية في مواد الثانوية العامة والإعدادية وتصفح كورساتهم ومحاضراتهم."
        canonicalUrl={`${SITE_URL}/teachers`}
      />

      <div className="max-w-[1180px] mx-auto px-4 sm:px-6 space-y-10">
        
        {/* 1. Centered Page Header with Gradient Text */}
        <div className="text-center space-y-3 pt-2">
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-[var(--text-color)]">
            <span>معلمو </span>
            <span className="bg-gradient-to-r from-[#6D5DFC] to-[#40c9ff] bg-clip-text text-transparent">
              المنصة
            </span>
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-muted)] font-medium max-w-xl mx-auto">
            نخبة من أفضل المعلمين في كل المجالات.. اختار اللي يناسبك وابدأ معاه
          </p>
        </div>

        {/* 2. Filter Chips Row */}
        <div className="flex items-center justify-center flex-wrap gap-2 sm:gap-2.5 pt-1">
          {CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat.key
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => handleCategoryClick(cat.key)}
                className={`px-5 py-2 rounded-full text-xs sm:text-sm font-bold transition-all duration-200 cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white shadow-[0_4px_16px_var(--glow-color)] scale-105'
                    : 'bg-[var(--card-bg)] text-[var(--text-secondary)] border border-[var(--border-color)] hover:bg-[var(--card-inner-bg)] hover:text-[var(--text-color)]'
                }`}
              >
                {cat.label}
              </button>
            )
          })}
        </div>

        {/* Search query notice if active */}
        {searchQuery && (
          <div className="flex items-center justify-between bg-[var(--card-bg)] border border-[var(--border-color)] rounded-2xl px-5 py-3 text-xs text-[var(--text-secondary)] shadow-sm">
            <span>نتائج البحث عن: <strong className="text-[var(--accent-color)]">"{searchQuery}"</strong></span>
            <button
              onClick={() => {
                const next = new URLSearchParams(searchParams)
                next.delete('search')
                setSearchParams(next)
              }}
              className="text-[var(--danger-color)] hover:underline font-bold"
            >
              إلغاء البحث
            </button>
          </div>
        )}

        {/* 3. 4-Column Responsive Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-2">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="h-[430px] rounded-[26px] bg-[var(--card-bg)] border border-[var(--border-color)] animate-pulse" />
            ))}
          </div>
        ) : filteredTeachers.length === 0 ? (
          <div className="py-16 text-center">
            <EmptyState
              type="general"
              title="لم يتم العثور على معلمين"
              description="لا يوجد معلمون مسجلون في هذا القسم حاليًا، يمكنك اختيار تصنيف آخر."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6 pt-2">
            {filteredTeachers.map((teacher, idx) => (
              <TeacherCard
                key={teacher.id}
                id={teacher.id}
                name={teacher.name}
                subject={teacher.subject}
                avatar={teacher.avatar}
                experience={teacher.experience}
                bio={teacher.bio}
                coursesCount={teacher.courses_count || teacher.published_courses_count || 0}
                studentsCount={teacher.students_count}
                slug={teacher.slug}
                teaching_mode={teacher.teaching_mode}
                isTopRated={idx === 0 || (teacher.rating !== undefined && teacher.rating >= 4.8)}
                rating={teacher.rating}
              />
            ))}
          </div>
        )}

      </div>
    </div>
  )
}
