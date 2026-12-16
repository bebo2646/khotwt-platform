import React from 'react'
import { BookOpen, GraduationCap, User as UserIcon } from 'lucide-react'
import { ensureHttps } from '../../utils/urls'

const AVATAR_PALETTES = [
  'from-[#6D5DFC] to-[#4a2ee0]',
  'from-[#40c9ff] to-[#6D5DFC]',
  'from-[#3ddc97] to-[#0ea5e9]',
  'from-[#6366f1] to-[#8b5cf6]',
  'from-[#0ea5e9] to-[#4f46e5]',
  'from-[#10b981] to-[#0284c7]',
]

const COVER_PALETTES = [
  'linear-gradient(135deg, #2a1a80 0%, #141832 100%)',
  'linear-gradient(135deg, #1e3a8a 0%, #0f172a 100%)',
  'linear-gradient(135deg, #3b1d78 0%, #161a3d 100%)',
  'linear-gradient(135deg, #0c4a6e 0%, #0b132b 100%)',
  'linear-gradient(135deg, #134e4a 0%, #0f172a 100%)',
]

export function getNameInitial(name?: string | null): string {
  if (!name) return 'م'
  const cleaned = name
    .replace(/^(أستاذة?|دكتور(?:ة)?|مستر|مس|باشمهندس|مهندس(?:ة)?|أ\s*\/|د\s*\/|م\s*\/|أ\.|د\.|م\.)\s*/i, '')
    .trim()
  return cleaned ? cleaned.charAt(0) : name.charAt(0) || 'م'
}

interface SafeAvatarProps {
  src?: string | null
  name?: string | null
  id?: number
  alt?: string
  className?: string
  imgClassName?: string
  textClassName?: string
  showSubtitle?: boolean
  loading?: 'lazy' | 'eager'
  width?: number
  height?: number
}

/**
 * Neutral, zero-CLS avatar component with automatic broken-image fallback.
 * Never falls back to og-image.jpg or generic stock photos.
 */
export function SafeAvatar({
  src,
  name,
  id = 0,
  alt,
  className = 'w-12 h-12 rounded-full',
  imgClassName = 'w-full h-full object-cover object-top',
  textClassName = 'text-base',
  showSubtitle = false,
  loading = 'lazy',
  width,
  height,
}: SafeAvatarProps) {
  const [errored, setErrored] = React.useState(false)

  React.useEffect(() => {
    setErrored(false)
  }, [src])

  const cleanSrc = src && typeof src === 'string' && src.trim() && !src.includes('og-image') ? ensureHttps(src.trim()) : ''
  const palette = AVATAR_PALETTES[Math.abs(id || 0) % AVATAR_PALETTES.length]
  const initial = getNameInitial(name)

  if (cleanSrc && !errored) {
    return (
      <div className={`relative overflow-hidden bg-[var(--card-inner-bg)] shrink-0 ${className}`}>
        <img
          src={cleanSrc}
          alt={alt || (name ? `صورة ${name}` : 'صورة المعلم')}
          width={width}
          height={height}
          loading={loading}
          decoding="async"
          onError={() => setErrored(true)}
          className={imgClassName}
        />
      </div>
    )
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${palette} flex flex-col items-center justify-center shrink-0 select-none ${className}`}
      aria-label={alt || name || 'صورة افتراضية'}
      role="img"
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.18),transparent_65%)] pointer-events-none" />
      {name ? (
        <span className={`font-black text-white drop-shadow-sm relative z-10 leading-none ${textClassName}`}>
          {initial}
        </span>
      ) : (
        <UserIcon className="w-1/2 h-1/2 text-white/80 relative z-10" />
      )}
      {showSubtitle && (
        <span className="text-white/85 text-[11px] font-bold mt-2 relative z-10 flex items-center gap-1">
          <GraduationCap className="w-3.5 h-3.5" />
          <span>معلم على خطوتك</span>
        </span>
      )}
    </div>
  )
}

interface SafeCourseCoverProps {
  src?: string | null
  title: string
  id?: number
  subjectLabel?: string
  className?: string
  imgClassName?: string
  overlayOpacityClass?: string
  loading?: 'lazy' | 'eager'
  fetchPriority?: 'high' | 'low' | 'auto'
  width?: number
  height?: number
}

/**
 * Neutral, zero-CLS course cover image with clean branded gradient fallback.
 * Never falls back to generic Unsplash placeholders or og-image.jpg.
 */
export function SafeCourseCover({
  src,
  title,
  id = 0,
  subjectLabel,
  className = 'w-full h-full',
  imgClassName = 'w-full h-full object-cover object-center',
  overlayOpacityClass = '',
  loading = 'lazy',
  fetchPriority,
  width,
  height,
}: SafeCourseCoverProps) {
  const [errored, setErrored] = React.useState(false)

  React.useEffect(() => {
    setErrored(false)
  }, [src])

  const isInvalidPlaceholder =
    !src ||
    typeof src !== 'string' ||
    !src.trim() ||
    src.includes('unsplash.com') ||
    src.includes('og-image')

  const cleanSrc = !isInvalidPlaceholder ? ensureHttps(src.trim()) : ''
  const bgGradient = COVER_PALETTES[Math.abs(id || 0) % COVER_PALETTES.length]

  if (cleanSrc && !errored) {
    return (
      <img
        src={cleanSrc}
        alt={`غلاف كورس ${title}`}
        width={width}
        height={height}
        loading={loading}
        decoding="async"
        {...(fetchPriority ? { fetchPriority } : {})}
        onError={() => setErrored(true)}
        className={`${imgClassName} ${overlayOpacityClass}`}
      />
    )
  }

  return (
    <div
      style={{ background: bgGradient }}
      className={`relative flex flex-col items-center justify-center text-center p-4 overflow-hidden select-none ${className}`}
      aria-label={`غلاف كورس ${title}`}
      role="img"
    >
      <div
        className="absolute inset-0 opacity-15 pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(circle, #ffffff 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      />
      <div className="relative z-10 w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-[#40c9ff] mb-2">
        <BookOpen className="w-6 h-6" />
      </div>
      {subjectLabel && (
        <span className="relative z-10 text-[11px] font-bold text-[#c6c9ea] px-2.5 py-0.5 rounded-full bg-white/10 border border-white/10">
          {subjectLabel}
        </span>
      )}
    </div>
  )
}
