/**
 * The admin portal fits a phone (owner, 2026-12-08; CONTEXT.md §15 Admin on a
 * phone): at 375 and 425 px no admin page scrolls sideways, and a popup stays
 * inside the screen with its title and its buttons on it. A wide table may
 * scroll inside its own card; the PAGE never does.
 */
import { test, expect, fx } from './support.mjs';
import { pageAs } from './helpers-1.mjs';

const PAGES = [
  '/admin/dashboard', '/admin/analytics', '/admin/reports', '/admin/leaderboard',
  '/admin/learning-hours', '/admin/ai-insights', '/admin/users', '/admin/departments',
  '/admin/roles', '/admin/courses', '/admin/journeys', '/admin/assign-learning',
  '/admin/sessions', '/admin/calendar', '/admin/scorm', '/admin/certificates',
  '/admin/skills', '/admin/surveys', '/admin/community', '/admin/integrations',
  '/admin/email', '/admin/activity', '/admin/data-requests', '/admin/services',
  '/admin/referrals', '/admin/change-password',
];

/** How far the document is wider than the screen; 0 when it fits. */
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** The open popup's box against the screen, and whether its title and buttons are on it. */
async function popupFits(page) {
  const dialog = page.getByRole('dialog').last();
  await expect(dialog).toBeVisible();
  return dialog.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const onScreen = (n) => {
      if (!n) return true;
      const b = n.getBoundingClientRect();
      return b.top >= 0 && b.bottom <= window.innerHeight + 1;
    };
    return {
      inside: r.left >= 0 && r.right <= window.innerWidth + 1 && r.top >= 0 && r.bottom <= window.innerHeight + 1,
      wide: el.scrollWidth - el.clientWidth,
      title: onScreen(el.querySelector('[data-slot="dialog-title"]')),
      footer: onScreen(el.querySelector('[data-slot="dialog-footer"]')),
    };
  });
}

for (const width of [375, 425]) {
  test(`every admin page fits a ${width}px phone`, async ({ browser }) => {
    test.setTimeout(240_000);
    const admin = await pageAs(browser, fx().A.admin);
    await admin.setViewportSize({ width, height: 800 });
    const offenders = [];
    for (const path of PAGES) {
      await admin.goto(path);
      await expect(admin.getByRole('heading').first()).toBeVisible();
      await admin.waitForLoadState('networkidle');
      const over = await sideways(admin);
      if (over > 0) offenders.push(`${path} +${over}px`);
    }
    expect(offenders, 'pages wider than the screen').toEqual([]);
  });

  test(`admin popups stay inside a ${width}px phone`, async ({ browser }) => {
    const admin = await pageAs(browser, fx().A.admin);
    await admin.setViewportSize({ width, height: 800 });

    // A long form: Add User. Its title and Save/Cancel must stay on screen.
    await admin.goto('/admin/users');
    await admin.getByRole('button', { name: /Add User/ }).click();
    let fit = await popupFits(admin);
    expect(fit).toEqual({ inside: true, wide: 0, title: true, footer: true });
    await admin.keyboard.press('Escape');

    // The course form, with its selects and thumbnail field.
    await admin.goto('/admin/courses');
    await admin.getByRole('button', { name: /Add course/ }).first().click();
    fit = await popupFits(admin);
    expect(fit).toEqual({ inside: true, wide: 0, title: true, footer: true });
    await admin.keyboard.press('Escape');
    expect(await sideways(admin)).toBeLessThanOrEqual(0);
  });
}
