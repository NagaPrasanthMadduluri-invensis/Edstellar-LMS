/**
 * Product screenshots for the marketing pages (Spectra-LMS-Webpages). Captures
 * the fictional demo organisation "Lumen Works" (local org seeded by
 * scripts/seed-ai-demo.mjs + seed-history.mjs), never a real customer.
 * Admin screens through a platform support session, with its banner hidden;
 * learner screens as a demo learner.
 * Usage: node scripts/capture-product-shots.mjs <outDir> <orgId>
 */
import { chromium } from "@playwright/test";
const [out, orgId] = process.argv.slice(2);
const BASE = "http://localhost:3000", API = "http://localhost:3001";
const browser = await chromium.launch({ channel: "chrome" });
const ctxOpts = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

async function settle(page, extra = 2500) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(extra);
  // Hide the support-session banner and dev overlays: marketing shots show the product, not our tooling.
  await page.evaluate(() => {
    // The banner is the tallest element under 120px whose text starts "Support session".
    const bars = [...document.querySelectorAll("body *")].filter((el) =>
      /^Support session/.test(el.textContent?.trim() ?? "") && el.offsetHeight > 0 && el.offsetHeight < 120);
    bars.sort((a, b) => b.offsetHeight - a.offsetHeight || b.offsetWidth - a.offsetWidth);
    if (bars[0]) bars[0].style.display = "none";
    document.querySelectorAll("nextjs-portal").forEach((n) => n.remove());
  });
}
async function shot(page, name, anchor) {
  if (anchor) {
    const found = await page.evaluate((text) => {
      const el = [...document.querySelectorAll("h1,h2,h3,h4,p,span,div")]
        .find((e) => e.children.length === 0 && e.textContent.trim().startsWith(text) && e.offsetHeight > 0);
      if (!el) return false;
      // Scroll whichever ancestor scrolls (the window, or the portal's main pane).
      let box = el.parentElement;
      while (box && box !== document.body && !(box.scrollHeight > box.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
      const top = el.getBoundingClientRect().top;
      if (box && box !== document.body) box.scrollTop += top - 40; else window.scrollBy(0, top - 40);
      return true;
    }, anchor);
    console.log("anchor", anchor, found);
    await page.waitForTimeout(1500);
  }
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log("saved", name);
}
/** Run the AI panel on the page, if it offers one, and wait for its text. */
async function runAi(page) {
  const btn = page.getByRole("button", { name: /Analy[sz]e my (organisation|learning)|Guide my learning|Analy[sz]e/ }).first();
  if (await btn.isVisible().catch(() => false)) {
    await btn.click();
    await page.waitForTimeout(70000);
  }
}

// Admin, via support session into the demo org.
const admin = await (await browser.newContext(ctxOpts)).newPage();
await admin.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 180000 });
await admin.fill("#email", "superadmin@edstellar.com"); await admin.fill("#password", process.env.SA_PASSWORD);
await admin.click("button[type=submit]"); await admin.waitForURL(/platform/, { timeout: 180000 });
const imp = await admin.request.post(`${API}/api/auth/impersonate`, { data: { organization_id: Number(orgId) } });
console.log("impersonate", imp.status());
for (const [path, name, wait, anchor] of [
  ["/admin/dashboard", "admin-dashboard", 6000, null],
  ["/admin/dashboard", "admin-dashboard-engagement", 4000, "Completion status"],
  ["/admin/analytics", "admin-analytics", 4000, "Viewing"],
  ["/admin/analytics", "admin-analytics-charts", 3000, "Engagement over time"],
  ["/admin/ai-insights", "admin-ai-risk", 8000, "Learning Risk Radar"],
  ["/admin/dashboard", "admin-dashboard-actions", 4000, "Department progress"],
  ["/admin/ai-insights", "admin-ai-effectiveness", 3000, "Effectiveness map"],
  ["/admin/reports", "admin-reports", 4000, null],
  ["/admin/leaderboard", "admin-leaderboard", 3000, null],
]) {
  await admin.goto(`${BASE}${path}`, { timeout: 180000 }); await settle(admin, wait); await shot(admin, name, anchor);
}
await admin.request.post(`${API}/api/auth/exit-impersonation`).catch(() => {});

// Learner.
const learner = await (await browser.newContext(ctxOpts)).newPage();
await learner.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await learner.fill("#email", "karan.malhotra@demo.spectralms.com"); await learner.fill("#password", process.env.LEARNER_PASSWORD);
await learner.click("button[type=submit]"); await learner.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 180000 });
if (learner.url().includes("/consent")) { await learner.getByRole("checkbox").first().check().catch(() => {}); await learner.getByRole("button", { name: /continue|acknowledge|accept|agree/i }).first().click(); await learner.waitForURL((u) => !u.pathname.includes("/consent")); }
for (const [path, name, wait, anchor] of [
  ["/dashboard", "learner-home", 8000, null],
  ["/progress", "learner-progress", 3000, null],
  ["/achievements", "learner-achievements", 3000, null],
  ["/leaderboard", "learner-leaderboard", 3000, null],
]) {
  await learner.goto(`${BASE}${path}`, { timeout: 180000 }); await settle(learner, wait); await shot(learner, name, anchor);
}
await browser.close();
