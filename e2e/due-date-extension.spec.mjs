/**
 * Due-date lock and "Ask for more time" (run 2026-12-07-due-date-lock, 0098):
 * an overdue unfinished course locks; the learner asks for more time from the
 * course page; an admin approves it from the Dashboard panel / Assign
 * Learning; the course reopens with "More time granted until".
 */
import { test, expect, fx, db } from './support.mjs';
import { newLearner, pageAs, setupCourse, uniq } from './helpers-1.mjs';

test('an overdue course locks, the learner asks for more time, the admin approves and it reopens', async ({ browser }) => {
  const A = fx().A;
  const learner = await newLearner('A', 'Dd');
  const course = await setupCourse('A', { name: uniq('Overdue course'), lessons: 2, assignTo: [learner.id] });
  await db("UPDATE user_course_assignments SET due_date = to_char(CURRENT_DATE - 1, 'YYYY-MM-DD') WHERE user_id = $1 AND course_id = $2", [learner.id, course.id]);

  const me = await pageAs(browser, learner);

  // My Courses: the card offers "Ask for more time".
  await me.goto('/my-courses');
  await expect(me.getByRole('link', { name: 'Ask for more time' }).first()).toBeVisible();

  // A lesson opened directly says the course is locked.
  await me.goto(`/my-courses/${course.publicId}/lessons/${course.lessonIds[0]}`);
  await expect(me.getByRole('heading', { name: 'This course is locked' })).toBeVisible();

  // The course page explains the lock and asks.
  await me.goto(`/my-courses/${course.publicId}`);
  await expect(me.getByText('This course passed its due date, so it is locked.')).toBeVisible();
  await me.getByRole('button', { name: 'Ask for more time' }).click();
  const dialog = me.getByRole('dialog');
  await expect(dialog.getByText('You have 2 requests left for this course.')).toBeVisible();
  await dialog.getByLabel('Why do you need more time?').fill('too short');
  await expect(dialog.getByRole('button', { name: 'Send request' })).toBeDisabled();
  await dialog.getByLabel('Why do you need more time?').fill('I was on medical leave for two weeks.');
  await dialog.getByRole('button', { name: 'Send request' }).click();
  await expect(dialog).toBeHidden();
  await expect(me.getByTestId('lock-state')).toHaveText(/More time requested/);
  const [req] = await db("SELECT id FROM due_date_extension_requests WHERE user_id = $1 AND status = 'pending'", [learner.id]);
  expect(req).toBeTruthy();

  // Admin: the Dashboard panel points at Assign Learning, where it is approved.
  const admin = await pageAs(browser, A.admin);
  await admin.goto('/admin/dashboard');
  const panel = admin.getByTestId('more-time-panel');
  await expect(panel).toBeVisible();
  await panel.getByRole('link', { name: 'See all' }).click();
  await expect(admin).toHaveURL(/\/admin\/assign-learning#more-time$/);
  const row = admin.getByTestId('more-time-row').filter({ hasText: course.name });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Approve' }).click();
  const decide = admin.getByRole('dialog');
  await expect(decide.getByRole('button', { name: 'Approve and set date' })).toBeDisabled();
  const next = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  await decide.getByLabel('New due date').fill(next);
  await decide.getByRole('button', { name: 'Approve and set date' }).click();
  await expect(decide).toBeHidden();
  await expect(admin.getByRole('status')).toContainText(`for ${course.name}`);
  const [after] = await db('SELECT due_date FROM user_course_assignments WHERE user_id = $1 AND course_id = $2', [learner.id, course.id]);
  expect(String(after.due_date).slice(0, 10)).toBe(next);

  // Learner: the course is open again.
  await me.reload();
  await expect(me.getByTestId('more-time-granted')).toBeVisible();
  await expect(me.getByRole('button', { name: 'Ask for more time' })).toHaveCount(0);
  await me.goto(`/my-courses/${course.publicId}/lessons/${course.lessonIds[0]}`);
  await expect(me.getByRole('heading', { name: 'This course is locked' })).toHaveCount(0);
});
