/**
 * Centralized formatting and translation utilities for Khotwt Platform.
 * Converts raw backend enum/slug values (e.g. 'third_secondary', 'first_prep', 'physics')
 * into user-facing Arabic labels.
 */

import { useTaxonomyStore } from '../store/taxonomyStore'

export const GRADE_LABELS: Record<string, string> = {
  // Secondary Stage (المرحلة الثانوية)
  third_secondary: 'الصف الثالث الثانوي',
  third_sec: 'الصف الثالث الثانوي',
  '3rd_secondary': 'الصف الثالث الثانوي',
  '3_secondary': 'الصف الثالث الثانوي',
  sec_3: 'الصف الثالث الثانوي',
  secondary_3: 'الصف الثالث الثانوي',

  second_secondary: 'الصف الثاني الثانوي',
  second_sec: 'الصف الثاني الثانوي',
  '2nd_secondary': 'الصف الثاني الثانوي',
  '2_secondary': 'الصف الثاني الثانوي',
  sec_2: 'الصف الثاني الثانوي',
  secondary_2: 'الصف الثاني الثانوي',

  first_secondary: 'الصف الأول الثانوي',
  first_sec: 'الصف الأول الثانوي',
  '1st_secondary': 'الصف الأول الثانوي',
  '1_secondary': 'الصف الأول الثانوي',
  sec_1: 'الصف الأول الثانوي',
  secondary_1: 'الصف الأول الثانوي',
  'alsf-alaol-bkalorya': 'الصف الأول بكالوريا',
  alsf_alaol_bkalorya: 'الصف الأول بكالوريا',

  secondary: 'المرحلة الثانوية',

  // Preparatory Stage (المرحلة الإعدادية)
  third_preparatory: 'الصف الثالث الإعدادي',
  third_prep: 'الصف الثالث الإعدادي',
  '3rd_prep': 'الصف الثالث الإعدادي',
  '3_prep': 'الصف الثالث الإعدادي',
  prep_3: 'الصف الثالث الإعدادي',

  second_preparatory: 'الصف الثاني الإعدادي',
  second_prep: 'الصف الثاني الإعدادي',
  '2nd_prep': 'الصف الثاني الإعدادي',
  '2_prep': 'الصف الثاني الإعدادي',
  prep_2: 'الصف الثاني الإعدادي',

  first_preparatory: 'الصف الأول الإعدادي',
  first_prep: 'الصف الأول الإعدادي',
  '1st_prep': 'الصف الأول الإعدادي',
  '1_prep': 'الصف الأول الإعدادي',
  prep_1: 'الصف الأول الإعدادي',

  preparatory: 'المرحلة الإعدادية',
  prep: 'المرحلة الإعدادية',

  // Primary Stage (المرحلة الابتدائية)
  sixth_primary: 'الصف السادس الابتدائي',
  '6th_primary': 'الصف السادس الابتدائي',
  primary_6: 'الصف السادس الابتدائي',

  fifth_primary: 'الصف الخامس الابتدائي',
  '5th_primary': 'الصف الخامس الابتدائي',
  primary_5: 'الصف الخامس الابتدائي',

  fourth_primary: 'الصف الرابع الابتدائي',
  '4th_primary': 'الصف الرابع الابتدائي',
  primary_4: 'الصف الرابع الابتدائي',

  third_primary: 'الصف الثالث الابتدائي',
  '3rd_primary': 'الصف الثالث الابتدائي',
  primary_3: 'الصف الثالث الابتدائي',

  second_primary: 'الصف الثاني الابتدائي',
  '2nd_primary': 'الصف الثاني الابتدائي',
  primary_2: 'الصف الثاني الابتدائي',

  first_primary: 'الصف الأول الابتدائي',
  '1st_primary': 'الصف الأول الابتدائي',
  primary_1: 'الصف الأول الابتدائي',

  primary: 'المرحلة الابتدائية',

  // University years (المرحلة الجامعية)
  'alfrkh-alaoly': 'الفرقة الأولى',
  alfrkh_alaoly: 'الفرقة الأولى',
  'alfrkh-altany': 'الفرقة الثانية',
  alfrkh_altany: 'الفرقة الثانية',
  'alfrkh-altalh': 'الفرقة الثالثة',
  alfrkh_altalh: 'الفرقة الثالثة',
  'alfrkh-alrabaah': 'الفرقة الرابعة',
  alfrkh_alrabaah: 'الفرقة الرابعة',
  university: 'المرحلة الجامعية',
  faclty: 'المرحلة الجامعية',
  general: 'المرحلة العامة',
}

export const SUBJECT_LABELS: Record<string, string> = {
  chemistry: 'الكيمياء',
  physics: 'الفيزياء',
  biology: 'الأحياء',
  integrated_science: 'العلوم المتكاملة',
  science: 'العلوم',
  math: 'الرياضيات',
  mathematics: 'الرياضيات',
  pure_math: 'الرياضيات البحتة',
  applied_math: 'الرياضيات التطبيقية',
  arabic: 'اللغة العربية',
  english: 'اللغة الإنجليزية',
  french: 'اللغة الفرنسية',
  german: 'اللغة الألمانية',
  italian: 'اللغة الإيطالية',
  geology: 'الجيولوجيا والعلوم البيئية',
  history: 'التاريخ',
  geography: 'الجغرافيا',
  philosophy: 'الفلسفة والمنطق',
  psychology: 'علم النفس والاجتماع',
  kanon: 'القانون',
  law: 'القانون',
  programming: 'البرمجة',
  tech: 'التكنولوجيا',
  web_dev: 'تطوير المواقع',
  frontend: 'تطوير الواجهات',
  backend: 'تطوير الخلفيات',
  mobile_dev: 'تطوير تطبيقات الموبايل',
  python_ai: 'بايثون والذكاء الاصطناعي',
  cybersecurity: 'الأمن السيبراني',
  business: 'التجارة والأعمال',
  ecommerce: 'التجارة الإلكترونية',
  project_mgmt: 'إدارة المشاريع',
  accounting: 'المحاسبة والمالية',
  entrepreneurship: 'ريادة الأعمال',
  design: 'التصميم والإبداع',
  ui_ux: 'تصميم الواجهات UI/UX',
  graphic_design: 'التصميم الجرافيكي',
  motion_graphics: 'المونتاج والموشن جرافيك',
  '3d_modeling': 'النمذجة ثلاثية الأبعاد',
  languages: 'اللغات والترجمة',
  english_business: 'الإنجليزية للأعمال',
  ielts_toefl: 'تحضير الآيلتس والتوفل',
  marketing: 'التسويق الرقمي',
  social_media: 'التسويق عبر السوشيال ميديا',
  seo: 'تحسين محركات البحث SEO',
  digital_ads: 'الإعلانات الممولة',
  skills: 'المهارات المهنية',
  freelancing: 'العمل الحر',
  soft_skills: 'مهارات التواصل',
  public_speaking: 'الإلقاء والخطابة',
  all: 'جميع المواد الدراسية',
}

export const EXAM_STATUS_LABELS: Record<string, string> = {
  started: 'جاري الحل',
  submitted: 'تم التسليم',
  graded: 'تم التصحيح',
  timed_out: 'انتهى الوقت',
  terminated: 'تم الإنهاء (مخالفة)',
}

export function normalizeStageName(name?: string | null): string {
  if (!name) return ''
  const trimmed = String(name).trim()
  if (trimmed === 'المرحلة الجامعيه') return 'المرحلة الجامعية'
  return trimmed
}

/**
 * Formats a raw grade slug or enum into its canonical Arabic name.
 * e.g., 'third_secondary' -> 'الصف الثالث الثانوي'
 * e.g., 'third_prep' -> 'الصف الثالث الإعدادي'
 */
export function formatGradeName(grade?: string | null): string {
  if (!grade) return ''
  const trimmed = grade.trim()
  if (!trimmed) return ''

  // Already in Arabic or contains Arabic characters
  if (/[\u0600-\u06FF]/.test(trimmed)) {
    return trimmed
  }

  const normalized = trimmed.toLowerCase().replace(/[\s-]+/g, '_')
  if (GRADE_LABELS[normalized]) {
    return GRADE_LABELS[normalized]
  }

  // Fallback to taxonomy store if loaded
  try {
    const fromTaxonomy = useTaxonomyStore.getState().getGradeName(trimmed)
    if (fromTaxonomy && fromTaxonomy !== trimmed && /[\u0600-\u06FF]/.test(fromTaxonomy)) {
      return fromTaxonomy
    }
  } catch {
    // Ignore store access errors outside react lifecycle
  }

  return GRADE_LABELS[normalized] || trimmed
}

/**
 * Splits a raw single or multi-value subject string (e.g. "integrated_science,physics"
 * or "math,مع العيادي الرياضه علي الهادي") into clean Arabic subject labels.
 * Discards stray slogans/bio fragments when real subjects are already present.
 */
export function formatSubjectList(
  subject?: string | null,
  options?: { bio?: string | null }
): string[] {
  if (!subject) return []
  const rawParts = String(subject)
    .split(/[,،/|]+/)
    .map((s) => s.trim())
    .filter(Boolean)

  if (rawParts.length === 0) return []

  const normalizedBio = (options?.bio || '').replace(/\s+/g, ' ').trim()
  const knownLabels: string[] = []
  const fallbackLabels: string[] = []

  for (const part of rawParts) {
    const cleanPart = part.replace(/\s+/g, ' ').trim()
    if (!cleanPart) continue

    const slugKey = cleanPart.toLowerCase().replace(/[\s-]+/g, '_')
    if (SUBJECT_LABELS[slugKey]) {
      knownLabels.push(SUBJECT_LABELS[slugKey])
      continue
    }

    // Check taxonomy store if available
    try {
      const fromStore = useTaxonomyStore.getState().getSubjectName(cleanPart)
      if (fromStore && fromStore !== cleanPart && /[\u0600-\u06FF]/.test(fromStore)) {
        knownLabels.push(fromStore)
        continue
      }
    } catch {}

    // Ignore exact bio duplication or long promotional slogans (> 3 words) when embedded in a multi-value field
    if (normalizedBio && cleanPart === normalizedBio) {
      continue
    }
    const wordCount = cleanPart.split(/\s+/).length
    if (rawParts.length > 1 && wordCount > 3) {
      continue
    }

    // Keep clean Arabic subject names; avoid exposing raw lowercase English database slugs if unknown
    if (/[\u0600-\u06FF]/.test(cleanPart)) {
      fallbackLabels.push(cleanPart)
    } else if (/^[a-z0-9_-]+$/i.test(cleanPart)) {
      // Safe fallback for any unmapped slug: humanize gently rather than leaking underscores
      fallbackLabels.push(cleanPart.replace(/[_-]+/g, ' '))
    } else {
      fallbackLabels.push(cleanPart)
    }
  }

  const combined = knownLabels.length > 0 ? [...knownLabels, ...fallbackLabels.filter((l) => /[\u0600-\u06FF]/.test(l) && l.split(/\s+/).length <= 3)] : fallbackLabels
  return Array.from(new Set(combined))
}

/**
 * Formats a raw subject slug or comma-separated subject string into clean Arabic.
 * e.g., 'integrated_science,physics' -> 'العلوم المتكاملة • الفيزياء'
 * e.g., 'kanon' -> 'القانون'
 */
export function formatSubjectName(
  subject?: string | null,
  options?: { separator?: string; fallback?: string; bio?: string | null }
): string {
  const list = formatSubjectList(subject, { bio: options?.bio })
  if (list.length === 0) return options?.fallback ?? ''
  return list.join(options?.separator ?? ' • ')
}

/**
 * Normalizes inconsistent teacher experience strings (e.g. "12 سنه خبره", "3 سنوات",
 * "خبره 5 سنوات", "02") into consistent Arabic ("12 سنة خبرة") or returns "" when
 * empty/invalid so the UI can hide the line cleanly.
 */
export function formatExperience(raw?: string | null): string {
  if (!raw) return ''
  const trimmed = String(raw).replace(/\s+/g, ' ').trim()
  if (!trimmed) return ''

  // Convert Eastern Arabic numerals to ASCII for parsing
  const asciiDigits = trimmed.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))

  // Reject invalid placeholders like "0", "02", "03", "test", "تيست", or purely numeric values without units
  if (/^[\d\s\-_.]+$/.test(asciiDigits)) return ''
  if (/^(test|testing|تيست|تجربة|none|null|n\/a)$/i.test(asciiDigits)) return ''

  // Match simple "<years> سنة/سنوات/سنين خبرة" or "خبرة <years> سنوات"
  const shortYearsMatch = asciiDigits.match(
    /^(?:خبر[ةه]\s*)?(\d{1,2})\s*(?:سن(?:ة|ه|وات|ين)|عام(?:اً|ا)?|أعوام|اعوام)(?:\s*خبر[ةه])?\.?$/i
  )
  if (shortYearsMatch) {
    const n = parseInt(shortYearsMatch[1], 10)
    if (!Number.isFinite(n) || n <= 0 || n > 60) return ''
    if (n === 1) return 'سنة خبرة'
    if (n === 2) return 'سنتان خبرة'
    if (n >= 3 && n <= 10) return `${n} سنوات خبرة`
    return `${n} سنة خبرة`
  }

  // Longer descriptive experience sentence: normalize common spelling variants cleanly
  if (/[\u0600-\u06FF]/.test(trimmed) && trimmed.length >= 4) {
    return trimmed
      .replace(/\bخبره\b/g, 'خبرة')
      .replace(/\bسنه\b/g, 'سنة')
      .replace(/\.+$/, '')
      .trim()
  }

  return ''
}

const TEST_TEXT_PATTERN = /(^|\s)(test|testing|dummy|placeholder|تيست)(\s|$)/i

/**
 * Detects incomplete or test/placeholder courses that should be marked noindex
 * and excluded from sitemaps without deleting production records.
 */
export function isIncompleteOrTestCourse(course?: {
  title?: string | null
  description?: string | null
  teacher?: { name?: string | null } | null
} | null): boolean {
  if (!course) return true
  const title = (course.title || '').replace(/\s+/g, ' ').trim()
  const desc = (course.description || '').replace(/\s+/g, ' ').trim()
  const teacherName = (course.teacher?.name || '').replace(/\s+/g, ' ').trim()

  if (!title || title.length < 3) return true
  if (/^[\d\s\-_.]+$/.test(title)) return true
  if (TEST_TEXT_PATTERN.test(title) || TEST_TEXT_PATTERN.test(desc) || TEST_TEXT_PATTERN.test(teacherName)) return true
  if (desc && /^[\d\s\-_.]+$/.test(desc)) return true
  // Short gibberish latin titles like "jd sj" with no Arabic and no real description
  if (!/[\u0600-\u06FF]/.test(title) && title.length <= 6 && (!desc || desc.length < 15)) return true

  return false
}

/**
 * Detects incomplete or test/placeholder teacher profiles that should be marked noindex
 * and excluded from sitemaps without deleting production records.
 */
export function isIncompleteOrTestTeacher(teacher?: {
  name?: string | null
  bio?: string | null
  experience?: string | null
  avatar?: string | null
  courses_count?: number
  published_courses_count?: number
} | null): boolean {
  if (!teacher) return true
  const name = (teacher.name || '').replace(/\s+/g, ' ').trim()
  const bio = (teacher.bio || '').replace(/\s+/g, ' ').trim()
  const exp = (teacher.experience || '').replace(/\s+/g, ' ').trim()

  if (!name || name.length < 3) return true
  if (/^[\d\s\-_.]+$/.test(name)) return true
  if (TEST_TEXT_PATTERN.test(name) || TEST_TEXT_PATTERN.test(bio)) return true
  // Placeholder bio/experience that are pure digits (e.g. bio "02", exp "03") with no avatar
  const bioIsDigits = Boolean(bio) && /^[\d\s\-_.]+$/.test(bio)
  const expIsDigits = Boolean(exp) && /^[\d\s\-_.]+$/.test(exp)
  if ((bioIsDigits || expIsDigits) && !teacher.avatar && !(teacher.courses_count || teacher.published_courses_count)) {
    return true
  }

  return false
}

/**
 * Formats an exam attempt status into Arabic.
 */
export function formatExamStatus(status?: string | null): string {
  if (!status) return ''
  const normalized = status.trim().toLowerCase()
  return EXAM_STATUS_LABELS[normalized] || status
}

/**
 * Safely parses a date input (string, number, Date) ensuring:
 * - Reject null, undefined, empty, 0, "0", or Unix epoch 1970 artifacts.
 * - Auto-detect and convert timestamps in seconds (10 digits) to milliseconds.
 * - Return null for invalid dates or dates in year 1970 or earlier.
 */
export function parseValidDate(dateVal: any): Date | null {
  if (dateVal === null || dateVal === undefined || dateVal === false) return null

  let date: Date
  if (typeof dateVal === 'number') {
    if (dateVal <= 0) return null
    // If timestamp is in seconds (< 10000000000), convert to milliseconds
    date = new Date(dateVal < 10000000000 ? dateVal * 1000 : dateVal)
  } else if (typeof dateVal === 'string') {
    const trimmed = dateVal.trim()
    if (!trimmed || trimmed === '0' || trimmed.startsWith('1970-01-01') || trimmed.startsWith('0000-00-00')) {
      return null
    }
    // Pure numeric string
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed)
      if (num <= 0) return null
      date = new Date(num < 10000000000 ? num * 1000 : num)
    } else {
      date = new Date(trimmed)
    }
  } else if (dateVal instanceof Date) {
    date = dateVal
  } else {
    return null
  }

  if (isNaN(date.getTime()) || date.getFullYear() <= 1970) {
    return null
  }

  return date
}

/**
 * Formats a submission date in Arabic using the 'Africa/Cairo' timezone.
 * Returns null if the date is invalid or not yet submitted.
 * e.g., '١٠ أكتوبر ٢٠٢٦'
 */
export function formatSubmissionDate(dateVal: any): string | null {
  const date = parseValidDate(dateVal)
  if (!date) return null

  return new Intl.DateTimeFormat('ar-EG', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date)
}

/**
 * Formats a submission date and time in Arabic using the 'Africa/Cairo' timezone.
 * Returns null if the date is invalid or not yet submitted.
 * e.g., '١٠‏/١٠‏/٢٠٢٦، ٠٤:٢٥ ص'
 */
export function formatSubmissionDateTime(dateVal: any): string | null {
  const date = parseValidDate(dateVal)
  if (!date) return null

  return new Intl.DateTimeFormat('ar-EG', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

/**
 * Calculates and formats the duration between started_at and submitted_at into Arabic.
 * Fallback to duration_minutes if available.
 */
export function formatExamDuration(
  startedAt: any,
  submittedAt: any,
  durationMinutes?: number | null
): string | null {
  const start = parseValidDate(startedAt)
  const end = parseValidDate(submittedAt)

  if (start && end) {
    const diffSec = Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000))
    if (diffSec < 60) {
      return `${diffSec} ثانية`
    }
    const mins = Math.floor(diffSec / 60)
    const secs = diffSec % 60
    if (mins < 60) {
      return secs > 0 ? `${mins} دقيقة و ${secs} ثانية` : `${mins} دقيقة`
    }
    const hours = Math.floor(mins / 60)
    const remMins = mins % 60
    return remMins > 0 ? `${hours} ساعة و ${remMins} دقيقة` : `${hours} ساعة`
  }

  if (durationMinutes && durationMinutes > 0) {
    if (durationMinutes < 60) {
      return `${durationMinutes} دقيقة`
    }
    const hours = Math.floor(durationMinutes / 60)
    const remMins = durationMinutes % 60
    return remMins > 0 ? `${hours} ساعة و ${remMins} دقيقة` : `${hours} ساعة`
  }

  return null
}

/**
 * Converts Western digits (0-9) to Eastern Arabic digits (٠-٩).
 */
export function toArabicNumerals(val: string | number | undefined | null): string {
  if (val === undefined || val === null) return ''
  const str = String(val)
  return str.replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[parseInt(d, 10)])
}

/**
 * Formats a numeric value using Western digits (0-9) with comma grouping.
 */
export function formatNumberWestern(
  amount: number | string | undefined | null,
  options?: { minimumFractionDigits?: number; maximumFractionDigits?: number }
): string {
  if (amount === undefined || amount === null || amount === '') return '0'
  const num = typeof amount === 'string' ? Number(amount.replace(/,/g, '')) : Number(amount)
  if (!Number.isFinite(num)) return String(amount)

  const rounded = Math.round(num * 100) / 100
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.0001
  const minFrac = options?.minimumFractionDigits ?? (isWhole ? 0 : 2)
  const maxFrac = options?.maximumFractionDigits ?? (isWhole ? 0 : 2)

  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
  }).format(rounded)
}

/**
 * Single shared money formatter across Khatwtak:
 * - Western digits (0-9) with comma thousands separator
 * - Whole amounts without decimals: 1,300 ج.م
 * - Fractional amounts with exactly two decimals: 649.95 ج.م
 * - Currency symbol (ج.م) after the number
 */
export function formatCurrencyEGP(
  amount: number | string | undefined | null,
  options?: { freeLabel?: string; fromPiasters?: boolean }
): string {
  if (amount === undefined || amount === null || amount === '') {
    return options?.freeLabel ?? '0 ج.م'
  }
  const raw = typeof amount === 'string' ? Number(amount.replace(/,/g, '')) : Number(amount)
  if (!Number.isFinite(raw)) {
    return `${amount} ج.م`
  }
  const value = options?.fromPiasters ? raw / 100 : raw
  if (options?.freeLabel && value === 0) {
    return options.freeLabel
  }
  const formatted = formatNumberWestern(value)
  return `${formatted} ج.م`
}

/**
 * Alias kept for backward compatibility; uses the unified EGP formatter.
 */
export function formatEgp(amount: number | string | undefined | null): string {
  return formatCurrencyEGP(amount)
}

