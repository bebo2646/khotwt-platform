import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE_URL = process.env.QA_BASE_URL || 'http://localhost:5173';
const SCREENSHOT_DIR = process.env.QA_SCREENSHOT_DIR || '';
const MODE = process.env.QA_MODE || 'audit'; // 'audit' or 'regression'

const WIDTHS = [360, 390, 412, 768, 1024, 1440];
const THEMES = ['dark', 'light'];

const PUBLIC_ROUTES = [
  '/',
  '/courses',
  '/teachers',
  '/course/4',
  '/course/' + encodeURIComponent('منهج-الهندسه-تالتة-اعدادي-كامل-2027'),
  '/teacher/12',
  '/teacher/156',
  '/departments',
  '/departments/school',
  '/monthly-exams',
  '/login',
  '/register',
  '/forgot-password',
  '/teacher',
  '/chemistry',
  '/physics',
  '/grade-3-secondary',
];

async function run() {
  if (SCREENSHOT_DIR) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }

  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
  });

  const issues = [];
  let totalChecks = 0;

  try {
    for (const theme of THEMES) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        locale: 'ar-EG',
      });

      await context.addInitScript((t) => {
        localStorage.setItem('elm_theme', t);
      }, theme);

      const page = await context.newPage();

      const consoleErrors = [];
      const failedRequests = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });
      page.on('pageerror', (err) => {
        consoleErrors.push(`PAGEERROR: ${err.message}`);
      });
      page.on('response', (res) => {
        if (res.status() >= 400 && !res.url().includes('favicon')) {
          failedRequests.push(`${res.status()} ${res.url()}`);
        }
      });

      for (const route of PUBLIC_ROUTES) {
        consoleErrors.length = 0;
        failedRequests.length = 0;

        await page.setViewportSize({ width: 390, height: 844 });
        try {
          await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle', timeout: 15000 });
        } catch {
          await page.waitForTimeout(800);
        }
        await page.waitForTimeout(400);

        const targetWidths = MODE === 'regression' ? [360, 390, 412, 768, 1024, 1440] : WIDTHS;

        for (const width of targetWidths) {
          totalChecks++;
          await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
          await page.waitForTimeout(180);

          const metrics = await page.evaluate(() => {
            const docEl = document.documentElement;
            const body = document.body;
            const innerWidth = window.innerWidth;
            const scrollWidth = Math.max(docEl.scrollWidth, body ? body.scrollWidth : 0);

            const culprits = [];
            const all = document.querySelectorAll('*');
            for (const el of all) {
              const style = window.getComputedStyle(el);
              if (style.display === 'none' || style.visibility === 'hidden') continue;
              const rect = el.getBoundingClientRect();
              if (rect.width === 0 || rect.height === 0) continue;
              if (style.pointerEvents === 'none' && (style.position === 'fixed' || style.position === 'absolute')) continue;
              if (rect.right > innerWidth + 2 || rect.left < -2) {
                let clipped = false;
                let p = el.parentElement;
                while (p && p !== document.documentElement) {
                  const ps = window.getComputedStyle(p);
                  if (['hidden', 'clip', 'auto', 'scroll'].includes(ps.overflowX)) {
                    const pr = p.getBoundingClientRect();
                    if (pr.left >= -2 && pr.right <= innerWidth + 2) {
                      clipped = true;
                      break;
                    }
                  }
                  p = p.parentElement;
                }
                if (!clipped) {
                  culprits.push({
                    tag: el.tagName,
                    cls: typeof el.className === 'string' ? el.className.slice(0, 90) : '',
                    left: Math.round(rect.left),
                    right: Math.round(rect.right),
                    width: Math.round(rect.width),
                  });
                  if (culprits.length >= 6) break;
                }
              }
            }

            const brokenImages = [];
            for (const img of document.querySelectorAll('img')) {
              if (img.complete && img.naturalWidth === 0 && img.offsetParent !== null) {
                brokenImages.push(img.getAttribute('src') || 'empty');
              }
            }

            const nav = document.querySelector('header nav');
            const headerRect = nav ? nav.getBoundingClientRect() : null;

            const bodyText = body ? body.innerText : '';
            const hasStaleKicked = bodyText.includes('تم تسجيل الدخول من جهاز آخر');

            const wa = document.querySelector('a[href*="wa.me"]');
            let waOverlap = null;
            if (wa) {
              const wr = wa.getBoundingClientRect();
              const targets = document.querySelectorAll('button[type="submit"], input, a[href="/register"], a[href="/login"]');
              for (const t of targets) {
                const tr = t.getBoundingClientRect();
                if (tr.width === 0 || tr.height === 0) continue;
                const overlaps = !(wr.right < tr.left || wr.left > tr.right || wr.bottom < tr.top || wr.top > tr.bottom);
                if (overlaps) {
                  waOverlap = { tag: t.tagName, text: (t.textContent || t.getAttribute('placeholder') || '').trim().slice(0, 40) };
                  break;
                }
              }
            }

            return {
              innerWidth,
              scrollWidth,
              overflow: scrollWidth > innerWidth + 1,
              culprits,
              brokenImages,
              headerTop: headerRect ? Math.round(headerRect.top) : null,
              headerLeft: headerRect ? Math.round(headerRect.left) : null,
              headerRight: headerRect ? Math.round(headerRect.right) : null,
              hasStaleKicked,
              waOverlap,
            };
          });

          const hasIssue =
            metrics.overflow ||
            metrics.culprits.length > 0 ||
            metrics.brokenImages.length > 0 ||
            (width === 360 && (consoleErrors.length > 0 || failedRequests.length > 0)) ||
            (route === '/login' && metrics.hasStaleKicked) ||
            Boolean(metrics.waOverlap);

          if (hasIssue) {
            issues.push({
              route,
              theme,
              width,
              ...metrics,
              consoleErrors: width === 360 ? [...consoleErrors] : [],
              failedRequests: width === 360 ? [...failedRequests] : [],
            });
          }

          if (SCREENSHOT_DIR && (width === 390 || width === 360 || width === 1440) && ['/', '/course/4', '/login', '/register', '/teacher/12', '/courses'].includes(route)) {
            const safeRoute = route === '/' ? 'home' : route.replace(/[^a-z0-9]/gi, '_').replace(/^_+|_+$/g, '');
            const fileName = `${safeRoute}_${theme}_${width}.png`;
            await page.screenshot({ path: path.join(SCREENSHOT_DIR, fileName), fullPage: false });
          }
        }
      }

      await context.close();
    }
  } finally {
    await browser.close();
  }

  console.log(`\n=== QA OVERFLOW & UI AUDIT COMPLETE (${totalChecks} checks) ===`);
  const overflowIssues = issues.filter((i) => i.overflow || i.culprits.length > 0);
  console.log(`Overflow/clipping issues: ${overflowIssues.length}`);
  console.log(`Total checks with any issue: ${issues.length}`);

  for (const item of issues) {
    console.log(JSON.stringify(item));
  }

  if (MODE === 'regression' && overflowIssues.length > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
