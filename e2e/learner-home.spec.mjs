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
import { test, expect, fx } from './support.mjs';
import { localToday } from './helpers-4.mjs';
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
  // Short rail labels that fit, with the full name kept for assistive tech
  // (audit D7): "Catalogue" on screen, "Browse catalogue" as its name.
  await expect(quick.getByRole('link', { name: 'Browse catalogue' })).toContainText('Catalogue');
  // Each Achievements tile says what its number is, in words (audit D7).
  await expect(achievements.getByText('Earned so far', { exact: true })).toBeVisible();
  await expect(achievements.getByText(/^(of \d+ learners|Not ranked)$/)).toBeVisible();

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

  // The featured card's play goes straight into the next lesson (lesson 2),
  // not the course page (next_lesson, 2026-12-08).
  const [l2] = await db('SELECT public_id FROM lessons WHERE id = $1', [course.lessonIds[1]]);
  await current.getByRole('link', { name: 'Play next lesson' }).click();
  await expect(page).toHaveURL(new RegExp(`/my-courses/${course.publicId}/lessons/${l2.public_id}`));
});

test('Home course cards: play, the lessons map in place, a tag that filters, and Do now', async ({ browser }) => {
  const learner = await newLearner('A', 'Cards');
  // Featured: in progress, touched last. Its map is open by default.
  const lead = await setupCourse('A', { name: uniq('Cards lead'), lessons: 3, assignTo: [learner.id] });
  // A second course in progress, shown as a row whose map opens on demand.
  const other = await setupCourse('A', { name: uniq('Cards other'), lessons: 2, assignTo: [learner.id] });
  // Due soon (Do now), not started.
  const soon = await setupCourse('A', { name: uniq('Cards soon'), lessons: 1, assignTo: [learner.id] });
  // Overdue and therefore locked (Do now offers "Ask for more time").
  const late = await setupCourse('A', { name: uniq('Cards late'), lessons: 1, assignTo: [learner.id] });

  const me = await api(learner);
  const pid = async (id) => (await db('SELECT public_id FROM lessons WHERE id = $1', [id]))[0].public_id;
  await me.post(`/api/learner/lessons/${await pid(other.lessonIds[0])}/complete`, {});
  await me.post(`/api/learner/lessons/${await pid(lead.lessonIds[0])}/complete`, {});
  await me.ctx.dispose();
  // Due dates last: an overdue course refuses lesson completion.
  await db("UPDATE user_course_assignments SET due_date = to_char(CURRENT_DATE + 3, 'YYYY-MM-DD') WHERE user_id = $1 AND course_id = $2", [learner.id, soon.id]);
  await db("UPDATE user_course_assignments SET due_date = to_char(CURRENT_DATE - 2, 'YYYY-MM-DD') WHERE user_id = $1 AND course_id = $2", [learner.id, late.id]);

  const page = await pageAs(browser, learner);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dashboard');

  // Do now: both clocked courses, soonest problem first, each a card-row.
  const doNow = page.locator('section[aria-labelledby="home-do-now"]');
  await expect(doNow.getByRole('heading', { name: 'Do now' })).toBeVisible();
  // Overdue first, then due soon (byUrgency).
  await expect(doNow.getByTestId('home-course-row').first()).toContainText(late.name);
  const lateRow = doNow.getByTestId('home-course-row').filter({ hasText: late.name });
  await expect(lateRow.getByText(/^Overdue \d+ days?$/)).toBeVisible();
  await expect(lateRow.getByRole('link', { name: 'Ask for more time' }).first()).toHaveAttribute('href', `/my-courses/${late.publicId}#more-time`);
  const soonRow = doNow.getByTestId('home-course-row').filter({ hasText: soon.name });
  await expect(soonRow.getByText('Due in 3 days')).toBeVisible();
  await expect(soonRow.getByRole('link', { name: 'Play next lesson' }).first())
    .toHaveAttribute('href', `/my-courses/${soon.publicId}/lessons/${await pid(soon.lessonIds[0])}`);

  // Continue learning: the featured card with its course map open; lesson 1
  // done, lesson 2 current with play, lesson 3 locked with the reason.
  const current = page.locator('section[aria-labelledby="home-current"]');
  const featured = current.getByTestId('home-featured-course');
  await expect(featured.getByRole('heading', { name: lead.name })).toBeVisible();
  const map = featured.getByTestId('course-map');
  await expect(map.getByRole('button', { name: /Module 1/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(map.locator('[data-lesson-state="done"]')).toContainText('Lesson 1');
  await expect(map.locator('[data-lesson-state="current"]')).toContainText('Lesson 2');
  await expect(map.locator('[data-lesson-state="locked"]')).toContainText('Finish the lesson before this one');
  // Modules collapse.
  await map.getByRole('button', { name: /Module 1/ }).click();
  await expect(map.locator('[data-lesson-state]')).toHaveCount(0);
  await map.getByRole('button', { name: /Module 1/ }).click();

  // The other course is a row; its lessons load only when opened.
  const otherRow = current.getByTestId('home-course-row').filter({ hasText: other.name });
  await expect(otherRow.getByTestId('course-map')).toHaveCount(0);
  await otherRow.getByRole('button', { name: 'Show lessons' }).first().click();
  const otherMap = otherRow.getByTestId('course-map');
  await expect(otherMap.locator('[data-lesson-state="current"]')).toContainText('Lesson 2');
  // A lesson in the list plays.
  await otherMap.getByRole('link', { name: 'Play Lesson 2' }).click();
  await expect(page).toHaveURL(new RegExp(`/my-courses/${other.publicId}/lessons/${await pid(other.lessonIds[1])}`));

  // A category tag opens My Courses filtered to it.
  await page.goto('/dashboard');
  await page.locator('section[aria-labelledby="home-current"]').getByTestId('home-featured-course')
    .getByRole('link', { name: 'Show my courses in Technical' }).click();
  await expect(page).toHaveURL(/\/my-courses\?q=Technical/);
  await expect(page.getByRole('searchbox').or(page.getByPlaceholder(/search/i)).first()).toHaveValue('Technical');
});

test('Do now with nothing due is one green line', async ({ browser }) => {
  const learner = await newLearner('A', 'Clear');
  await setupCourse('A', { name: uniq('Clear course'), lessons: 1, assignTo: [learner.id] });
  const page = await pageAs(browser, learner);
  await page.goto('/dashboard');
  await expect(page.locator('#home-do-now')).toHaveText('Nothing due this week.');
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

test('Home counts the same courses everywhere: a session is not one of them (audit X1)', async ({ browser }) => {
  const A = fx().A;
  const learner = await newLearner('A', 'Scope');
  const course = await setupCourse('A', { name: uniq('Scope course'), lessons: 1, assignTo: [learner.id] });
  const me = await api(learner);
  const [l] = await db('SELECT public_id FROM lessons WHERE id = $1', [course.lessonIds[0]]);
  await me.post(`/api/learner/lessons/${l.public_id}/complete`, {});
  await me.ctx.dispose();
  // A rostered session as well: it has its own block, not a place in the counts.
  const admin = await api(A.admin);
  const { session } = await admin.post('/api/admin/sessions', {
    title: uniq('Scope workshop'), session_type: 'ILT', capacity: 10, trainer: 'derived', trainer_user_id: A.trainer.id,
    venue_url: 'Room 7', date: localToday(), start_time: '09:00', end_time: '10:00', enroll_mode: 'assigned',
  });
  await admin.post(`/api/admin/sessions/${session.id}/roster`, { user_id: learner.id });

  const page = await pageAs(browser, learner);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dashboard');
  // The summary and the Learning journey say the same thing.
  await expect(page.getByText('0 in progress · 0 to start · 1 of 1 completed')).toBeVisible();
  await expect(page.getByText('1 of 1 courses complete')).toBeVisible();
});

test('Home recommends only courses the learner does not have yet, and says what each builds (audit D4)', async ({ browser }) => {
  const learner = await newLearner('A', 'Rec');
  const stamp = Date.now();
  // Catalogue order is by name: a leading 000 keeps both on the first row.
  const held = await setupCourse('A', { name: `000 Held ${stamp}`, assignTo: [learner.id] });
  const open = await setupCourse('A', { name: `000 Open ${stamp}` });
  await db('UPDATE courses SET self_enrol = 1, is_active = 1 WHERE id = ANY($1::int[])', [[held.id, open.id]]);
  const admin = await api(fx().A.admin);
  const skillName = `Analysis ${stamp}`;
  const { skill } = await admin.post('/api/admin/skills', { name: skillName, domain: 'Technical' });
  await admin.put(`/api/admin/skills/course/${open.id}`, { skills: [{ skillId: skill.id, level: 'beginner' }] });
  // Not disposed: api() caches the admin session for every later test.

  const page = await pageAs(browser, learner);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Recommended courses', exact: true })).toBeVisible();
  const card = page.getByRole('link', { name: new RegExp(`000 Open ${stamp}`) });
  await expect(card).toBeVisible();
  await expect(card).toContainText(`Builds ${skillName}`);
  await expect(card).toContainText('View in catalogue');
  await expect(card).toHaveAttribute('href', '/catalogue');
  // A course already theirs is not a recommendation.
  // (It is still on Home where it belongs, under Continue learning.)
  await expect(page.locator('a[href="/catalogue"]', { hasText: `000 Held ${stamp}` })).toHaveCount(0);
});
