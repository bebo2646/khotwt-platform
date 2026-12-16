const fs = require('fs');
const path = require('path');
const {
  HOST,
  API_URL,
  fetchJSON,
  isIncompleteOrTestCourse,
  isIncompleteOrTestTeacher,
  toLastMod,
} = require('./seo-helpers.cjs');

async function fetchWithFallback(endpoint) {
  try {
    return await fetchJSON(`http://127.0.0.1:8000/api${endpoint}`, 3000);
  } catch {
    return await fetchJSON(`${API_URL}${endpoint}`, 15000);
  }
}

async function generate() {
  console.log(`[Sitemap Generator] Starting sitemap & robots generation for ${HOST}...`);
  const today = toLastMod();

  const staticPages = [
    { loc: '/', changefreq: 'daily', priority: '1.0', lastmod: today },
    { loc: '/courses', changefreq: 'daily', priority: '0.9', lastmod: today },
    { loc: '/teachers', changefreq: 'daily', priority: '0.9', lastmod: today },
    { loc: '/departments', changefreq: 'weekly', priority: '0.8', lastmod: today },
    { loc: '/monthly-exams', changefreq: 'weekly', priority: '0.8', lastmod: today },
    { loc: '/teacher', changefreq: 'weekly', priority: '0.7', lastmod: today },
    { loc: '/login', changefreq: 'monthly', priority: '0.6', lastmod: today },
    { loc: '/register', changefreq: 'monthly', priority: '0.6', lastmod: today },
    { loc: '/chemistry', changefreq: 'weekly', priority: '0.8', lastmod: today },
    { loc: '/physics', changefreq: 'weekly', priority: '0.8', lastmod: today },
    { loc: '/arabic', changefreq: 'weekly', priority: '0.8', lastmod: today },
    { loc: '/grade-1-secondary', changefreq: 'weekly', priority: '0.8', lastmod: today },
    { loc: '/grade-2-secondary', changefreq: 'weekly', priority: '0.8', lastmod: today },
    { loc: '/grade-3-secondary', changefreq: 'weekly', priority: '0.8', lastmod: today },
  ];

  const publicDir = path.join(__dirname, '../public');
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  let teacherList = [];
  try {
    const responseData = await fetchWithFallback('/teachers');
    teacherList = Array.isArray(responseData) ? responseData : (responseData?.teachers || []);
    console.log(`[Sitemap Generator] Fetched ${teacherList.length} teachers.`);
  } catch (err) {
    console.warn('[Sitemap Generator] Failed to fetch teachers from API:', err.message);
  }

  let courseList = [];
  try {
    const responseData = await fetchWithFallback('/courses');
    courseList = Array.isArray(responseData) ? responseData : (responseData?.courses || []);
    console.log(`[Sitemap Generator] Fetched ${courseList.length} courses.`);
  } catch (err) {
    console.warn('[Sitemap Generator] Failed to fetch courses from API:', err.message);
  }

  let departmentList = [];
  try {
    const responseData = await fetchWithFallback('/departments');
    departmentList = Array.isArray(responseData) ? responseData : (responseData?.departments || []);
    console.log(`[Sitemap Generator] Fetched ${departmentList.length} departments.`);
  } catch (err) {
    console.warn('[Sitemap Generator] Failed to fetch departments from API:', err.message);
  }

  const indexableTeachers = teacherList.filter((t) => !isIncompleteOrTestTeacher(t));
  const indexableCourses = courseList.filter((c) => !isIncompleteOrTestCourse(c));
  const activeDepartments = departmentList.filter((d) => d && d.slug && d.is_active !== false);

  console.log(
    `[Sitemap Generator] Indexable items -> ${indexableTeachers.length}/${teacherList.length} teachers, ${indexableCourses.length}/${courseList.length} courses, ${activeDepartments.length} departments.`
  );

  const buildUrlBlock = (loc, lastmod, changefreq, priority) =>
    '  <url>\n' +
    `    <loc>${loc}</loc>\n` +
    `    <lastmod>${lastmod}</lastmod>\n` +
    `    <changefreq>${changefreq}</changefreq>\n` +
    `    <priority>${priority}</priority>\n` +
    '  </url>\n';

  let mainXml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  mainXml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

  staticPages.forEach((page) => {
    const fullLoc = page.loc === '/' ? `${HOST}/` : `${HOST}${page.loc}`;
    mainXml += buildUrlBlock(fullLoc, page.lastmod, page.changefreq, page.priority);
  });

  activeDepartments.forEach((dept) => {
    const loc = `${HOST}/departments/${encodeURIComponent(String(dept.slug))}`;
    mainXml += buildUrlBlock(loc, toLastMod(dept.updated_at), 'weekly', '0.75');
  });

  const seenTeacherSlugs = new Set();
  let teachersXml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  teachersXml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

  indexableTeachers.forEach((t) => {
    const slug = t.slug || t.id;
    if (!slug || seenTeacherSlugs.has(String(slug))) return;
    seenTeacherSlugs.add(String(slug));

    const entry = buildUrlBlock(
      `${HOST}/teacher/${encodeURIComponent(String(slug))}`,
      toLastMod(t.updated_at),
      'weekly',
      '0.85'
    );
    teachersXml += entry;
    mainXml += entry;
  });
  teachersXml += '</urlset>\n';

  const seenCourseSlugs = new Set();
  let coursesXml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  coursesXml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

  indexableCourses.forEach((c) => {
    const slug = c.slug || c.id;
    if (!slug || seenCourseSlugs.has(String(slug))) return;
    seenCourseSlugs.add(String(slug));

    const entry = buildUrlBlock(
      `${HOST}/course/${encodeURIComponent(String(slug))}`,
      toLastMod(c.updated_at),
      'weekly',
      '0.85'
    );
    coursesXml += entry;
    mainXml += entry;
  });
  coursesXml += '</urlset>\n';
  mainXml += '</urlset>\n';

  fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), mainXml, 'utf8');
  fs.writeFileSync(path.join(publicDir, 'sitemap-teachers.xml'), teachersXml, 'utf8');
  fs.writeFileSync(path.join(publicDir, 'sitemap-courses.xml'), coursesXml, 'utf8');

  // Keep robots.txt synced with HOST single source of truth
  const robotsTxt = [
    'User-agent: *',
    'Allow: /',
    'Allow: /courses',
    'Allow: /course/*',
    'Allow: /teachers',
    'Allow: /teacher',
    'Allow: /teacher/*',
    'Allow: /departments',
    'Allow: /departments/*',
    'Allow: /monthly-exams',
    'Allow: /login',
    'Allow: /register',
    'Allow: /chemistry',
    'Allow: /physics',
    'Allow: /arabic',
    'Allow: /grade-1-secondary',
    'Allow: /grade-2-secondary',
    'Allow: /grade-3-secondary',
    'Allow: /assets/*',
    '',
    '# Disallow private, authenticated, and utility routes',
    'Disallow: /admin/',
    'Disallow: /admin/*',
    'Disallow: /student/',
    'Disallow: /student/*',
    'Disallow: /teacher/dashboard',
    'Disallow: /teacher/dashboard/*',
    'Disallow: /teacher/subscription',
    'Disallow: /teacher/plans',
    'Disallow: /teacher/courses',
    'Disallow: /teacher/bundles',
    'Disallow: /teacher/students',
    'Disallow: /teacher/exams',
    'Disallow: /teacher/revenue',
    'Disallow: /teacher/monthly-exams',
    'Disallow: /teacher/videos',
    'Disallow: /monthly-exams/*/player',
    'Disallow: /monthly-exams/*/results',
    'Disallow: /connect-telegram',
    'Disallow: /change-password',
    'Disallow: /forgot-password',
    'Disallow: /reset-password',
    'Disallow: /pending-approval',
    'Disallow: /rejected-account',
    'Disallow: /maintenance',
    'Disallow: /api/',
    'Disallow: /api/*',
    '',
    `Sitemap: ${HOST}/sitemap.xml`,
    `Sitemap: ${HOST}/sitemap-teachers.xml`,
    `Sitemap: ${HOST}/sitemap-courses.xml`,
    '',
  ].join('\n');

  fs.writeFileSync(path.join(publicDir, 'robots.txt'), robotsTxt, 'utf8');

  console.log('[Sitemap Generator] Generated sitemap.xml, sitemap-teachers.xml, sitemap-courses.xml, and robots.txt successfully!');
}

generate().catch((err) => {
  console.error('[Sitemap Generator] Fatal error generating sitemaps:', err);
  process.exit(1);
});
