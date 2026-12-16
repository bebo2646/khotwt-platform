const fs = require('fs');
const path = require('path');
const {
  HOST,
  API_URL,
  GSC_VERIFICATION,
  BRAND_NAME_AR,
  BRAND_FULL_AR,
  BRAND_ALTERNATE_NAMES,
  DEFAULT_OG_IMAGE,
  ORGANIZATION_LOGO_URL,
  SOCIAL_PROFILES,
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
  getSafeMediaUrl,
} = require('./seo-helpers.cjs');

async function fetchWithFallback(endpoint) {
  try {
    return await fetchJSON(`http://127.0.0.1:8000/api${endpoint}`, 3000);
  } catch {
    return await fetchJSON(`${API_URL}${endpoint}`, 15000);
  }
}

async function getPlatformData() {
  let teachers = [];
  let courses = [];
  let departments = [];

  try {
    const res = await fetchWithFallback('/teachers');
    teachers = Array.isArray(res) ? res : (res?.teachers || []);
  } catch (err) {
    console.warn('[Prerender] Could not fetch teachers:', err.message);
  }

  try {
    const res = await fetchWithFallback('/courses');
    courses = Array.isArray(res) ? res : (res?.courses || []);
  } catch (err) {
    console.warn('[Prerender] Could not fetch courses:', err.message);
  }

  try {
    const res = await fetchWithFallback('/departments');
    departments = Array.isArray(res) ? res : (res?.departments || []);
  } catch (err) {
    console.warn('[Prerender] Could not fetch departments:', err.message);
  }

  if (!departments.length) {
    departments = [
      { id: 1, name: 'التعليم المدرسي (إعدادي وثانوي)', slug: 'school', description: 'شروحات المناهج لصفوف الإعدادية والثانوية مع نخبة المعلمين.' },
      { id: 2, name: 'البرمجة والتكنولوجيا', slug: 'tech', description: 'تعلم تطوير الويب والتطبيقات والذكاء الاصطناعي من الصفر.' },
      { id: 3, name: 'التجارة وإدارة الأعمال', slug: 'business', description: 'المحاسبة وريادة الأعمال والتسويق الإلكتروني وإدارة المشروعات.' },
      { id: 4, name: 'التصميم والفنون الرقمية', slug: 'design', description: 'الجرافيك وتجربة المستخدم UI/UX والمونتاج وتحرير الفيديو.' },
      { id: 5, name: 'اللغات والترجمة', slug: 'languages', description: 'إتقان اللغات الأجنبية والمحادثة العملية.' },
    ];
  }

  return { teachers, courses, departments };
}

const HOME_FAQS = [
  {
    q: 'ما هي منصة خطوتك (Khatwtak)؟',
    a: 'منصة خطوتك هي منصة تعليمية مصرية عبر الإنترنت موجهة لطلاب المرحلة الإعدادية والثانوية العامة، توفر كورسات مسجلة عالية الجودة وامتحانات شهرية بتصحيح فوري مع نخبة من المعلمين.',
  },
  {
    q: 'كيف يمكنني شحن محفظتي والاشتراك في الكورسات؟',
    a: 'يمكنك شحن محفظتك مباشرة باستخدام أكواد الشحن مسبقة الدفع عبر صفحة المحفظة في لوحة التحكم، ثم الاشتراك الفوري في أي كورس أو امتحان شهري دون الحاجة لبطاقة بنكية.',
  },
  {
    q: 'كيف يتم عرض المحاضرات وحماية حساب الطالب؟',
    a: 'تُبث جميع المحاضرات المسجلة بجودة عالية وحماية متقدمة عبر Bunny Stream مع تتبع تلقائي لتقدم الطالب، كما يحمي النظام الحساب بتسجيل الدخول من جهاز واحد في الوقت نفسه.',
  },
  {
    q: 'هل توفر المنصة امتحانات دورية ومتابعة لمستوى الطالب؟',
    a: 'نعم، تضم منصة خطوتك امتحانات شهرية واختبارات داخل كل كورس مع تصحيح فوري للأسئلة الموضوعية وعرض تقارير الدرجات للطالب فور الانتهاء.',
  },
];

function renderGlobalNav() {
  return `
    <header class="w-full bg-slate-950/90 border-b border-slate-800 sticky top-0 z-50 backdrop-blur-md" dir="rtl">
      <div class="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between">
        <div class="flex items-center gap-8">
          <a href="/" class="flex items-center gap-3 group" title="الصفحة الرئيسية لمنصة خطوتك">
            <span class="text-2xl font-black bg-gradient-to-r from-brand-primary via-indigo-500 to-brand-secondary bg-clip-text text-transparent">${BRAND_NAME_AR}</span>
            <span class="text-[11px] font-bold text-slate-400 border border-slate-700/60 px-2 py-0.5 rounded-full hidden sm:inline-block">المنصة التعليمية</span>
          </a>
          <nav class="hidden md:flex items-center gap-6 text-sm font-bold text-slate-300" aria-label="القائمة الرئيسية">
            <a href="/" class="hover:text-brand-primary transition-colors">الرئيسية</a>
            <a href="/courses" class="hover:text-brand-primary transition-colors">الكورسات والمراجعات</a>
            <a href="/teachers" class="hover:text-brand-primary transition-colors">نخبة المعلمين</a>
            <a href="/monthly-exams" class="hover:text-brand-primary transition-colors">الامتحانات الشهرية</a>
            <a href="/departments" class="hover:text-brand-primary transition-colors">الأقسام والمجالات</a>
          </nav>
        </div>
        <div class="flex items-center gap-3">
          <a href="/login" class="px-4 py-2 text-xs sm:text-sm font-bold text-slate-200 hover:text-white transition-colors">تسجيل الدخول</a>
          <a href="/register" class="px-4 py-2 bg-brand-primary hover:bg-brand-primary/90 text-white rounded-xl text-xs sm:text-sm font-bold transition-all shadow-md shadow-brand-primary/20">إنشاء حساب جديد</a>
        </div>
      </div>
    </header>
  `;
}

function renderGlobalFooter() {
  return `
    <footer class="w-full bg-slate-950 border-t border-slate-800 text-slate-400 pt-16 pb-12 mt-20" dir="rtl">
      <div class="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-4 gap-10">
        <div class="space-y-4">
          <span class="text-2xl font-black text-white">${BRAND_NAME_AR}</span>
          <p class="text-xs sm:text-sm leading-relaxed text-slate-400">
            منصة خطوتك (Khatwtak) التعليمية في مصر للثانوية العامة والإعدادية: كورسات مسجلة محمية عبر Bunny Stream، امتحانات شهرية بتصحيح فوري، ومحفظة أكواد مسبقة الدفع.
          </p>
        </div>
        <div class="space-y-3">
          <h3 class="text-sm font-bold text-white">روابط سريعة</h3>
          <ul class="space-y-2 text-xs">
            <li><a href="/" class="hover:text-brand-primary transition-colors">الرئيسية</a></li>
            <li><a href="/courses" class="hover:text-brand-primary transition-colors">الكورسات والمراجعات</a></li>
            <li><a href="/teachers" class="hover:text-brand-primary transition-colors">نخبة المعلمين</a></li>
            <li><a href="/departments" class="hover:text-brand-primary transition-colors">الأقسام والمجالات</a></li>
            <li><a href="/monthly-exams" class="hover:text-brand-primary transition-colors">الامتحانات الشهرية</a></li>
          </ul>
        </div>
        <div class="space-y-3">
          <h3 class="text-sm font-bold text-white">المراحل والمواد</h3>
          <ul class="space-y-2 text-xs">
            <li><a href="/grade-1-secondary" class="hover:text-brand-primary transition-colors">الصف الأول الثانوي</a></li>
            <li><a href="/grade-2-secondary" class="hover:text-brand-primary transition-colors">الصف الثاني الثانوي</a></li>
            <li><a href="/grade-3-secondary" class="hover:text-brand-primary transition-colors">الصف الثالث الثانوي (الثانوية العامة)</a></li>
            <li><a href="/chemistry" class="hover:text-brand-primary transition-colors">مادة الكيمياء</a></li>
            <li><a href="/physics" class="hover:text-brand-primary transition-colors">مادة الفيزياء</a></li>
            <li><a href="/arabic" class="hover:text-brand-primary transition-colors">اللغة العربية</a></li>
          </ul>
        </div>
        <div class="space-y-3">
          <h3 class="text-sm font-bold text-white">الحساب والتواصل</h3>
          <ul class="space-y-2 text-xs">
            <li><a href="/login" class="hover:text-brand-primary transition-colors">تسجيل الدخول</a></li>
            <li><a href="/register" class="hover:text-brand-primary transition-colors">إنشاء حساب جديد</a></li>
            <li><a href="/teacher" class="hover:text-brand-primary transition-colors">انضم كمعلم على خطوتك</a></li>
            <li><a href="${SOCIAL_PROFILES[0]}" target="_blank" rel="noopener noreferrer" class="hover:text-brand-primary transition-colors">صفحة خطوتك على فيسبوك</a></li>
          </ul>
        </div>
      </div>
      <div class="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 mt-12 pt-6 border-t border-slate-800/80 text-center text-xs text-slate-500">
        جميع الحقوق محفوظة &copy; ${new Date().getFullYear()} منصة خطوتك التعليمية (Khatwtak).
      </div>
    </footer>
  `;
}

function renderCourseMedia(course, sizeClass = 'w-full h-full object-cover') {
  const src = getSafeMediaUrl(course.cover_image);
  if (src) {
    return `<img src="${escapeHtml(src)}" alt="غلاف كورس ${escapeHtml(course.title)}" width="640" height="360" class="${sizeClass}" loading="lazy" />`;
  }
  const subjectLabel = cleanSubjectName(course.subject, { fallback: 'كورس تعليمي' });
  return `<div class="w-full h-full flex items-center justify-center bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 text-indigo-200 font-bold text-sm px-4 text-center">${escapeHtml(subjectLabel)}</div>`;
}

function renderTeacherAvatar(teacher, sizeClass = 'w-full h-full object-cover') {
  const src = getSafeMediaUrl(teacher.avatar);
  const displayName = formatTeacherDisplayName(teacher.name);
  if (src) {
    return `<img src="${escapeHtml(src)}" alt="صورة ${escapeHtml(displayName)}" width="128" height="128" class="${sizeClass}" loading="lazy" />`;
  }
  const initial = String(teacher.name || 'خ').trim().charAt(0) || 'خ';
  return `<div class="w-full h-full flex items-center justify-center bg-gradient-to-br from-indigo-600/30 to-cyan-500/20 text-white font-black text-2xl">${escapeHtml(initial)}</div>`;
}

function renderCourseCard(c) {
  const slug = encodeURIComponent(String(c.slug || c.id));
  const subject = cleanSubjectName(c.subject, { fallback: 'منهج دراسي' });
  const grade = cleanGradeName(c.grade);
  const desc = c.description ? truncateDescription(c.description, 120) : `كورس ${c.title} في مادة ${subject} على منصة خطوتك التعليمية.`;
  const priceLabel = Number(c.price) > 0 ? `${c.price} ج.م` : 'مجاني';
  return `
    <article class="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden flex flex-col justify-between">
      <div>
        <a href="/course/${slug}" class="block aspect-video w-full bg-slate-800 overflow-hidden">
          ${renderCourseMedia(c)}
        </a>
        <div class="p-5 space-y-2.5">
          <div class="flex flex-wrap gap-2 text-[11px] font-bold">
            <span class="text-brand-primary">${escapeHtml(subject)}</span>
            ${grade ? `<span class="text-slate-400">• ${escapeHtml(grade)}</span>` : ''}
          </div>
          <h3 class="font-black text-lg text-white">
            <a href="/course/${slug}" class="hover:text-brand-primary transition-colors">${escapeHtml(c.title)}</a>
          </h3>
          <p class="text-xs text-slate-400 leading-relaxed">${escapeHtml(desc)}</p>
        </div>
      </div>
      <div class="p-5 pt-3 flex items-center justify-between border-t border-slate-800/60 mt-3">
        <span class="text-sm font-black text-white">${escapeHtml(priceLabel)}</span>
        <a href="/course/${slug}" class="px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold">تفاصيل الكورس</a>
      </div>
    </article>
  `;
}

function renderTeacherCard(t) {
  const slug = encodeURIComponent(String(t.slug || t.id));
  const displayName = formatTeacherDisplayName(t.name);
  const subject = cleanSubjectName(t.subject, { bio: t.bio, fallback: 'المواد الدراسية' });
  const experience = formatExperience(t.experience);
  const bio = (t.bio && !/^[\d\s\-_.]+$/.test(String(t.bio).trim())) ? truncateDescription(t.bio, 110) : '';
  return `
    <article class="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-center space-y-3">
      <a href="/teacher/${slug}" class="block w-24 h-24 mx-auto rounded-full overflow-hidden border-2 border-brand-primary/30">
        ${renderTeacherAvatar(t)}
      </a>
      <h3 class="font-black text-base text-white">
        <a href="/teacher/${slug}" class="hover:text-brand-primary transition-colors">${escapeHtml(displayName)}</a>
      </h3>
      <p class="text-xs text-brand-primary font-bold">مدرس ${escapeHtml(subject)}</p>
      ${experience ? `<p class="text-[11px] text-slate-300 font-semibold">${escapeHtml(experience)}</p>` : ''}
      ${bio ? `<p class="text-xs text-slate-400">${escapeHtml(bio)}</p>` : ''}
      <a href="/teacher/${slug}" class="inline-block px-4 py-1.5 bg-slate-800 text-slate-200 rounded-lg text-xs font-bold">الملف الشخصي</a>
    </article>
  `;
}

function renderHomePage(data) {
  const { teachers, courses, departments } = data;
  const visibleCourses = courses.filter((c) => !isIncompleteOrTestCourse(c));
  const visibleTeachers = teachers.filter((t) => !isIncompleteOrTestTeacher(t));

  return `
    ${renderGlobalNav()}
    <main class="w-full text-right" dir="rtl">
      <section class="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-16">
        <div class="space-y-6 max-w-4xl">
          <h1 class="text-3xl sm:text-5xl lg:text-6xl font-black text-white leading-tight">
            منصة خطوتك التعليمية — طريقك المنظم للتفوق في الثانوية العامة والإعدادية
          </h1>
          <p class="text-base sm:text-lg text-slate-300 leading-relaxed">
            خطوتك (Khatwtak) منصة تعليمية مصرية تجمع نخبة المعلمين لشرح مناهج المرحلة الإعدادية والثانوية العامة عبر محاضرات فيديو مسجلة ومحمية، وامتحانات شهرية بتصحيح فوري، ونظام شحن ميسّر بالأكواد.
          </p>
          <div class="flex flex-wrap gap-4 pt-2">
            <a href="/courses" class="px-8 py-3.5 bg-brand-primary text-white rounded-xl font-black text-sm">تصفح الكورسات والمراجعات</a>
            <a href="/teachers" class="px-8 py-3.5 bg-slate-900 border border-slate-700 text-white rounded-xl font-black text-sm">تعرّف على المعلمين</a>
            <a href="/register" class="px-8 py-3.5 bg-slate-800 text-white rounded-xl font-black text-sm">إنشاء حساب طالب جديد</a>
          </div>
        </div>
      </section>

      <section class="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-slate-800/80" aria-labelledby="about-khatwtak-heading">
        <h2 id="about-khatwtak-heading" class="text-2xl sm:text-3xl font-black text-white mb-4">عن منصة خطوتك (Khatwtak)</h2>
        <p class="text-sm sm:text-base text-slate-300 leading-relaxed max-w-4xl mb-6">
          منصة خطوتك هي منصة تعليم إلكتروني متكاملة لطلاب مصر في المرحلة الإعدادية والمرحلة الثانوية (الصف الأول والثاني والثالث الثانوي)، بالإضافة إلى مسارات جامعية وتقنية متخصصة. يدرس الطالب عبر محاضرات مسجلة بدقة عالية محمية عبر Bunny Stream، ويختبر مستواه بامتحانات شهرية بتصحيح فوري، ويشترك بسهولة عبر محفظة أكواد مسبقة الدفع.
        </p>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
            <h3 class="font-bold text-white text-sm mb-1">الفئة المستهدفة</h3>
            <p class="text-xs text-slate-400">طلاب الإعدادية والثانوية العامة في مصر وطلاب الأقسام المتخصصة.</p>
          </div>
          <div class="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
            <h3 class="font-bold text-white text-sm mb-1">المحاضرات والمناهج</h3>
            <p class="text-xs text-slate-400">شروحات ومراجعات مسجلة ومحمية مع ملفات ملخصات وتتبع تلقائي للتقدم.</p>
          </div>
          <div class="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
            <h3 class="font-bold text-white text-sm mb-1">الامتحانات والتقييم</h3>
            <p class="text-xs text-slate-400">امتحانات شهرية واختبارات دروس بتصحيح فوري وتقارير درجات واضحة.</p>
          </div>
          <div class="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
            <h3 class="font-bold text-white text-sm mb-1">كيفية البدء</h3>
            <p class="text-xs text-slate-400">أنشئ حساباً مجانياً، اشحن محفظتك بكود مسبق الدفع، واشترك مع معلمك فوراً.</p>
          </div>
        </div>
      </section>

      <section class="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-slate-800/80">
        <div class="flex justify-between items-center mb-8">
          <h2 class="text-2xl sm:text-3xl font-black text-white">الأقسام والمجالات التعليمية</h2>
          <a href="/departments" class="text-xs font-black text-brand-primary">جميع الأقسام</a>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          ${departments.map((d) => `
            <article class="p-6 bg-slate-900/60 border border-slate-800 rounded-2xl">
              <h3 class="text-lg font-black text-white mb-2">
                <a href="/departments/${encodeURIComponent(String(d.slug))}">${escapeHtml(d.name)}</a>
              </h3>
              <p class="text-xs text-slate-400 leading-relaxed mb-3">${escapeHtml(d.description || '')}</p>
              <a href="/departments/${encodeURIComponent(String(d.slug))}" class="text-xs font-bold text-brand-primary">استكشف القسم</a>
            </article>
          `).join('')}
        </div>
      </section>

      ${visibleCourses.length > 0 ? `
      <section class="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-slate-800/80">
        <div class="flex justify-between items-center mb-8">
          <h2 class="text-2xl sm:text-3xl font-black text-white">الكورسات والمراجعات المتاحة</h2>
          <a href="/courses" class="text-xs font-black text-brand-primary">عرض جميع الكورسات</a>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          ${visibleCourses.map(renderCourseCard).join('')}
        </div>
      </section>
      ` : ''}

      ${visibleTeachers.length > 0 ? `
      <section class="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-slate-800/80">
        <div class="flex justify-between items-center mb-8">
          <h2 class="text-2xl sm:text-3xl font-black text-white">نخبة المعلمين على منصة خطوتك</h2>
          <a href="/teachers" class="text-xs font-black text-brand-primary">دليل جميع المعلمين</a>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          ${visibleTeachers.slice(0, 8).map(renderTeacherCard).join('')}
        </div>
      </section>
      ` : ''}

      <section class="max-w-4xl mx-auto px-4 py-12 border-t border-slate-800/80">
        <h2 class="text-2xl sm:text-3xl font-black text-white mb-6 text-center">الأسئلة الشائعة حول منصة خطوتك</h2>
        <div class="space-y-4">
          ${HOME_FAQS.map((item) => `
            <article class="p-5 bg-slate-900 border border-slate-800 rounded-2xl space-y-2">
              <h3 class="font-black text-base text-white">${escapeHtml(item.q)}</h3>
              <p class="text-xs sm:text-sm text-slate-400 leading-relaxed">${escapeHtml(item.a)}</p>
            </article>
          `).join('')}
        </div>
      </section>
    </main>
    ${renderGlobalFooter()}
  `;
}

function renderCourseDetailPage(course, units = []) {
  const teacher = course.teacher || {};
  const displaySubject = cleanSubjectName(course.subject, { fallback: 'منهج دراسي' });
  const displayGrade = cleanGradeName(course.grade);
  const priceDisplay = Number(course.price) > 0 ? `${course.price} ج.م` : 'مجاني';
  const teacherDisplay = teacher.name ? formatTeacherDisplayName(teacher.name) : '';

  return `
    ${renderGlobalNav()}
    <main class="w-full text-right" dir="rtl">
      <section class="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16">
        <nav class="text-xs text-slate-400 flex items-center gap-2 mb-6" aria-label="مسار التصفح">
          <a href="/" class="hover:text-white">الرئيسية</a>
          <span>/</span>
          <a href="/courses" class="hover:text-white">الكورسات</a>
          <span>/</span>
          <span class="text-brand-primary font-bold">${escapeHtml(course.title)}</span>
        </nav>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div class="lg:col-span-8 space-y-8">
            <div class="space-y-3">
              <span class="px-3 py-1 bg-brand-primary/10 text-brand-primary border border-brand-primary/20 rounded-full text-xs font-bold inline-block">
                ${escapeHtml(displaySubject)}
              </span>
              <h1 class="text-2xl sm:text-4xl font-black text-white leading-tight">${escapeHtml(course.title)}</h1>
              ${displayGrade ? `<p class="text-xs sm:text-sm text-slate-400">المرحلة الدراسية: <strong class="text-white">${escapeHtml(displayGrade)}</strong></p>` : ''}
            </div>

            <div class="p-6 bg-slate-900 border border-slate-800 rounded-2xl space-y-3">
              <h2 class="text-lg font-black text-white">عن الكورس</h2>
              <p class="text-sm text-slate-300 leading-relaxed">
                ${escapeHtml(course.description || `كورس ${course.title} في مادة ${displaySubject} على منصة خطوتك التعليمية مع شروحات مسجلة واختبارات متابعة.`)}
              </p>
            </div>

            <div class="space-y-4">
              <h2 class="text-xl font-black text-white">محتوى الكورس والوحدات</h2>
              ${units.length > 0 ? units.map((u) => `
                <div class="p-5 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-3">
                  <h3 class="text-base font-black text-brand-primary">${escapeHtml(u.title || 'وحدة دراسية')}</h3>
                  <ul class="space-y-2 text-xs text-slate-300 pr-4">
                    ${(u.lessons || []).map((l) => `<li>${escapeHtml(l.title)}</li>`).join('')}
                  </ul>
                </div>
              `).join('') : '<p class="text-xs text-slate-400">محاضرات فيديو مسجلة ومحمية وملفات تدريبية متاحة للمشتركين في الكورس.</p>'}
            </div>
          </div>

          <aside class="lg:col-span-4 space-y-6">
            <div class="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5">
              <div class="aspect-video w-full rounded-2xl overflow-hidden bg-slate-800">
                ${renderCourseMedia(course)}
              </div>
              <div class="flex items-baseline justify-between border-b border-slate-800 pb-4">
                <span class="text-xs text-slate-400">سعر الاشتراك:</span>
                <span class="text-2xl font-black text-white">${escapeHtml(priceDisplay)}</span>
              </div>
              <a href="/login" class="block w-full py-3.5 bg-brand-primary text-white text-center rounded-xl font-bold text-sm">
                اشترك الآن في الكورس
              </a>
              ${teacherDisplay ? `
                <div class="pt-4 border-t border-slate-800 flex items-center gap-3">
                  <a href="/teacher/${encodeURIComponent(String(teacher.slug || teacher.id))}" class="block h-12 w-12 rounded-full overflow-hidden border border-slate-700 shrink-0">
                    ${renderTeacherAvatar(teacher)}
                  </a>
                  <div>
                    <span class="text-[11px] text-slate-400 block">مقدم الكورس:</span>
                    <a href="/teacher/${encodeURIComponent(String(teacher.slug || teacher.id))}" class="text-sm font-bold text-white hover:text-brand-primary">
                      ${escapeHtml(teacherDisplay)}
                    </a>
                  </div>
                </div>
              ` : ''}
            </div>
          </aside>
        </div>
      </section>
    </main>
    ${renderGlobalFooter()}
  `;
}

function renderTeacherProfilePage(teacher, teacherCourses = []) {
  const teacherDisplayName = formatTeacherDisplayName(teacher.name);
  const teacherSubject = cleanSubjectName(teacher.subject, { bio: teacher.bio, fallback: 'المواد الدراسية' });
  const experience = formatExperience(teacher.experience);
  const validBio = teacher.bio && !/^[\d\s\-_.]+$/.test(String(teacher.bio).trim()) ? String(teacher.bio).trim() : '';
  const visibleTeacherCourses = teacherCourses.filter((c) => !isIncompleteOrTestCourse(c));

  return `
    ${renderGlobalNav()}
    <main class="w-full text-right" dir="rtl">
      <section class="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16">
        <nav class="text-xs text-slate-400 flex items-center gap-2 mb-6" aria-label="مسار التصفح">
          <a href="/" class="hover:text-white">الرئيسية</a>
          <span>/</span>
          <a href="/teachers" class="hover:text-white">نخبة المعلمين</a>
          <span>/</span>
          <span class="text-brand-primary font-bold">${escapeHtml(teacherDisplayName)}</span>
        </nav>

        <div class="bg-slate-900 border border-slate-800 rounded-3xl p-8 mb-12">
          <div class="flex flex-col sm:flex-row items-center gap-6">
            <div class="w-28 h-28 sm:w-32 sm:h-32 rounded-full overflow-hidden border-4 border-brand-primary/20 shrink-0">
              ${renderTeacherAvatar(teacher)}
            </div>
            <div class="space-y-2 text-center sm:text-right">
              <span class="px-3 py-1 bg-brand-primary/10 text-brand-primary rounded-full text-xs font-bold inline-block">
                مدرس ${escapeHtml(teacherSubject)}
              </span>
              <h1 class="text-2xl sm:text-4xl font-black text-white">${escapeHtml(teacherDisplayName)}</h1>
              ${experience ? `<p class="text-xs font-bold text-slate-300">${escapeHtml(experience)}</p>` : ''}
              <p class="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
                ${escapeHtml(validBio || `${teacherDisplayName} مدرس ${teacherSubject} معتمد على منصة خطوتك التعليمية.`)}
              </p>
            </div>
          </div>
        </div>

        <div class="space-y-6">
          <h2 class="text-xl sm:text-2xl font-black text-white">كورسات ${escapeHtml(teacherDisplayName)}</h2>
          ${visibleTeacherCourses.length > 0 ? `
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              ${visibleTeacherCourses.map(renderCourseCard).join('')}
            </div>
          ` : '<p class="text-xs text-slate-400">تُحدَّث قائمة كورسات المعلم باستمرار على منصة خطوتك.</p>'}
        </div>
      </section>
    </main>
    ${renderGlobalFooter()}
  `;
}

function injectIntoHtml(templateHtml, options) {
  const {
    title,
    description,
    canonicalUrl,
    ogType = 'website',
    ogImage,
    schemaJson,
    bodyContent,
    noindex = false,
    robots,
  } = options;

  let html = templateHtml;

  // Strip any leftover verification placeholder and inject real GSC token ONLY if provided in env
  html = html.replace(/\s*<meta\s+name="google-site-verification"[^>]*>\s*/gi, '\n');
  if (GSC_VERIFICATION && !GSC_VERIFICATION.includes('PLACEHOLDER')) {
    html = html.replace(
      '</head>',
      `    <meta name="google-site-verification" content="${escapeHtml(GSC_VERIFICATION)}" />\n  </head>`
    );
  }

  // Title
  html = html.replace(/<title>.*?<\/title>/is, `<title>${escapeHtml(title)}</title>`);

  // Description
  const descTag = `<meta name="description" content="${escapeHtml(description)}" />`;
  if (/<meta\s+name="description"/i.test(html)) {
    html = html.replace(/<meta\s+name="description"[^>]*>/i, descTag);
  } else {
    html = html.replace('</head>', `    ${descTag}\n  </head>`);
  }

  // Robots
  const robotsValue = robots || (noindex ? 'noindex, nofollow' : 'index, follow');
  const robotsTag = `<meta name="robots" content="${robotsValue}" />`;
  if (/<meta\s+name="robots"/i.test(html)) {
    html = html.replace(/<meta\s+name="robots"[^>]*>/i, robotsTag);
  } else {
    html = html.replace('</head>', `    ${robotsTag}\n  </head>`);
  }

  // Canonical
  const canonicalTag = `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`;
  if (/<link\s+rel="canonical"/i.test(html)) {
    html = html.replace(/<link\s+rel="canonical"[^>]*>/i, canonicalTag);
  } else {
    html = html.replace('</head>', `    ${canonicalTag}\n  </head>`);
  }

  // OG & Twitter tags (all images absolute)
  const resolvedImage = ogImage ? toAbsoluteUrl(getSafeMediaUrl(ogImage) || ogImage) : DEFAULT_OG_IMAGE;

  html = html.replace(/<meta\s+property="og:title"[^>]*>/i, `<meta property="og:title" content="${escapeHtml(title)}" />`);
  html = html.replace(/<meta\s+property="og:description"[^>]*>/i, `<meta property="og:description" content="${escapeHtml(description)}" />`);
  html = html.replace(/<meta\s+property="og:url"[^>]*>/i, `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`);
  html = html.replace(/<meta\s+property="og:type"[^>]*>/i, `<meta property="og:type" content="${escapeHtml(ogType)}" />`);
  html = html.replace(/<meta\s+property="og:image"[^>]*>/i, `<meta property="og:image" content="${escapeHtml(resolvedImage)}" />`);

  html = html.replace(/<meta\s+name="twitter:title"[^>]*>/i, `<meta name="twitter:title" content="${escapeHtml(title)}" />`);
  html = html.replace(/<meta\s+name="twitter:description"[^>]*>/i, `<meta name="twitter:description" content="${escapeHtml(description)}" />`);
  html = html.replace(/<meta\s+name="twitter:image"[^>]*>/i, `<meta name="twitter:image" content="${escapeHtml(resolvedImage)}" />`);

  // JSON-LD
  if (schemaJson) {
    const scriptTag = `    <script type="application/ld+json" data-schema="seo">\n${JSON.stringify(schemaJson, null, 2)}\n    </script>\n`;
    html = html.replace('</head>', `${scriptTag}  </head>`);
  }

  // Body content
  if (bodyContent) {
    html = html.replace('<div id="root"></div>', `<div id="root">${bodyContent}</div>`);
  }

  return html;
}

function writePage(distDir, routePath, htmlContent) {
  let targetPath;
  if (routePath === '' || routePath === '/') {
    targetPath = path.join(distDir, 'index.html');
  } else {
    const cleanRoute = routePath.replace(/^\/+/, '');
    const dir = path.join(distDir, cleanRoute);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    targetPath = path.join(dir, 'index.html');
  }
  fs.writeFileSync(targetPath, htmlContent, 'utf8');
}

async function runPrerender() {
  console.log(`[Prerender] Starting build-time static HTML generation for ${HOST}...`);
  const distDir = path.resolve(__dirname, '../dist');
  const templatePath = path.join(distDir, 'index.html');

  if (!fs.existsSync(templatePath)) {
    throw new Error(`[Prerender] Template index.html not found at: ${templatePath}`);
  }

  const baseHtml = fs.readFileSync(templatePath, 'utf8');
  const platformData = await getPlatformData();
  const { teachers, courses, departments } = platformData;
  const indexableCourses = courses.filter((c) => !isIncompleteOrTestCourse(c));
  const indexableTeachers = teachers.filter((t) => !isIncompleteOrTestTeacher(t));

  console.log(
    `[Prerender] Data loaded: ${courses.length} courses (${indexableCourses.length} indexable), ${teachers.length} teachers (${indexableTeachers.length} indexable), ${departments.length} departments.`
  );

  // 1. Homepage (/)
  const homeSchema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'EducationalOrganization',
        '@id': `${HOST}/#organization`,
        name: BRAND_FULL_AR,
        alternateName: BRAND_ALTERNATE_NAMES,
        url: `${HOST}/`,
        logo: {
          '@type': 'ImageObject',
          url: ORGANIZATION_LOGO_URL,
          width: 512,
          height: 512,
        },
        description:
          'منصة خطوتك (Khatwtak) التعليمية في مصر لطلاب الثانوية العامة والإعدادية: كورسات مسجلة محمية، امتحانات شهرية بتصحيح فوري، ومحفظة أكواد.',
        areaServed: 'EG',
        sameAs: SOCIAL_PROFILES,
      },
      {
        '@type': 'WebSite',
        '@id': `${HOST}/#website`,
        url: `${HOST}/`,
        name: BRAND_FULL_AR,
        alternateName: BRAND_ALTERNATE_NAMES,
        inLanguage: 'ar-EG',
        publisher: { '@id': `${HOST}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: `${HOST}/courses?search={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'FAQPage',
        '@id': `${HOST}/#faq`,
        mainEntity: HOME_FAQS.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a,
          },
        })),
      },
    ],
  };

  const homeHtml = injectIntoHtml(baseHtml, {
    title: 'منصة خطوتك | منصة تعليمية للثانوية العامة والإعدادية – كورسات وامتحانات أونلاين',
    description:
      'منصة خطوتك (Khatwtak) التعليمية في مصر للثانوية العامة والإعدادية: كورسات مسجلة محمية، امتحانات شهرية بتصحيح فوري، محفظة أكواد، ونخبة من المعلمين.',
    canonicalUrl: `${HOST}/`,
    ogType: 'website',
    schemaJson: homeSchema,
    bodyContent: renderHomePage(platformData),
  });
  writePage(distDir, '/', homeHtml);

  // 2. Courses Catalog (/courses)
  const coursesCatalogContent = `
    ${renderGlobalNav()}
    <main class="w-full text-right max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16" dir="rtl">
      <nav class="text-xs text-slate-400 flex items-center gap-2 mb-6" aria-label="مسار التصفح">
        <a href="/">الرئيسية</a><span>/</span><span class="text-brand-primary font-bold">الكورسات والمراجعات</span>
      </nav>
      <div class="mb-8">
        <h1 class="text-3xl sm:text-5xl font-black text-white">الكورسات والمراجعات على منصة خطوتك</h1>
        <p class="text-xs sm:text-sm text-slate-400 mt-2">تصفح الكورسات المسجلة والمراجعات النهائية للثانوية العامة والإعدادية والأقسام المتخصصة مع نخبة المعلمين.</p>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
        ${indexableCourses.map(renderCourseCard).join('')}
      </div>
    </main>
    ${renderGlobalFooter()}
  `;
  const coursesSchema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ItemList',
        name: 'الكورسات والمراجعات | منصة خطوتك',
        itemListElement: indexableCourses.map((c, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          url: `${HOST}/course/${encodeURIComponent(String(c.slug || c.id))}`,
          name: c.title,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${HOST}/` },
          { '@type': 'ListItem', position: 2, name: 'الكورسات والمراجعات', item: `${HOST}/courses` },
        ],
      },
    ],
  };
  writePage(
    distDir,
    '/courses',
    injectIntoHtml(baseHtml, {
      title: 'الكورسات والمراجعات | منصة خطوتك',
      description:
        'تصفح الكورسات والمراجعات الشاملة للثانوية العامة والإعدادية والمجالات المتخصصة مع نخبة المعلمين واختبارات دورية على منصة خطوتك التعليمية.',
      canonicalUrl: `${HOST}/courses`,
      schemaJson: coursesSchema,
      bodyContent: coursesCatalogContent,
    })
  );

  // 3. Teachers Catalog (/teachers)
  const teachersCatalogContent = `
    ${renderGlobalNav()}
    <main class="w-full text-right max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16" dir="rtl">
      <nav class="text-xs text-slate-400 flex items-center gap-2 mb-6" aria-label="مسار التصفح">
        <a href="/">الرئيسية</a><span>/</span><span class="text-brand-primary font-bold">نخبة المعلمين</span>
      </nav>
      <div class="mb-8">
        <h1 class="text-3xl sm:text-5xl font-black text-white">نخبة المعلمين على منصة خطوتك</h1>
        <p class="text-xs sm:text-sm text-slate-400 mt-2">تعرّف على المعلمين والمدرسين المعتمدين في مواد الثانوية العامة والإعدادية والجامعات وتصفح كورسات كل معلم.</p>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        ${indexableTeachers.map(renderTeacherCard).join('')}
      </div>
    </main>
    ${renderGlobalFooter()}
  `;
  const teachersSchema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ItemList',
        name: 'نخبة المعلمين | منصة خطوتك',
        itemListElement: indexableTeachers.map((t, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          url: `${HOST}/teacher/${encodeURIComponent(String(t.slug || t.id))}`,
          name: formatTeacherDisplayName(t.name),
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${HOST}/` },
          { '@type': 'ListItem', position: 2, name: 'نخبة المعلمين', item: `${HOST}/teachers` },
        ],
      },
    ],
  };
  writePage(
    distDir,
    '/teachers',
    injectIntoHtml(baseHtml, {
      title: 'نخبة المعلمين | منصة خطوتك',
      description:
        'تعرّف على نخبة المعلمين والمدرسين المعتمدين على منصة خطوتك التعليمية في مواد الثانوية العامة والإعدادية وتصفح كورساتهم ومحاضراتهم.',
      canonicalUrl: `${HOST}/teachers`,
      schemaJson: teachersSchema,
      bodyContent: teachersCatalogContent,
    })
  );

  // 4. Departments Catalog & Detail Pages (/departments, /departments/:slug)
  const departmentsContent = `
    ${renderGlobalNav()}
    <main class="w-full text-right max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16" dir="rtl">
      <nav class="text-xs text-slate-400 flex items-center gap-2 mb-6" aria-label="مسار التصفح">
        <a href="/">الرئيسية</a><span>/</span><span class="text-brand-primary font-bold">الأقسام والمجالات</span>
      </nav>
      <div class="mb-8">
        <h1 class="text-3xl sm:text-5xl font-black text-white">الأقسام والمجالات التعليمية على منصة خطوتك</h1>
        <p class="text-xs sm:text-sm text-slate-400 mt-2">استكشف مسارات التعلم المتاحة لطلاب الإعدادية والثانوية العامة والجامعات والمهارات التقنية.</p>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        ${departments.map((d) => `
          <article class="p-6 bg-slate-900 border border-slate-800 rounded-2xl space-y-3">
            <h2 class="text-lg font-black text-white">
              <a href="/departments/${encodeURIComponent(String(d.slug))}">${escapeHtml(d.name)}</a>
            </h2>
            <p class="text-xs text-slate-400 leading-relaxed">${escapeHtml(d.description || '')}</p>
            <a href="/departments/${encodeURIComponent(String(d.slug))}" class="inline-block text-xs font-bold text-brand-primary">تصفح القسم</a>
          </article>
        `).join('')}
      </div>
    </main>
    ${renderGlobalFooter()}
  `;
  writePage(
    distDir,
    '/departments',
    injectIntoHtml(baseHtml, {
      title: 'الأقسام والمجالات التعليمية | منصة خطوتك',
      description:
        'استكشف الأقسام والتخصصات التعليمية على منصة خطوتك: التعليم المدرسي للثانوية والإعدادية، البرمجة، الأعمال، التصميم، واللغات.',
      canonicalUrl: `${HOST}/departments`,
      schemaJson: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${HOST}/` },
          { '@type': 'ListItem', position: 2, name: 'الأقسام والمجالات', item: `${HOST}/departments` },
        ],
      },
      bodyContent: departmentsContent,
    })
  );

  for (const dept of departments) {
    if (!dept?.slug) continue;
    const deptCanonical = `${HOST}/departments/${encodeURIComponent(String(dept.slug))}`;
    const deptDesc = truncateDescription(
      dept.description || `تصفح كورسات ومعلمي قسم ${dept.name} على منصة خطوتك التعليمية في مصر مع محاضرات مسجلة واختبارات دورية.`
    );
    const deptBody = `
      ${renderGlobalNav()}
      <main class="w-full text-right max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16" dir="rtl">
        <nav class="text-xs text-slate-400 flex items-center gap-2 mb-6" aria-label="مسار التصفح">
          <a href="/">الرئيسية</a><span>/</span><a href="/departments">الأقسام</a><span>/</span><span class="text-brand-primary font-bold">${escapeHtml(dept.name)}</span>
        </nav>
        <h1 class="text-3xl sm:text-5xl font-black text-white mb-4">${escapeHtml(dept.name)}</h1>
        <p class="text-sm text-slate-300 leading-relaxed max-w-3xl mb-8">${escapeHtml(deptDesc)}</p>
        <div class="flex flex-wrap gap-4">
          <a href="/courses" class="px-6 py-3 bg-brand-primary text-white rounded-xl text-sm font-bold">تصفح الكورسات</a>
          <a href="/teachers" class="px-6 py-3 bg-slate-800 text-white rounded-xl text-sm font-bold">تعرّف على المعلمين</a>
        </div>
      </main>
      ${renderGlobalFooter()}
    `;
    writePage(
      distDir,
      `/departments/${dept.slug}`,
      injectIntoHtml(baseHtml, {
        title: `${dept.name} | منصة خطوتك`,
        description: deptDesc,
        canonicalUrl: deptCanonical,
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${HOST}/` },
            { '@type': 'ListItem', position: 2, name: 'الأقسام', item: `${HOST}/departments` },
            { '@type': 'ListItem', position: 3, name: dept.name, item: deptCanonical },
          ],
        },
        bodyContent: deptBody,
      })
    );
  }

  // 5. Individual Course Pages
  for (const c of courses) {
    let units = [];
    try {
      const detail = await fetchWithFallback(`/courses/${c.id}`);
      units = detail?.units || [];
    } catch {}

    const noindex = isIncompleteOrTestCourse(c);
    const displaySubject = cleanSubjectName(c.subject, { fallback: 'منهج دراسي' });
    const displayGrade = cleanGradeName(c.grade);
    const teacherDisplay = c.teacher?.name ? formatTeacherDisplayName(c.teacher.name) : '';
    const teacherSlug = c.teacher?.slug || c.teacher_id;
    const teacherCanonical = teacherSlug ? `${HOST}/teacher/${encodeURIComponent(String(teacherSlug))}` : `${HOST}/teachers`;
    const courseCanonical = `${HOST}/course/${encodeURIComponent(String(c.slug || c.id))}`;

    const courseTitle = teacherDisplay
      ? `${c.title} – ${teacherDisplay} | ${BRAND_FULL_AR}`
      : `${c.title} – ${displaySubject} | ${BRAND_FULL_AR}`;
    const rawDesc = c.description && !/^[\d\s\-_.]+$/.test(String(c.description).trim())
      ? `${String(c.description).trim()} — كورس ${c.title} في ${displaySubject}${displayGrade ? ` (${displayGrade})` : ''}${teacherDisplay ? ` مع ${teacherDisplay}` : ''} على منصة خطوتك.`
      : `اشترك في كورس ${c.title} لمادة ${displaySubject}${displayGrade ? ` (${displayGrade})` : ''}${teacherDisplay ? ` مع ${teacherDisplay}` : ''} على منصة خطوتك التعليمية مع محاضرات مسجلة واختبارات دورية.`;
    const courseDesc = truncateDescription(rawDesc, 160);

    const courseSchema = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Course',
          '@id': `${courseCanonical}#course`,
          name: c.title,
          description: courseDesc,
          url: courseCanonical,
          about: displaySubject,
          ...(displayGrade ? { educationalLevel: displayGrade } : {}),
          provider: {
            '@type': 'EducationalOrganization',
            '@id': `${HOST}/#organization`,
            name: BRAND_FULL_AR,
            url: `${HOST}/`,
            logo: ORGANIZATION_LOGO_URL,
          },
          ...(teacherDisplay
            ? {
                instructor: {
                  '@type': 'Person',
                  name: teacherDisplay,
                  url: teacherCanonical,
                },
              }
            : {}),
          offers: {
            '@type': 'Offer',
            price: Number(c.price) > 0 ? String(c.price) : '0',
            priceCurrency: 'EGP',
            availability: 'https://schema.org/InStock',
            url: courseCanonical,
          },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${HOST}/` },
            { '@type': 'ListItem', position: 2, name: 'الكورسات', item: `${HOST}/courses` },
            { '@type': 'ListItem', position: 3, name: c.title, item: courseCanonical },
          ],
        },
      ],
    };

    const courseHtml = injectIntoHtml(baseHtml, {
      title: courseTitle,
      description: courseDesc,
      canonicalUrl: courseCanonical,
      ogType: 'article',
      ogImage: c.cover_image || DEFAULT_OG_IMAGE,
      schemaJson: noindex ? null : courseSchema,
      noindex,
      bodyContent: renderCourseDetailPage(c, units),
    });

    writePage(distDir, `/course/${c.id}`, courseHtml);
    if (c.slug && String(c.slug) !== String(c.id)) {
      writePage(distDir, `/course/${c.slug}`, courseHtml);
      if (c.slug.includes('ه')) writePage(distDir, `/course/${c.slug.replace(/ه/g, 'ة')}`, courseHtml);
      if (c.slug.includes('ة')) writePage(distDir, `/course/${c.slug.replace(/ة/g, 'ه')}`, courseHtml);
    }
  }

  // 6. Individual Teacher Pages
  for (const t of teachers) {
    const noindex = isIncompleteOrTestTeacher(t);
    const slug = t.slug || t.id;
    const teacherCanonical = `${HOST}/teacher/${encodeURIComponent(String(slug))}`;
    const teacherCourses = courses.filter((c) => c.teacher?.name === t.name || c.teacher_id === t.id);

    const subjectList = formatSubjectList(t.subject, { bio: t.bio });
    const displaySubject = subjectList.length > 0 ? subjectList.join(' و ') : 'المواد الدراسية';
    const teacherDisplayName = formatTeacherDisplayName(t.name);
    const experience = formatExperience(t.experience);
    const validBio = t.bio && !/^[\d\s\-_.]+$/.test(String(t.bio).trim()) ? String(t.bio).trim() : '';

    const teacherTitle = `${teacherDisplayName} – مدرس ${displaySubject} | ${BRAND_FULL_AR}`;
    const rawTeacherDesc = validBio
      ? `${teacherDisplayName} مدرس ${displaySubject} على منصة خطوتك التعليمية. ${validBio}${experience ? ` (${experience})` : ''}. تصفح الكورسات والمحاضرات المتاحة.`
      : `${teacherDisplayName} مدرس ${displaySubject} على منصة خطوتك التعليمية${experience ? ` بخبرة ${experience}` : ''}. تصفح الكورسات المسجلة والمراجعات واشترك الآن.`;
    const teacherDesc = truncateDescription(rawTeacherDesc, 160);
    const teacherImage = getSafeMediaUrl(t.avatar) || DEFAULT_OG_IMAGE;

    const teacherSchema = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'ProfilePage',
          '@id': `${teacherCanonical}#webpage`,
          url: teacherCanonical,
          name: teacherTitle,
          description: teacherDesc,
          isPartOf: {
            '@type': 'WebSite',
            '@id': `${HOST}/#website`,
            name: BRAND_FULL_AR,
            url: `${HOST}/`,
          },
          mainEntity: { '@id': `${teacherCanonical}#person` },
        },
        {
          '@type': 'Person',
          '@id': `${teacherCanonical}#person`,
          name: teacherDisplayName,
          jobTitle: `مدرس ${displaySubject}`,
          knowsAbout: subjectList.length > 0 ? subjectList : [displaySubject],
          description: teacherDesc,
          url: teacherCanonical,
          ...(getSafeMediaUrl(t.avatar) ? { image: getSafeMediaUrl(t.avatar) } : {}),
          worksFor: {
            '@type': 'EducationalOrganization',
            '@id': `${HOST}/#organization`,
            name: BRAND_FULL_AR,
            url: `${HOST}/`,
          },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${HOST}/` },
            { '@type': 'ListItem', position: 2, name: 'نخبة المعلمين', item: `${HOST}/teachers` },
            { '@type': 'ListItem', position: 3, name: teacherDisplayName, item: teacherCanonical },
          ],
        },
      ],
    };

    const teacherHtml = injectIntoHtml(baseHtml, {
      title: teacherTitle,
      description: teacherDesc,
      canonicalUrl: teacherCanonical,
      ogType: 'profile',
      ogImage: teacherImage,
      schemaJson: noindex ? null : teacherSchema,
      noindex,
      bodyContent: renderTeacherProfilePage(t, teacherCourses),
    });

    writePage(distDir, `/teacher/${t.id}`, teacherHtml);
    if (t.slug && String(t.slug) !== String(t.id)) {
      writePage(distDir, `/teacher/${t.slug}`, teacherHtml);
      if (t.slug.includes('ه')) writePage(distDir, `/teacher/${t.slug.replace(/ه/g, 'ة')}`, teacherHtml);
      if (t.slug.includes('ة')) writePage(distDir, `/teacher/${t.slug.replace(/ة/g, 'ه')}`, teacherHtml);
    }
    if (String(t.name || '').includes('العيادي')) {
      writePage(distDir, '/teacher/jomaa-aleyady', teacherHtml);
      writePage(distDir, '/teacher/gomaa-elayady', teacherHtml);
    }
  }

  // 7. Monthly Exams (/monthly-exams & /exams)
  const examsHtml = injectIntoHtml(baseHtml, {
    title: 'الامتحانات الشهرية والتقييمات | منصة خطوتك',
    description:
      'اختبر مستواك مع الامتحانات الشهرية التفاعلية على منصة خطوتك للثانوية العامة والإعدادية بتصحيح فوري وتقارير درجات دقيقة.',
    canonicalUrl: `${HOST}/monthly-exams`,
    schemaJson: {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${HOST}/` },
        { '@type': 'ListItem', position: 2, name: 'الامتحانات الشهرية', item: `${HOST}/monthly-exams` },
      ],
    },
    bodyContent: `
      ${renderGlobalNav()}
      <main class="w-full text-right max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16" dir="rtl">
        <nav class="text-xs text-slate-400 flex items-center gap-2 mb-6" aria-label="مسار التصفح">
          <a href="/">الرئيسية</a><span>/</span><span class="text-brand-primary font-bold">الامتحانات الشهرية</span>
        </nav>
        <h1 class="text-3xl sm:text-5xl font-black text-white mb-4">الامتحانات الشهرية والتقييمات التفاعلية</h1>
        <p class="text-sm text-slate-300 max-w-3xl leading-relaxed mb-8">
          توفر منصة خطوتك نظام امتحانات شهرية إلكترونية لطلاب الإعدادية والثانوية العامة مع مؤقت زمني، تصحيح فوري للأسئلة الموضوعية، وتقرير واضح لدرجات الطالب فور التسليم.
        </p>
        <a href="/login" class="inline-block px-6 py-3 bg-brand-primary text-white rounded-xl text-sm font-bold">سجّل دخولك لبدء الامتحان</a>
      </main>
      ${renderGlobalFooter()}
    `,
  });
  writePage(distDir, '/monthly-exams', examsHtml);
  writePage(distDir, '/exams', examsHtml);

  // 8. Public Teacher Landing (/teacher)
  const teacherLandingHtml = injectIntoHtml(baseHtml, {
    title: 'انضم كمعلم | منصة خطوتك',
    description:
      'ابدأ التدريس على منصة خطوتك: استضافة فيديو محمية عبر Bunny Stream، امتحانات شهرية بتصحيح فوري، وإدارة طلابك وأرباحك من لوحة واحدة.',
    canonicalUrl: `${HOST}/teacher`,
    bodyContent: `
      ${renderGlobalNav()}
      <main class="w-full text-right max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16" dir="rtl">
        <h1 class="text-3xl sm:text-5xl font-black text-white mb-4">انضم كمعلم على منصة خطوتك التعليمية</h1>
        <p class="text-sm text-slate-300 max-w-3xl leading-relaxed mb-6">
          انشر كورساتك المسجلة مع استضافة فيديو محمية، أنشئ امتحاناتك الشهرية والواجبات، فعّل اشتراكات طلابك بالأكواد أو المحفظة، وتابع أرباحك وتقارير طلابك من لوحة تحكم عربية واحدة.
        </p>
        <div class="flex flex-wrap gap-4">
          <a href="/teacher/register" class="px-6 py-3 bg-brand-primary text-white rounded-xl text-sm font-bold">سجّل حساب معلم</a>
          <a href="/teachers" class="px-6 py-3 bg-slate-800 text-white rounded-xl text-sm font-bold">تصفح المعلمين الحاليين</a>
        </div>
      </main>
      ${renderGlobalFooter()}
    `,
  });
  writePage(distDir, '/teacher', teacherLandingHtml);

  // 9. Auth Pages (/login indexable for sitelink; /register noindex, follow and excluded from sitemap)
  const authPages = [
    {
      route: '/login',
      title: 'تسجيل الدخول | منصة خطوتك',
      heading: 'تسجيل الدخول إلى حسابك في منصة خطوتك',
      desc: 'سجل الدخول إلى حسابك في منصة خطوتك التعليمية لمتابعة الكورسات المسجلة والمحاضرات والامتحانات الشهرية ومحفظة الأكواد.',
      body: 'أدخل بريدك الإلكتروني أو رقم هاتفك المسجل وكلمة المرور للوصول مباشرة إلى لوحة التحكم وكورساتك المشترك بها.',
      ctaHref: '/register',
      ctaText: 'ليس لديك حساب؟ أنشئ حساباً جديداً',
      robots: 'index, follow',
    },
    {
      route: '/register',
      title: 'إنشاء حساب جديد | منصة خطوتك',
      heading: 'إنشاء حساب طالب جديد على منصة خطوتك',
      desc: 'أنشئ حساب طالب جديد في منصة خطوتك التعليمية للوصول إلى الكورسات المسجلة والامتحانات الشهرية ومتابعة دروسك بسهولة.',
      body: 'سجّل بياناتك الأساسية وصفك الدراسي في خطوة واحدة لتدخل مباشرة إلى لوحة الطالب وتبدأ تصفح الكورسات والمعلمين.',
      ctaHref: '/login',
      ctaText: 'لديك حساب بالفعل؟ سجّل دخولك',
      robots: 'noindex, follow',
    },
  ];
  for (const ap of authPages) {
    writePage(
      distDir,
      ap.route,
      injectIntoHtml(baseHtml, {
        title: ap.title,
        description: ap.desc,
        canonicalUrl: `${HOST}${ap.route}`,
        robots: ap.robots,
        bodyContent: `
          ${renderGlobalNav()}
          <main class="w-full text-right max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16" dir="rtl">
            <h1 class="text-3xl sm:text-4xl font-black text-white mb-4">${escapeHtml(ap.heading)}</h1>
            <p class="text-sm text-slate-300 leading-relaxed mb-6">${escapeHtml(ap.body)}</p>
            <a href="${ap.ctaHref}" class="inline-block px-6 py-3 bg-brand-primary text-white rounded-xl text-sm font-bold">${escapeHtml(ap.ctaText)}</a>
          </main>
          ${renderGlobalFooter()}
        `,
      })
    );
  }

  // 10. Rich Subject & Grade Landing Pages
  const topicLandingPages = [
    {
      route: '/chemistry',
      title: 'كورسات مادة الكيمياء للثانوية العامة | منصة خطوتك',
      heading: 'كورسات وشروحات مادة الكيمياء',
      desc: 'تصفح كورسات وشروحات مادة الكيمياء للمرحلة الثانوية على منصة خطوتك التعليمية مع نخبة المعلمين، محاضرات مسجلة، واختبارات دورية.',
      matchCourse: (c) => String(c.subject || '').toLowerCase().includes('chemistry'),
      matchTeacher: (t) => String(t.subject || '').toLowerCase().includes('chemistry'),
    },
    {
      route: '/physics',
      title: 'كورسات مادة الفيزياء للثانوية العامة | منصة خطوتك',
      heading: 'كورسات وشروحات مادة الفيزياء',
      desc: 'تصفح كورسات وشروحات مادة الفيزياء للمرحلة الثانوية على منصة خطوتك التعليمية مع نخبة المعلمين، مسائل محلولة، واختبارات تفاعلية.',
      matchCourse: (c) => String(c.subject || '').toLowerCase().includes('physics'),
      matchTeacher: (t) => String(t.subject || '').toLowerCase().includes('physics'),
    },
    {
      route: '/arabic',
      title: 'كورسات اللغة العربية للثانوية العامة | منصة خطوتك',
      heading: 'كورسات وشروحات اللغة العربية',
      desc: 'شروحات النحو والبلاغة والأدب والنصوص للمرحلة الثانوية والإعدادية على منصة خطوتك التعليمية مع مراجعات وتدريبات شاملة.',
      matchCourse: (c) => String(c.subject || '').toLowerCase().includes('arabic'),
      matchTeacher: (t) => String(t.subject || '').toLowerCase().includes('arabic'),
    },
    {
      route: '/grade-1-secondary',
      title: 'كورسات الصف الأول الثانوي | منصة خطوتك',
      heading: 'كورسات ومراجعات الصف الأول الثانوي',
      desc: 'جميع كورسات ومراجعات الصف الأول الثانوي في الرياضيات والفيزياء والكيمياء والعلوم المتكاملة مع نخبة المعلمين على منصة خطوتك.',
      matchCourse: (c) => String(c.grade || '').toLowerCase().includes('first_secondary'),
      matchTeacher: () => false,
    },
    {
      route: '/grade-2-secondary',
      title: 'كورسات الصف الثاني الثانوي | منصة خطوتك',
      heading: 'كورسات ومراجعات الصف الثاني الثانوي',
      desc: 'جميع كورسات ومراجعات الصف الثاني الثانوي بشعبتيه العلمي والأدبي مع محاضرات مسجلة وامتحانات شهرية على منصة خطوتك التعليمية.',
      matchCourse: (c) => String(c.grade || '').toLowerCase().includes('second_secondary'),
      matchTeacher: () => false,
    },
    {
      route: '/grade-3-secondary',
      title: 'كورسات الصف الثالث الثانوي (الثانوية العامة) | منصة خطوتك',
      heading: 'كورسات ومراجعات الصف الثالث الثانوي (الثانوية العامة)',
      desc: 'أقوى الكورسات والمراجعات النهائية لطلاب الثانوية العامة في مصر على منصة خطوتك مع نخبة المعلمين واختبارات دورية بتصحيح فوري.',
      matchCourse: (c) => String(c.grade || '').toLowerCase().includes('third_secondary'),
      matchTeacher: () => false,
    },
  ];

  for (const lp of topicLandingPages) {
    const matchedCourses = indexableCourses.filter(lp.matchCourse);
    const matchedTeachers = indexableTeachers.filter(lp.matchTeacher);
    const lpCanonical = `${HOST}${lp.route}`;

    const lpBody = `
      ${renderGlobalNav()}
      <main class="w-full text-right max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 space-y-10" dir="rtl">
        <nav class="text-xs text-slate-400 flex items-center gap-2" aria-label="مسار التصفح">
          <a href="/">الرئيسية</a><span>/</span><a href="/courses">الكورسات</a><span>/</span><span class="text-brand-primary font-bold">${escapeHtml(lp.heading)}</span>
        </nav>
        <div class="space-y-4">
          <h1 class="text-3xl sm:text-5xl font-black text-white">${escapeHtml(lp.heading)}</h1>
          <p class="text-sm text-slate-300 leading-relaxed max-w-3xl">${escapeHtml(lp.desc)}</p>
        </div>
        ${matchedCourses.length > 0 ? `
          <section class="space-y-4">
            <h2 class="text-xl font-black text-white">الكورسات المتاحة</h2>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              ${matchedCourses.map(renderCourseCard).join('')}
            </div>
          </section>
        ` : ''}
        ${matchedTeachers.length > 0 ? `
          <section class="space-y-4">
            <h2 class="text-xl font-black text-white">معلمو هذا التخصص</h2>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              ${matchedTeachers.map(renderTeacherCard).join('')}
            </div>
          </section>
        ` : ''}
        <div class="flex flex-wrap gap-4 pt-2">
          <a href="/courses" class="px-6 py-3 bg-brand-primary text-white rounded-xl text-sm font-bold">تصفح جميع الكورسات</a>
          <a href="/teachers" class="px-6 py-3 bg-slate-800 text-white rounded-xl text-sm font-bold">دليل المعلمين</a>
        </div>
      </main>
      ${renderGlobalFooter()}
    `;

    writePage(
      distDir,
      lp.route,
      injectIntoHtml(baseHtml, {
        title: lp.title,
        description: lp.desc,
        canonicalUrl: lpCanonical,
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${HOST}/` },
            { '@type': 'ListItem', position: 2, name: 'الكورسات', item: `${HOST}/courses` },
            { '@type': 'ListItem', position: 3, name: lp.heading, item: lpCanonical },
          ],
        },
        bodyContent: lpBody,
      })
    );
  }

  console.log('[Prerender] All public static pages pre-rendered successfully!');
}

runPrerender().catch((err) => {
  console.error('[Prerender] Fatal error during static prerendering:', err);
  process.exit(1);
});
