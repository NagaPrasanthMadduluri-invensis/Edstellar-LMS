/**
 * Product languages (server/specs/i18n.md): the sign-in page offers the five
 * languages before anyone is known; a learner chooses Arabic in My profile
 * and the portal turns Arabic and right-to-left; "Organization default" puts
 * them back on the organisation's language; and an admin's organisation
 * default reaches a learner who has not chosen one. Course content is never
 * translated, so this checks the product's own words only.
 */
import { test, expect, signIn, db, apiAs, fx } from './support.mjs';
import { newLearner, pageAs } from './helpers-1.mjs';

test('the sign-in page switches language before sign-in', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByText('Sign in to your account')).toBeVisible();
  await page.locator('#login-language').selectOption('fr');
  await expect(page.getByText('Connectez-vous à votre compte')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');

  await page.locator('#login-language').selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByText('سجّل الدخول إلى حسابك')).toBeVisible();
  // Leave the browser on English for the journeys that follow.
  await page.locator('#login-language').selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});

test('a learner picks Arabic from the top bar; the portal turns right-to-left, then follows the organisation again', async ({ page }) => {
  const learner = await newLearner('A', 'Lng');
  await signIn(page, learner);
  await page.goto('/dashboard');

  // The language menu sits beside THEME, reading "EN" with a dropdown arrow.
  const menu = page.locator('#topbar-language');
  await expect(menu).toContainText('EN');
  await menu.click();
  await page.getByRole('menuitem', { name: /العربية/ }).click();

  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  const [row] = await db('SELECT locale FROM users WHERE id = $1', [learner.id]);
  expect(row.locale).toBe('ar');

  // It sticks across pages, and the sidebar speaks Arabic.
  await page.goto('/my-courses');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('link', { name: 'الرئيسية' }).first()).toBeAttached();
  await expect(page.locator('#topbar-language')).toContainText('AR');

  // My profile no longer carries a language field.
  await page.getByRole('button', { name: new RegExp(`^${learner.firstName}`) }).first().click();
  await page.getByRole('menuitem').first().click();
  await expect(page.locator('#profile-language')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Back to the organisation's default (English) from the same menu.
  await page.locator('#topbar-language').click();
  await page.locator('#topbar-language-org').click();
  await expect.poll(async () => (await db('SELECT locale FROM users WHERE id = $1', [learner.id]))[0].locale).toBeNull();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test("an organisation's default language reaches a learner who has not chosen one", async ({ page }) => {
  const learner = await newLearner('B', 'Org');
  const [{ organization_id: orgId }] = await db('SELECT organization_id FROM users WHERE id = $1', [learner.id]);
  // Sign in (and pass the first-sign-in privacy notice) in English first: the
  // shared helper clicks the notice's English button.
  await signIn(page, learner, { fresh: true });
  await db("UPDATE organizations SET default_locale = 'es' WHERE id = $1", [orgId]);
  try {
    await page.goto('/dashboard');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.getByRole('link', { name: 'Inicio' }).first()).toBeAttached();
  } finally {
    await db("UPDATE organizations SET default_locale = 'en' WHERE id = $1", [orgId]);
  }
});

/*
 * The admin portal in Arabic (owner decision 6, specs/i18n.md): every admin
 * page renders right-to-left with no untranslated message key on screen and
 * no script error. Course names, people and skills stay as written, so the
 * check is for raw keys and crashes, not for the absence of Latin text.
 */
const ADMIN_PAGES = ['/admin/dashboard', '/admin/analytics', '/admin/reports', '/admin/ai-insights', '/admin/skills',
  '/admin/users', '/admin/departments', '/admin/roles', '/admin/email', '/admin/courses', '/admin/journeys',
  '/admin/assign-learning', '/admin/sessions', '/admin/calendar', '/admin/certificates', '/admin/leaderboard',
  '/admin/learning-hours', '/admin/surveys', '/admin/services', '/admin/activity', '/admin/community',
  '/admin/referrals', '/admin/data-requests', '/admin/scorm', '/admin/change-password'];
const RAW_KEY = /\b(admin(Sessions|People|Courses|Library|Content|Insights|Engage|Org)|trainer|common|courses|lessons|sessions|progress|account|nav)\.[a-z][A-Za-z0-9]*(\.[A-Za-z0-9]+)*\b/;

test('every admin page renders in Arabic, right-to-left, with no raw message keys', async ({ browser }) => {
  test.setTimeout(600_000);
  const admin = fx().A.admin;
  const [{ id }] = await db('SELECT id FROM users WHERE email = $1', [admin.email]);
  await db("UPDATE users SET locale = 'ar' WHERE id = $1", [id]);
  try {
    const page = await pageAs(browser, admin);
    const errors = [];
    page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`));
    for (const path of ADMIN_PAGES) {
      await page.goto(path);
      await page.waitForLoadState('networkidle').catch(() => {});
      await expect(page.locator('html'), path).toHaveAttribute('dir', 'rtl');
      const text = await page.locator('body').innerText();
      expect(text.match(RAW_KEY)?.[0] ?? null, `${path} shows a raw key`).toBeNull();
    }
    // The sidebar speaks Arabic too.
    await expect(page.getByRole('link', { name: 'لوحة التحكم' }).first()).toBeAttached();
    expect(errors).toEqual([]);
    await page.context().close();
  } finally {
    await db('UPDATE users SET locale = NULL WHERE id = $1', [id]);
  }
});

test('every trainer page renders in Arabic, right-to-left, with no raw message keys', async ({ page }) => {
  const trainer = fx().A.trainer;
  const [{ id }] = await db('SELECT id FROM users WHERE email = $1', [trainer.email]);
  const errors = [];
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`));
  await signIn(page, trainer);
  await db("UPDATE users SET locale = 'ar' WHERE id = $1", [id]);
  try {
    for (const path of ['/trainer/sessions', '/trainer/calendar', '/trainer/feedback', '/trainer/change-password']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle').catch(() => {});
      await expect(page.locator('html'), path).toHaveAttribute('dir', 'rtl');
      const text = await page.locator('body').innerText();
      expect(text.match(RAW_KEY)?.[0] ?? null, `${path} shows a raw key`).toBeNull();
    }
    await expect(page.getByRole('link', { name: 'جلساتي' }).first()).toBeAttached();
    expect(errors).toEqual([]);
  } finally {
    await db('UPDATE users SET locale = NULL WHERE id = $1', [id]);
  }
});
