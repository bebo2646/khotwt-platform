const https = require('https');
const http = require('http');

const DEFAULT_HOST = 'https://manst-khatwtak.vercel.app';
const HOST = (process.env.VITE_SITE_URL || process.env.SITE_URL || DEFAULT_HOST).replace(/\/+$/, '');
const API_URL = (process.env.VITE_API_URL || process.env.API_URL || 'https://khotwt-platform-production.up.railway.app/api').replace(/\/+$/, '');
const GSC_VERIFICATION = (process.env.VITE_GSC_VERIFICATION || '').trim();

const BRAND_NAME_AR = 'خطوتك';
const BRAND_FULL_AR = 'منصة خطوتك';
const BRAND_NAME_EN = 'Khatwtak';
const BRAND_ALTERNATE_NAMES = ['منصة خطوتك', 'Khatwtak', 'Khotwtak'];
const DEFAULT_OG_IMAGE = `${HOST}/og-image.jpg`;
const ORGANIZATION_LOGO_URL = `${HOST}/icons/icon-512x512.png`;
const SOCIAL_PROFILES = [
  'https://www.facebook.com/profile.php?id=61591376162499',
];

const SUBJECT_LABELS = {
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
};

const GRADE_LABELS = {
  first_preparatory: 'الصف الأول الإعدادي',
  second_preparatory: 'الصف الثاني الإعدادي',
  third_preparatory: 'الصف الثالث الإعدادي',
  first_prep: 'الصف الأول الإعدادي',
  second_prep: 'الصف الثاني الإعدادي',
  third_prep: 'الصف الثالث الإعدادي',
  first_secondary: 'الصف الأول الثانوي',
  second_secondary: 'الصف الثاني الثانوي',
  third_secondary: 'الصف الثالث الثانوي',
  general: 'عام / جميع المراحل',
  alfrkh_alaoly: 'الفرقة الأولى',
  alfrkh_altany: 'الفرقة الثانية',
  alfrkh_altalth: 'الفرقة الثالثة',
  alfrkh_alrabaa: 'الفرقة الرابعة',
};

function fetchJSON(url, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    const req = client.get(url, { timeout: timeoutMs }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`API HTTP ${res.statusCode} (${url})`));
        return;
      }
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('timeout', () => {
      req.destroy(new Error(`Request timeout (${url})`));
    });
    req.on('error', (err) => reject(err));
  });
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function toAbsoluteUrl(urlOrPath) {
  if (!urlOrPath) return HOST;
  const trimmed = String(urlOrPath).trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${HOST}/${trimmed.replace(/^\/+/, '')}`;
}

function formatSubjectList(subjectStr, options = {}) {
  if (!subjectStr) return [];
  const rawParts = String(subjectStr)
    .split(/[,،/|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (rawParts.length === 0) return [];

  const normalizedBio = (options.bio || '').replace(/\s+/g, ' ').trim();
  const knownLabels = [];
  const fallbackLabels = [];

  for (const part of rawParts) {
    const cleanPart = part.replace(/\s+/g, ' ').trim();
    if (!cleanPart) continue;
    const slugKey = cleanPart.toLowerCase().replace(/[\s-]+/g, '_');
    if (SUBJECT_LABELS[slugKey]) {
      knownLabels.push(SUBJECT_LABELS[slugKey]);
      continue;
    }
    if (normalizedBio && cleanPart === normalizedBio) continue;
    const wordCount = cleanPart.split(/\s+/).length;
    if (rawParts.length > 1 && wordCount > 3) continue;

    if (/[\u0600-\u06FF]/.test(cleanPart)) {
      fallbackLabels.push(cleanPart);
    } else if (/^[a-z0-9_-]+$/i.test(cleanPart)) {
      fallbackLabels.push(cleanPart.replace(/[_-]+/g, ' '));
    } else {
      fallbackLabels.push(cleanPart);
    }
  }

  const combined = knownLabels.length > 0
    ? [...knownLabels, ...fallbackLabels.filter((l) => /[\u0600-\u06FF]/.test(l) && l.split(/\s+/).length <= 3)]
    : fallbackLabels;
  return [...new Set(combined)];
}

function cleanSubjectName(subjectStr, options = {}) {
  const list = formatSubjectList(subjectStr, options);
  if (list.length === 0) return options.fallback ?? 'المواد الدراسية';
  return list.join(options.separator ?? ' و ');
}

function cleanGradeName(gradeStr) {
  if (!gradeStr) return '';
  const trimmed = String(gradeStr).trim();
  if (!trimmed) return '';
  if (/[\u0600-\u06FF]/.test(trimmed)) return trimmed;
  const normalized = trimmed.toLowerCase().replace(/[\s-]+/g, '_');
  return GRADE_LABELS[normalized] || trimmed;
}

function formatExperience(raw) {
  if (!raw) return '';
  const trimmed = String(raw).replace(/\s+/g, ' ').trim();
  if (!trimmed) return '';
  const asciiDigits = trimmed.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  if (/^[\d\s\-_.]+$/.test(asciiDigits)) return '';
  if (/^(test|testing|تيست|تجربة|none|null|n\/a)$/i.test(asciiDigits)) return '';

  const shortYearsMatch = asciiDigits.match(
    /^(?:خبر[ةه]\s*)?(\d{1,2})\s*(?:سن(?:ة|ه|وات|ين)|عام(?:اً|ا)?|أعوام|اعوام)(?:\s*خبر[ةه])?\.?$/i
  );
  if (shortYearsMatch) {
    const n = parseInt(shortYearsMatch[1], 10);
    if (!Number.isFinite(n) || n <= 0 || n > 60) return '';
    if (n === 1) return 'سنة خبرة';
    if (n === 2) return 'سنتان خبرة';
    if (n >= 3 && n <= 10) return `${n} سنوات خبرة`;
    return `${n} سنة خبرة`;
  }

  if (/[\u0600-\u06FF]/.test(trimmed) && trimmed.length >= 4) {
    return trimmed
      .replace(/\bخبره\b/g, 'خبرة')
      .replace(/\bسنه\b/g, 'سنة')
      .replace(/\.+$/, '')
      .trim();
  }
  return '';
}

function formatTeacherDisplayName(name) {
  if (!name) return '';
  const trimmed = String(name).replace(/\s+/g, ' ').trim();
  if (/^(مستر|أستاذ|أ\.|دكتور|د\.|د\/|مهندس|باشمهندس)\s+/u.test(trimmed)) {
    return trimmed;
  }
  return `مستر ${trimmed}`;
}

const TEST_TEXT_PATTERN = /(^|\s)(test|testing|dummy|placeholder|تيست)(\s|$)/i;

function isIncompleteOrTestCourse(course) {
  if (!course) return true;
  const title = (course.title || '').replace(/\s+/g, ' ').trim();
  const desc = (course.description || '').replace(/\s+/g, ' ').trim();
  const teacherName = (course.teacher?.name || '').replace(/\s+/g, ' ').trim();

  if (!title || title.length < 3) return true;
  if (/^[\d\s\-_.]+$/.test(title)) return true;
  if (TEST_TEXT_PATTERN.test(title) || TEST_TEXT_PATTERN.test(desc) || TEST_TEXT_PATTERN.test(teacherName)) return true;
  if (desc && /^[\d\s\-_.]+$/.test(desc)) return true;
  if (!/[\u0600-\u06FF]/.test(title) && title.length <= 6 && (!desc || desc.length < 15)) return true;
  return false;
}

function isIncompleteOrTestTeacher(teacher) {
  if (!teacher) return true;
  const name = (teacher.name || '').replace(/\s+/g, ' ').trim();
  const bio = (teacher.bio || '').replace(/\s+/g, ' ').trim();
  const exp = (teacher.experience || '').replace(/\s+/g, ' ').trim();

  if (!name || name.length < 3) return true;
  if (/^[\d\s\-_.]+$/.test(name)) return true;
  if (TEST_TEXT_PATTERN.test(name) || TEST_TEXT_PATTERN.test(bio)) return true;
  const bioIsDigits = Boolean(bio) && /^[\d\s\-_.]+$/.test(bio);
  const expIsDigits = Boolean(exp) && /^[\d\s\-_.]+$/.test(exp);
  if ((bioIsDigits || expIsDigits) && !teacher.avatar && !(teacher.courses_count || teacher.published_courses_count)) {
    return true;
  }
  return false;
}

function truncateDescription(text, maxLen = 160) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

function toLastMod(dateVal) {
  if (dateVal) {
    const parsed = new Date(dateVal);
    if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 2020) {
      return parsed.toISOString().split('T')[0];
    }
  }
  return new Date().toISOString().split('T')[0];
}

function getSafeMediaUrl(url) {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/storage')) {
    const apiBase = API_URL.replace(/\/api$/, '');
    return `${apiBase}${trimmed}`;
  }
  return toAbsoluteUrl(trimmed);
}

module.exports = {
  HOST,
  API_URL,
  GSC_VERIFICATION,
  BRAND_NAME_AR,
  BRAND_FULL_AR,
  BRAND_NAME_EN,
  BRAND_ALTERNATE_NAMES,
  DEFAULT_OG_IMAGE,
  ORGANIZATION_LOGO_URL,
  SOCIAL_PROFILES,
  SUBJECT_LABELS,
  GRADE_LABELS,
  fetchJSON,
  escapeHtml,
  toAbsoluteUrl,
  formatSubjectList,
  cleanSubjectName,
  cleanGradeName,
  formatExperience,
  formatTeacherDisplayName,
  isIncompleteOrTestCourse,
  isIncompleteOrTestTeacher,
  truncateDescription,
  toLastMod,
  getSafeMediaUrl,
};
