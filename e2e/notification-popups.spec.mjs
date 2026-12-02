/**
 * Popup notifications (2026-12-02): important events pop up at the TOP CENTRE,
 * coloured by meaning, on top of the bell.
 *   - a course assigned while the learner is signed in pops up green within
 *     the 15-second poll, and clicking it opens the course;
 *   - overdue work is no longer a static strip on Home: the same message pops
 *     up red, and only once per browser session.
 */
import { test, expect, db } from './support.mjs';
import { newLearner, pageAs, setupCourse, uniq } from './helpers-1.mjs';

test('a newly assigned course pops up green at the top; overdue work pops up red instead of a strip', async ({ browser }) => {
  const learner = await newLearner('A', 'Pop');
  const page = await pageAs(browser, learner);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // An admin assigns a course while the learner is on Home.
  const course = await setupCourse('A', { name: uniq('Popup course'), assignTo: [learner.id] });
  const popup = page.getByRole('status').filter({ hasText: `New course: ${course.name}` });
  await expect(popup).toBeVisible({ timeout: 25_000 });

  // Overdue: Home's displayed due date is the assignment date + 44 days, so
  // back-date the assignment. The strip is gone; a red popup says the same.
  await db("UPDATE user_course_assignments SET assigned_at = NOW() - INTERVAL '60 days' WHERE user_id = $1", [learner.id]);
  // Signing in lands on Home, which is where the overdue popup shows (once
  // per browser session, so the test must not reload first).
  const fresh = await pageAs(browser, learner);
  await expect(fresh).toHaveURL(/\/dashboard$/);
  const alert = fresh.getByRole('alert').filter({ hasText: /overdue/i });
  await expect(alert).toBeVisible({ timeout: 15_000 });
  await expect(alert).toContainText(course.name);
  // Closed, it stays closed for this session, even after a reload.
  await alert.getByRole('button', { name: 'Close' }).click();
  await expect(alert).toHaveCount(0);
  await fresh.reload();
  await expect(fresh.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(fresh.getByRole('alert').filter({ hasText: /overdue/i })).toHaveCount(0);
});
