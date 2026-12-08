/**
 * Learner search in the top bar (CONTEXT.md Learner search, 2026-12-08):
 *   - a learner sees the search field in the top bar, just before THEME;
 *   - Ctrl/Cmd+K and "/" open it; it finds a page and an assigned course;
 *     Enter opens the highlighted result;
 *   - admins and trainers have no search (the endpoint is learner-only).
 */
import { test, expect, fx } from './support.mjs';
import { newLearner, pageAs, setupCourse, uniq } from './helpers-1.mjs';

test('Learner search: in the top bar, opened by keys, finds pages and courses', async ({ browser }) => {
  const learner = await newLearner('A', 'Finder');
  const course = await setupCourse('A', { name: uniq('Findable quantum'), lessons: 1, assignTo: [learner.id] });

  const page = await pageAs(browser, learner);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dashboard');

  // The trigger sits before the THEME switch in the top bar.
  const trigger = page.getByTestId('learner-search-trigger');
  await expect(trigger).toBeVisible();
  const order = await page.evaluate(() => {
    const s = document.querySelector('[data-testid="learner-search-trigger"]');
    const th = document.querySelector('button[role="switch"][aria-label="Colourful theme"]');
    return s && th ? Boolean(s.compareDocumentPosition(th) & Node.DOCUMENT_POSITION_FOLLOWING) : null;
  });
  expect(order).toBe(true);

  // Ctrl+K opens it; a page is found by name.
  await page.locator('main').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Search Spectra' });
  await expect(dialog).toBeVisible();
  const box = dialog.getByRole('combobox');
  await expect(box).toBeFocused();
  await box.fill('leaderboard');
  await expect(dialog.getByRole('group', { name: 'Pages' }).getByRole('option', { name: /Leaderboard/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // "/" opens it too; an assigned course is found and Enter opens it.
  await page.keyboard.press('/');
  await expect(dialog).toBeVisible();
  await box.fill('Findable quantum');
  const courses = dialog.getByRole('group', { name: 'Courses' });
  await expect(courses.getByRole('option', { name: new RegExp(course.name) })).toBeVisible({ timeout: 10_000 });
  await box.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/my-courses/${course.publicId}`));
});

test('Learner search on a phone is an icon that opens the same search', async ({ browser }) => {
  const learner = await newLearner('A', 'Phone');
  const page = await pageAs(browser, learner);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/dashboard');
  const trigger = page.getByTestId('learner-search-trigger');
  await expect(trigger).toBeVisible();
  const { width } = await trigger.boundingBox();
  expect(width).toBeLessThan(60);
  await trigger.click();
  await expect(page.getByRole('dialog', { name: 'Search Spectra' })).toBeVisible();
});

test('Admins and trainers have no learner search', async ({ browser }) => {
  const A = fx().A;
  const admin = await pageAs(browser, A.admin);
  await admin.goto('/admin/dashboard');
  await expect(admin.getByRole('banner').or(admin.locator('header')).first()).toBeVisible();
  await expect(admin.getByTestId('learner-search-trigger')).toHaveCount(0);

  const trainer = await pageAs(browser, A.trainer);
  await trainer.goto('/trainer/sessions');
  await expect(trainer.locator('header').first()).toBeVisible();
  await expect(trainer.getByTestId('learner-search-trigger')).toHaveCount(0);
});
