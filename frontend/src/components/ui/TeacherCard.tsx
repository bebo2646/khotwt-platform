import React from 'react'
import { Link } from 'react-router-dom'
import { toArabicNumerals, formatSubjectName, formatExperience } from '../../utils/formatters'
import { SafeAvatar } from './MediaPlaceholders'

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
  const displaySubject = formatSubjectName(subject, { bio, fallback: 'معلم معتمد' })
  const displayExperience = formatExperience(experience)
  const cleanBio = bio && !/^[\d\s\-_.]+$/.test(bio.trim()) ? bio.trim() : ''
  const subtitleLine = cleanBio || (displayExperience ? `${displaySubject} • ${displayExperience}` : displaySubject)
  const hasRealStudents = studentsCount !== undefined && studentsCount > 0

  const profileUrl = `/teacher/${slug || id}`

  return (
    <div
      data-teacher-id={id}
      className={`group relative rounded-[26px] bg-[var(--card-bg)] border border-[var(--border-color)] overflow-hidden shadow-[var(--card-shadow)] hover:-translate-y-1.5 hover:shadow-[var(--card-shadow-hover)] hover:border-[var(--primary-color)]/30 transition-all duration-300 flex flex-col justify-between select-none ${className}`}
      dir="rtl"
    >
      {/* 1. Large Prominent Teacher Image Frame */}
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

          {/* Teacher Image with neutral zero-CLS fallback */}
          <SafeAvatar
            src={avatar}
            name={name}
            id={id}
            alt={`صورة ${name} - مدرس ${displaySubject}`}
            width={400}
            height={400}
            className="w-full h-full rounded-[20px]"
            imgClassName="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-105 will-change-transform"
            textClassName="text-4xl"
            showSubtitle={true}
          />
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

          {/* Clean Arabic Subject Badge */}
          <p className="text-[11.5px] font-extrabold text-[var(--primary-color)] line-clamp-1">
            {displaySubject}
          </p>

          {/* Teacher Bio / Normalized Experience */}
          {subtitleLine && subtitleLine !== displaySubject && (
            <p className="text-[12px] sm:text-[12.5px] text-[var(--text-muted)] font-semibold line-clamp-1">
              {subtitleLine}
            </p>
          )}
        </div>

        {/* 3. Stats Row (Truthful real counts only) */}
        <div className={`grid ${hasRealStudents ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5 pt-0.5`}>
          {/* Courses Count Capsule */}
          <div className="bg-[var(--card-inner-bg)] border border-[var(--border-color)] rounded-xl py-2 px-2 flex flex-col items-center justify-center">
            <span className="text-lg font-black text-[var(--accent-color)] leading-tight">
              {toArabicNumerals(coursesCount || 0)}
            </span>
            <span className="text-[11px] font-bold text-[var(--text-muted)]">
              {coursesCount === 1 ? 'كورس' : coursesCount === 2 ? 'كورسين' : 'كورسات'}
            </span>
          </div>

          {/* Students Count Capsule (only when truthful data exists) */}
          {hasRealStudents && (
            <div className="bg-[var(--card-inner-bg)] border border-[var(--border-color)] rounded-xl py-2 px-2 flex flex-col items-center justify-center">
              <span className="text-lg font-black text-[var(--accent-color)] leading-tight">
                +{toArabicNumerals(studentsCount)}
              </span>
              <span className="text-[11px] font-bold text-[var(--text-muted)]">
                طالب
              </span>
            </div>
          )}
        </div>

        {/* 4. CTA Button */}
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
