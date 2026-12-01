/**
 * i18n smoke crawl (specs/i18n.md). Signs in as a learner on the dev site,
 * switches the account's language, visits every learner page and reports:
 *  - raw message keys on screen ("dashboard.hero.title"): a missing message;
 *  - script errors;
 *  - for non-English, the visible English words left (to tell UI leftovers
 *    from course content, which stays English by design).
 * Usage: node scripts/i18n-crawl.mjs <email> <password> [locales] [outDir]
 */
import { chromium } from "@playwright/test";
const [email, password, locs = "ar,es,fr,pt-BR", outDir = ""] = process.argv.slice(2);
const BASE = process.env.WEB || "http://localhost:3000";
const API = process.env.API || "http://localhost:3001";
const PAGES = ["/dashboard", "/my-courses", "/learning-paths", "/my-sessions", "/training-calendar", "/progress",
  "/ai-insights", "/achievements", "/leaderboard", "/certifications", "/catalogue", "/surveys", "/community",
  "/messages", "/my-data", "/team-learning", "/learning-hours", "/assessments", "/scorm", "/change-password"];
const KEYISH = /\b(common|auth|account|dashboard|courses|lessons|community|sessions|progress|language|nav)\.[a-zA-Z0-9]+(\.[a-zA-Z0-9]+)*\b/g;
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
await page.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 180000 });
await page.fill("#email", email); await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 180000 });
await page.waitForLoadState("networkidle").catch(() => {});
// The browser context's request client carries the session cookie and is not
// tied to the page, so a navigation in flight cannot break it.
const setLocale = async (locale) => (await page.request.patch(`${API}/api/auth/profile`, { data: { locale } })).status();
const report = {};
try {
  for (const locale of locs.split(",")) {
    await setLocale(locale);
    report[locale] = {};
    for (const p of PAGES) {
      const res = await page.goto(`${BASE}${p}`, { waitUntil: "networkidle", timeout: 180000 }).catch((e) => ({ status: () => e.message }));
      await page.waitForTimeout(1500);
      const text = await page.evaluate(() => document.body.innerText);
      const keys = [...new Set(text.match(KEYISH) || [])];
      const english = locale === "en" ? [] : [...new Set((text.match(/\b[A-Z][a-z]{2,}(?: [a-z]{2,}){0,3}\b/g) || []))].slice(0, 25);
      report[locale][p] = { status: res?.status?.() ?? "?", dir: await page.evaluate(() => document.documentElement.dir), keys, english };
      if (outDir) await page.screenshot({ path: `${outDir}/${locale}${p.replace(/\//g, "_")}.png` });
    }
  }
} finally {
  await setLocale(null);
  await browser.close();
}
console.log(JSON.stringify({ report, errors: errors.slice(0, 20) }, null, 1));
