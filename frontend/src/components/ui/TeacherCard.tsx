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
      className={`group relative rounded-[26px] bg-[var(--card-bg)] border border-[var(--border-color)] overflow-hidden shadow-[var(--card-shadow)] hover:-translate-y-1.5 hover:shadow-[var(--card-shadow-hover)] hover:border-[var(--primary-color)]/30 transition-all duration-300 flex flex-col justify-between select-none ${className}`}
      dir="rtl"
    >
      {/* 1. Large Prominent Teacher Image Frame (Matching Bassthalk Style) */}
      <div className="p-3 sm:p-3.5 pb-0">
        <Link to={profileUrl} className="block relative w-full aspect-square rounded-[20px] overflow-hidden bg-gradient-to-b from-[var(--card-inner-bg)] to-[var(--card-bg)] border border-[var(--border-color)]/60 group-hover:border-[var(--primary-color)]/40 transition-colors duration-300">
          
          {/* Subtle Ambient Depth Circle behind cut-out portraits */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-[85%] h-[85%] rounded-full bg-gradient-to-br from-[var(--primary-color)]/10 via-[var(--accent-color)]/10 to-transparent blur-md" />
          </div>

          {/* Top Rating Badge */}
          {(isTopRated || (rating && rating >= 4.8)) && (
            <div className="absolute top-2.5 right-2.5 px-3 py-1 bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950 rounded-full text-[11px] font-black tracking-wide shadow-md flex items-center gap-1 z-10">
              <span className="text-xs">★</span>
              <span>الأعلى تقييمًا</span>
            </div>
          )}

          {/* Teaching Mode Badge */}
          {teaching_mode && (
            <div className="absolute top-2.5 left-2.5 px-2.5 py-1 bg-[var(--card-bg)]/90 backdrop-blur-md text-[var(--text-color)] border border-[var(--border-color)] rounded-full text-[10.5px] font-bold shadow-sm z-10">
              {teaching_mode === 'online' ? 'أونلاين' : teaching_mode === 'center' ? 'سنتر' : 'أونلاين وسنتر'}
            </div>
          )}

          {/* Teacher Image */}
          {showImage ? (
            <img
              src={ensureHttps(avatar)}
              alt={name}
              className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-105 will-change-transform"
              onError={() => setImgError(true)}
              loading="lazy"
              decoding="async"
            />
          ) : (
            <div className={`w-full h-full bg-gradient-to-br ${palette} flex flex-col items-center justify-center relative overflow-hidden transition-transform duration-500 group-hover:scale-105`}>
              <div className="absolute w-32 h-32 rounded-full bg-white/10 blur-xl pointer-events-none" />
              <div className="w-20 h-20 rounded-full bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center shadow-lg mb-2">
                <span className="text-4xl font-black text-white drop-shadow font-sans">
                  {initialLetter}
                </span>
              </div>
              <span className="text-white/85 text-xs font-bold font-sans">معلم معتمد</span>
            </div>
          )}
        </Link>
      </div>

      {/* 2. Card Body */}
      <div className="p-4 sm:p-5 pt-3.5 flex flex-col justify-between flex-grow text-center space-y-3.5">
        <div className="space-y-1">
          {/* Teacher Name */}
          <h3 className="font-black text-[17.5px] sm:text-[18.5px] text-[var(--text-color)] group-hover:text-[var(--primary-color)] transition-colors duration-200 line-clamp-1">
            <Link to={profileUrl}>
              {name}
            </Link>
          </h3>

          {/* Teacher Specialization / Bio */}
          <p className="text-[12.5px] sm:text-[13px] text-[var(--text-muted)] font-semibold line-clamp-1">
            {bio || (experience ? `${displaySubject} - ${experience}` : displaySubject)}
          </p>
        </div>

        {/* 3. Stats Row (Two clean capsules) */}
        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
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

        {/* 4. CTA Button (Outlined to filled gradient on hover) */}
        <div className="pt-0.5">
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
