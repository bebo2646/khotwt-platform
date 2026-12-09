import React from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle, Clock, Calendar, Code, Monitor, Database, Atom, Globe, Megaphone, BookOpen } from 'lucide-react'
import { getCourseDisplayPrice } from '../../utils/pricing'
import { ensureHttps } from '../../utils/urls'
import { useTaxonomyStore } from '../../store/taxonomyStore'
import { toArabicNumerals, formatCurrencyEGP } from '../../utils/formatters'

interface CourseCardProps {
  id: number
  title: string
  description?: string
  coverImage?: string
  price: string | number
  subject?: string
  teacherName?: string
  teacherAvatar?: string
  teacherSlug?: string
  teacherId?: number
  isSubscribed?: boolean
  progressPercentage?: number
  lessonsCount?: number
  slug?: string
  enableDiscount?: boolean
  discountType?: 'percentage' | 'fixed'
  discountValue?: string | number
  finalPrice?: string | number
  grade?: string
  availability?: 'online' | 'center' | 'both'
  isBundle?: boolean
  childCourses?: Array<{ id: number; title: string; price?: number | string; final_price?: number | string }>
  bundleOriginalPrice?: number | string | null
  bundleSavings?: number | string | null
  durationText?: string
  levelBadge?: string
  scheduleText?: string
}

const SUBJECT_GRADIENTS: Record<string, { bg: string; icon: any }> = {
  programming: { bg: 'linear-gradient(135deg, #4a2ee0 0%, #1a1440 100%)', icon: Code },
  web: { bg: 'linear-gradient(135deg, #0284c7 0%, #082f49 100%)', icon: Monitor },
  sql: { bg: 'linear-gradient(135deg, #7c3aed 0%, #2e1065 100%)', icon: Database },
  database: { bg: 'linear-gradient(135deg, #7c3aed 0%, #2e1065 100%)', icon: Database },
  physics: { bg: 'linear-gradient(135deg, #2563eb 0%, #172554 100%)', icon: Atom },
  english: { bg: 'linear-gradient(135deg, #059669 0%, #022c22 100%)', icon: Globe },
  languages: { bg: 'linear-gradient(135deg, #059669 0%, #022c22 100%)', icon: Globe },
  marketing: { bg: 'linear-gradient(135deg, #ea580c 0%, #431407 100%)', icon: Megaphone },
  business: { bg: 'linear-gradient(135deg, #ea580c 0%, #431407 100%)', icon: Megaphone },
}

const DEFAULT_GRADIENTS = [
  { bg: 'linear-gradient(135deg, #4a2ee0 0%, #1a1440 100%)', icon: Code },
  { bg: 'linear-gradient(135deg, #0284c7 0%, #082f49 100%)', icon: Monitor },
  { bg: 'linear-gradient(135deg, #7c3aed 0%, #2e1065 100%)', icon: Database },
  { bg: 'linear-gradient(135deg, #2563eb 0%, #172554 100%)', icon: Atom },
  { bg: 'linear-gradient(135deg, #059669 0%, #022c22 100%)', icon: Globe },
  { bg: 'linear-gradient(135deg, #ea580c 0%, #431407 100%)', icon: Megaphone },
]

export default function CourseCard({
  id,
  title,
  description,
  coverImage,
  price,
  subject = '',
  teacherName,
  teacherAvatar,
  teacherSlug,
  teacherId,
  isSubscribed = false,
  progressPercentage,
  lessonsCount,
  slug,
  enableDiscount = false,
  discountType = 'percentage',
  discountValue = 0,
  finalPrice = 0,
  grade,
  availability,
  isBundle = false,
  childCourses,
  bundleOriginalPrice,
  bundleSavings,
  durationText,
  levelBadge,
  scheduleText,
}: CourseCardProps) {
  const [imgError, setImgError] = React.useState(false)
  const courseUrl = `/course/${slug || id}`

  const standardPricing = getCourseDisplayPrice({
    price,
    enable_discount: enableDiscount,
    discount_type: discountType,
    discount_value: discountValue,
    final_price: finalPrice,
  })

  const numFinalPrice = Number(finalPrice || price || 0)
  const numOriginalPrice = Number(price || 0)
  const numBundleOriginal = Number(bundleOriginalPrice || (childCourses ? childCourses.reduce((acc, c) => acc + Number(c.final_price || c.price || 0), 0) : 0))
  const numBundleSavings = Number(bundleSavings || Math.max(0, numBundleOriginal - numFinalPrice))
  const isBundleWithSavings = isBundle && numBundleOriginal > numFinalPrice && numBundleOriginal > 0

  const hasDiscount = isBundleWithSavings || standardPricing.hasDiscount || (numOriginalPrice > numFinalPrice && numFinalPrice > 0)
  const originalDisplayPrice = isBundleWithSavings ? numBundleOriginal : (numOriginalPrice > numFinalPrice ? numOriginalPrice : null)

  // Gradient styling based on subject or id
  const subKey = (subject || '').toLowerCase()
  const matchedTheme = SUBJECT_GRADIENTS[subKey] || DEFAULT_GRADIENTS[Math.abs(id || 0) % DEFAULT_GRADIENTS.length]
  const CornerIcon = matchedTheme.icon

  // Clean duration and badges
  const computedDuration = durationText || (lessonsCount ? `${toArabicNumerals(lessonsCount)} محاضرة` : '٣ شهور')
  const computedLevel = levelBadge || (grade ? (useTaxonomyStore.getState().getGradeName(grade) || grade) : 'للمبتدئين فقط')

  return (
    <div
      data-course-id={id}
      className="group relative rounded-[24px] bg-[var(--card-bg)] border border-[var(--border-color)] overflow-hidden shadow-[var(--card-shadow)] hover:-translate-y-1.5 hover:shadow-[var(--card-shadow-hover)] hover:border-[var(--primary-color)]/30 transition-all duration-300 flex flex-col justify-between h-full select-none"
      dir="rtl"
    >
      {/* 1. Poster Area (Increased by ~30-33%: 165px -> 215px/220px with consistent 16:10 aspect ratio) */}
      <Link
        to={courseUrl}
        className="relative w-full h-[215px] sm:h-[220px] aspect-[16/10] overflow-hidden block shrink-0"
        style={{ background: matchedTheme.bg }}
      >
        {/* Actual uploaded course thumbnail */}
        {coverImage && !imgError && (
          <img
            src={ensureHttps(coverImage)}
            alt={title}
            className="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
            onError={() => setImgError(true)}
            loading="lazy"
          />
        )}

        {/* Large semi-transparent corner SVG icon - fallback only when no cover image */}
        {(!coverImage || imgError) && (
          <div className="absolute -left-3 -bottom-3 text-white/10 pointer-events-none group-hover:scale-110 group-hover:text-white/15 transition-all duration-500">
            <CornerIcon className="w-28 h-28 stroke-[1.5]" />
          </div>
        )}

        {/* Top Right Duration Badge */}
        <div className="absolute top-3 right-3 px-3 py-1 bg-black/60 backdrop-blur-md rounded-full border border-white/10 text-[11px] font-bold text-[#eef0ff] flex items-center gap-1.5 z-10 shadow-sm">
          <Clock className="w-3.5 h-3.5 text-[#40c9ff]" />
          <span>{computedDuration}</span>
        </div>

        {/* Bottom Right Level / Topic Badge */}
        <div className="absolute bottom-3 right-3 px-3 py-0.5 bg-black/50 backdrop-blur-md rounded-full border border-white/10 text-[10.5px] font-bold text-[#ffd166] z-10 shadow-sm">
          <span>{computedLevel}</span>
        </div>

        {/* Subscribed Badge */}
        {isSubscribed && (
          <div className="absolute top-3 left-3 px-3 py-1 bg-emerald-500/90 backdrop-blur-md text-white rounded-full text-[10px] font-black shadow-lg flex items-center gap-1 z-10 border border-emerald-400/30">
            <CheckCircle className="w-3 h-3" />
            <span>مشترك ✓</span>
          </div>
        )}
      </Link>

      {/* 2. Card Body */}
      <div className="p-5 flex flex-col justify-between flex-grow space-y-3.5">
        
        {/* Title */}
        <div>
          <h3 className="font-extrabold text-[16px] sm:text-[17px] text-[var(--text-color)] group-hover:text-[var(--primary-color)] transition-colors duration-200 line-clamp-2 leading-snug min-h-[44px]">
            <Link to={courseUrl}>
              {title}
            </Link>
          </h3>
        </div>

        {/* Schedule & Lectures info with Gray SVG Icons */}
        <div className="space-y-1.5 text-[12.5px] text-[var(--text-muted)] font-medium border-t border-[var(--border-color)] pt-2.5">
          <div className="flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <span className="truncate">{scheduleText || (teacherName ? `مع ${teacherName}` : 'مواعيد مرنة أسبوعيًا')}</span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <span>{lessonsCount ? `${toArabicNumerals(lessonsCount)} محاضرة مباشرة + تسجيلات` : 'محاضرات مباشرة + تسجيلات كاملة'}</span>
          </div>
        </div>

        {/* Price Row */}
        <div className="flex items-baseline flex-wrap gap-2.5 pt-1">
          <span className="text-[21px] font-black text-[var(--accent-color)] tabular-money">
            {formatCurrencyEGP(numFinalPrice, { freeLabel: 'مجاني' })}
          </span>
          {hasDiscount && originalDisplayPrice && (
            <span className="text-[13px] font-semibold text-[var(--danger-color)] line-through">
              بدلًا من <span className="tabular-money">{formatCurrencyEGP(originalDisplayPrice)}</span>
            </span>
          )}
        </div>

        {/* Tagline / Description + Link */}
        <div className="text-[12.5px] text-[var(--text-muted)] font-medium leading-relaxed">
          <p className="line-clamp-1">
            {description || 'ابدأ رحلة التعلّم واستفد من الشروحات والتطبيقات العملية..'}
          </p>
          <Link to={courseUrl} className="text-[var(--primary-color)] hover:text-[var(--accent-color)] font-bold text-xs inline-block mt-0.5 hover:underline">
            عرض باقي التفاصيل...
          </Link>
        </div>

        {/* Subscribed Progress (if applicable) */}
        {isSubscribed && progressPercentage !== undefined && (
          <div className="w-full space-y-1 pt-1 border-t border-[var(--border-color)]">
            <div className="flex justify-between text-[11px] font-bold text-[var(--text-muted)]">
              <span>نسبة الإنجاز:</span>
              <span className="text-[var(--accent-color)]">{toArabicNumerals(progressPercentage)}%</span>
            </div>
            <div className="w-full bg-[var(--card-inner-bg)] rounded-full h-1.5 overflow-hidden">
              <div 
                style={{ width: `${progressPercentage}%` }} 
                className="bg-gradient-to-r from-[var(--primary-color)] to-[var(--accent-color)] h-full rounded-full transition-all duration-500"
              />
            </div>
          </div>
        )}

        {/* Two Stacked Full-Width Buttons */}
        <div className="space-y-2 pt-2">
          {/* Top Button: Outlined */}
          <Link
            to={courseUrl}
            className="block w-full py-2.5 rounded-xl border border-[var(--primary-color)] text-[var(--primary-color)] font-black text-xs sm:text-[13px] text-center hover:bg-gradient-to-r hover:from-[var(--primary-color)] hover:to-[var(--primary-dark)] hover:text-white hover:border-transparent transition-all duration-200 shadow-sm"
          >
            الدخول للكورس
          </Link>

          {/* Bottom Button: Filled Purple Gradient */}
          <Link
            to={courseUrl}
            className="block w-full py-2.5 rounded-xl bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white font-black text-xs sm:text-[13px] text-center shadow-[0_6px_20px_var(--glow-color)] hover:brightness-110 active:scale-98 transition-all duration-200"
          >
            {isSubscribed ? 'متابعة الكورس الآن' : 'الإشتراك في الكورس !'}
          </Link>
        </div>

      </div>
    </div>
  )
}
