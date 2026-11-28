import React from 'react'
import { Link } from 'react-router-dom'
import { ensureHttps } from '../../utils/urls'
import { toArabicNumerals } from '../../utils/formatters'

export interface TeacherCardProps {
  id: number
  name: string
  subject: string
  avatar?: string
  experience?: string
  bio?: string
  coursesCount?: number
  studentsCount?: number
  slug?: string
  teaching_mode?: string
  className?: string
  isTopRated?: boolean
  rating?: number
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
  french: 'اللغة الفرنسية',
  german: 'اللغة الألمانية',
  history: 'التاريخ',
  geography: 'الجغرافيا',
  philosophy: 'الفلسفة والمنطق',
  psychology: 'علم النفس والاجتماع',
  geology: 'الجيولوجيا',
  programming: 'البرمجة',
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
  'from-[#06b6d4] to-[#3b82f6]',
  'from-[#10b981] to-[#6366f1]',
  'from-[#f43f5e] to-[#fb923c]',
]

function getInitialLetter(name: string): string {
  if (!name) return 'م'
  const cleaned = name.replace(/^(أستاذة?|دكتور(?:ة)?|مستر|مس|باشمهندس|مهندس(?:ة)?|أ\s*\/|د\s*\/|م\s*\/|أ\.|د\.|م\.)\s*/i, '').trim()
  return cleaned ? cleaned[0] : name[0] || 'م'
}

export default function TeacherCard({
  id,
  name,
  subject,
  avatar,
  experience,
  bio,
  coursesCount = 0,
  studentsCount,
  slug,
  teaching_mode,
  className = '',
  isTopRated = false,
  rating,
}: TeacherCardProps) {
  const [imgError, setImgError] = React.useState(false)
  const hasAvatar = Boolean(avatar && typeof avatar === 'string' && avatar.trim().length > 0)
  const showImage = hasAvatar && !imgError

  const palette = GRADIENT_PALETTES[Math.abs(id || 0) % GRADIENT_PALETTES.length]
  const initialLetter = getInitialLetter(name)

  const displaySubject = subject
    ? subject.split(',').map((s) => SUBJECTS_TRANSLATION[s.trim()] || s.trim()).join(' • ')
    : 'معلم معتمد'

  const profileUrl = `/teacher/${slug || id}`

  return (
    <div
      data-teacher-id={id}
      className={`group relative rounded-[24px] bg-[var(--card-bg)] border border-[var(--border-color)] overflow-hidden shadow-[var(--card-shadow)] hover:-translate-y-1.5 hover:shadow-[var(--card-shadow-hover)] hover:border-[var(--primary-color)]/30 transition-all duration-300 flex flex-col justify-between select-none ${className}`}
      dir="rtl"
    >
      {/* 1. Header Strip (74px translucent purple) */}
      <div className="relative w-full h-[74px] bg-gradient-to-b from-[var(--primary-color)]/20 to-transparent shrink-0">
        {/* Rating Badge */}
        {(isTopRated || (rating && rating >= 4.8)) && (
          <div className="absolute top-3.5 right-3.5 px-3 py-0.5 bg-[#ffd166] text-[#0b0d1a] rounded-full text-[11px] font-black tracking-wide shadow-sm flex items-center gap-1 z-10">
            <span>الأعلى تقييمًا</span>
          </div>
        )}
      </div>

      {/* 2. Avatar Overlapping Strip */}
      <div className="relative -mt-[44px] flex justify-center shrink-0">
        <Link to={profileUrl} className="block group-hover:scale-105 transition-transform duration-300">
          <div className={`w-[88px] h-[88px] rounded-full p-[4px] bg-[var(--card-bg)] shadow-lg`}>
            {showImage ? (
              <img
                src={ensureHttps(avatar)}
                alt={name}
                className="w-full h-full rounded-full object-cover"
                onError={() => setImgError(true)}
                loading="lazy"
                decoding="async"
              />
            ) : (
              <div className={`w-full h-full rounded-full bg-gradient-to-br ${palette} flex items-center justify-center shadow-inner`}>
                <span className="text-3xl font-black text-white drop-shadow-sm font-sans">
                  {initialLetter}
                </span>
              </div>
            )}
          </div>
        </Link>
      </div>

      {/* 3. Card Body */}
      <div className="p-5 pt-3 flex flex-col justify-between flex-grow text-center space-y-4">
        <div className="space-y-1">
          {/* Teacher Name */}
          <h3 className="font-black text-[17.5px] text-[var(--text-color)] group-hover:text-[var(--primary-color)] transition-colors duration-200 line-clamp-1">
            <Link to={profileUrl}>
              {name}
            </Link>
          </h3>

          {/* Teacher Specialization / Bio */}
          <p className="text-[13px] text-[var(--text-muted)] font-medium line-clamp-1">
            {bio || (experience ? `${displaySubject} - ${experience}` : displaySubject)}
          </p>
        </div>

        {/* 4. Stats Row (Two dark capsules) */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          {/* Courses Count Capsule */}
          <div className="bg-[var(--card-inner-bg)] border border-[var(--border-color)] rounded-xl py-2 px-2 flex flex-col items-center justify-center">
            <span className="text-lg font-black text-[var(--accent-color)] leading-tight">
              {toArabicNumerals(coursesCount || 0)}
            </span>
            <span className="text-[11px] font-bold text-[var(--text-muted)]">
              {coursesCount === 1 ? 'كورس' : coursesCount === 2 ? 'كورسين' : 'كورسات'}
            </span>
          </div>

          {/* Students Count Capsule */}
          <div className="bg-[var(--card-inner-bg)] border border-[var(--border-color)] rounded-xl py-2 px-2 flex flex-col items-center justify-center">
            <span className="text-lg font-black text-[var(--accent-color)] leading-tight">
              {studentsCount !== undefined && studentsCount > 0 ? `+${toArabicNumerals(studentsCount)}` : '+٥٠'}
            </span>
            <span className="text-[11px] font-bold text-[var(--text-muted)]">
              طالب
            </span>
          </div>
        </div>

        {/* 5. CTA Button (Outlined to filled gradient on hover) */}
        <div className="pt-1">
          <Link
            to={profileUrl}
            className="block w-full py-2.5 rounded-xl border border-[var(--primary-color)] text-[var(--primary-color)] font-black text-xs sm:text-[13px] hover:bg-gradient-to-r hover:from-[var(--primary-color)] hover:to-[var(--primary-dark)] hover:text-white hover:border-transparent hover:shadow-[0_6px_20px_var(--glow-color)] transition-all duration-200 cursor-pointer text-center"
          >
            عرض الملف الشخصي
          </Link>
        </div>
      </div>
    </div>
  )
}
