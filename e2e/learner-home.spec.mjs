/**
 * The learner's Home (CONTEXT.md §15 Home, 2026-12-01 layout):
 *   - Achievements is ONE strip at the top, with points, rank, badges, streak,
 *     certificates and skills;
 *   - "Continue learning" leads the main column with the course in progress,
 *     its lessons done and its percentage, and a Continue button into it;
 *   - the quick actions sit in the right-hand column on a wide screen, and as
 *     a scrolling row of chips under the greeting on a phone;
 *   - the learning coach is a floating "Your coach" button, not a page block,
 *     and opening it reveals the coach's guidance;
 *   - the date is shown once (in the top bar), not again above the greeting.
 */
import { test, expect } from './support.mjs';
import { api, newLearner, pageAs, setupCourse, uniq } from './helpers-1.mjs';
import { db } from './support.mjs';

test('Home: achievements on top, the course in progress, quick actions and the floating coach', async ({ browser }) => {
  const learner = await newLearner('A', 'Home');
  const course = await setupCourse('A', { name: uniq('Home course'), lessons: 2, assignTo: [learner.id] });
  // Half-way through: one of two lessons done, so the course is in progress.
  const me = await api(learner);
  const [l] = await db('SELECT public_id FROM lessons WHERE id = $1', [course.lessonIds[0]]);
  await me.post(`/api/learner/lessons/${l.public_id}/complete`, {});
  await me.ctx.dispose();

  const page = await pageAs(browser, learner);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dashboard');

  // The "Do now" card sits on Home: what is due this week, or that nothing is.
  const doNow = page.locator('section[aria-labelledby="home-do-now"]');
  await expect(doNow).toBeVisible();
  await expect(doNow.getByRole('heading', { name: /Do now|Nothing due this week/ })).toBeVisible();

  // Achievements, one strip at the top of the content.
  const achievements = page.locator('section', { has: page.getByRole('heading', { name: 'Achievements' }) });
  await expect(achievements).toBeVisible();
  for (const label of ['Points', 'Badges', 'Learning streak', 'Certificates', 'Skills earned']) {
    await expect(achievements.getByText(label, { exact: true })).toBeVisible();
  }

  // The course in progress leads the main column.
  const current = page.locator('section', { has: page.getByRole('heading', { name: 'Continue learning' }) });
  await expect(current.getByRole('heading', { name: course.name })).toBeVisible();
  await expect(current.getByText('1 of 2 lessons')).toBeVisible();
  await expect(current.getByText('50%')).toBeVisible();

  // Quick actions in the right-hand column, Messages among them.
  const quick = page.getByRole('navigation', { name: 'Quick actions' });
  await expect(quick).toBeVisible();
  await expect(quick.getByRole('link', { name: /Messages/ })).toHaveAttribute('href', '/messages');

  // This month: the hours against the goal, with the pace in words; and
  // Your learning: one square per assigned course, every count labelled.
  const month = page.locator('section', { has: page.getByRole('heading', { name: 'This month' }) });
  await expect(month.getByText(/of \d+(\.\d+)?h goal/)).toBeVisible();
  await expect(month.getByRole('meter')).toBeVisible();
  const mix = page.locator('section', { has: page.getByRole('heading', { name: 'Your learning' }) });
  await expect(mix.getByText('1 in progress')).toBeVisible();

  // The date is not repeated above the greeting (the top bar has it).
  const weekday = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  await expect(page.locator('main').getByText(weekday, { exact: true })).toHaveCount(0);

  // The coach floats; opening it reveals the guidance.
  const coach = page.getByRole('button', { name: /^Open your learning coach/ });
  await expect(coach).toBeVisible();
  await coach.click();
  const dialog = page.getByRole('dialog', { name: 'AI guidance' });
  await expect(dialog.getByRole('heading', { name: 'Your learning coach' })).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  // Closed, the button stays and now reopens the last guidance.
  // The coach opens as a dialog; closed, focus returns to the button, which
  // now reopens the last guidance instead of calling the model again.
  const reopen = page.getByRole('button', { name: "Open your learning coach's last guidance" });
  await expect(reopen).toBeVisible();
  await expect(reopen).toBeFocused();

  // The right-hand column: booked sessions, and recent activity dated in
  // calendar days (it once read "-1 days ago" for something done today).
  const aside = page.locator('aside');
  await expect(aside.getByRole('heading', { name: 'Upcoming sessions' })).toBeVisible();
  await expect(aside.getByRole('heading', { name: 'Recent activity' })).toBeVisible();
  await expect(aside.getByText('Today').first()).toBeVisible();
  await expect(aside.getByText(/^-\d+ days? ago$/)).toHaveCount(0);

  // Scrolled down, the coach shrinks to its icon so it does not sit over the
  // right-hand column; it stays one click away.
  // (Focus first moves off the button: a focused button shows its label.)
  await reopen.evaluate((el) => el.blur());
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.getByText('Your coach', { exact: true })).toBeHidden();
  await expect(reopen).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));

  // Continue goes into the course.
  await current.getByRole('link', { name: 'Continue' }).click();
  await expect(page).toHaveURL(new RegExp(`/my-courses/${course.publicId}`));
});

test('Home on a phone: quick actions ride under the greeting as chips', async ({ browser }) => {
  const learner = await newLearner('A', 'Phone');
  const page = await pageAs(browser, learner);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dashboard');
  const chips = page.getByRole('navigation', { name: 'Quick actions' });
  await expect(chips).toBeVisible();
  await expect(chips.getByRole('link', { name: 'Browse catalogue' })).toBeVisible();
  // No sideways scroll on the page itself.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
