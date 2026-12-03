/**
 * The lesson player's "Course content" panel (CONTEXT.md §5 Lesson): on a wide
 * screen it is as tall as the window and sticks beside the lesson, so it never
 * stops short halfway down the page, and the current lesson is scrolled into
 * view inside its own list (owner, 2026-12-03).
 */
import { test, expect, db } from './support.mjs';
import { api, newLearner, pageAs, setupCourse } from './helpers-1.mjs';

test('the course content panel fills the window, sticks beside the lesson and shows the current lesson', async ({ browser }) => {
  const learner = await newLearner('A', 'Pl');
  const course = await setupCourse('A', { lessons: 24, assignTo: [learner.id] });
  await db('UPDATE courses SET is_active = 1 WHERE id = $1', [course.id]);
  // Lessons unlock in order: finish the first 23 so the last one is open.
  const ids = await db('SELECT id, public_id FROM lessons WHERE id = ANY($1::int[])', [course.lessonIds]);
  const pid = new Map(ids.map((r) => [r.id, r.public_id]));
  const me = await api(learner);
  for (const id of course.lessonIds.slice(0, -1)) await me.post(`/api/learner/lessons/${pid.get(id)}/complete`, {});
  const last = { public_id: pid.get(course.lessonIds.at(-1)) };

  const page = await pageAs(browser, learner);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/my-courses/${course.publicId}/lessons/${last.public_id}`);

  // The header: a visible way back, the lesson title as the heading, and
  // the position as its own pill rather than run into the course name.
  await expect(page.getByRole('button', { name: 'Back to Course' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Lesson 24' })).toBeVisible();
  await expect(page.getByText('Lesson 24 of 24', { exact: true })).toBeVisible();
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/lesson-top.png` });

  const current = page.locator('[aria-current="true"]');
  await expect(current).toContainText('Lesson 24');
  // Lesson 24 is the last of 24, far below the panel's fold: it was scrolled
  // into view inside the list, not left for the learner to find.
  await expect(current).toBeInViewport({ ratio: 1 });
  // A link lesson is a document in the list as in the header.
  await expect(current).toContainText('Document');

  // Scroll the page to the very end: the panel is still beside the lesson and
  // reaches close to the bottom of the window, rather than ending part way.
  await page.mouse.wheel(0, 5000);
  const panel = page.locator('[aria-current="true"]').locator('xpath=ancestor::*[@data-slot="card"][1]');
  const box = await panel.boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeGreaterThan(900 * 0.75);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/lesson-bottom.png` });
});

test('a locked lesson says which lesson unlocks it, and a finished lesson says Completed once', async ({ browser }) => {
  const learner = await newLearner('A', 'Lock');
  const course = await setupCourse('A', { lessons: 3, assignTo: [learner.id] });
  await db('UPDATE courses SET is_active = 1 WHERE id = $1', [course.id]);
  const ids = await db('SELECT id, public_id FROM lessons WHERE id = ANY($1::int[])', [course.lessonIds]);
  const pid = new Map(ids.map((r) => [r.id, r.public_id]));
  const me = await api(learner);
  await me.post(`/api/learner/lessons/${pid.get(course.lessonIds[0])}/complete`, {});

  const page = await pageAs(browser, learner);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/my-courses/${course.publicId}/lessons/${pid.get(course.lessonIds[0])}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Lesson 1' })).toBeVisible();
  // Lesson 3 is locked until lesson 2 is done, and the row says so (audit LP5).
  await expect(page.getByText('Unlocks after “Lesson 2”')).toBeVisible();
  // One status for a finished lesson, not a chip, a sentence and a disabled button (audit LP4).
  await expect(page.getByText('Completed', { exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Completed' })).toHaveCount(0);
});
