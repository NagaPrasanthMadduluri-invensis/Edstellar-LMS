/**
 * The Course Catalogue and the Waitlist (CONTEXT.md §6 Self-enrolment, Give up
 * my place, §18.5 step 2): a one-seat open session; the first learner books
 * the place, the second joins the waitlist as number 1; the admin promotes
 * them from the waitlist; then the second learner gives up the place.
 */
import { test, expect, fx, db } from './support.mjs';
import { api, dbUntil, newLearner, pageAs, setupCourse, uniq } from './helpers-1.mjs';

test('a full open session queues the next learner, the admin promotes them, and they give the place up', async ({ browser }) => {
  const A = fx().A;
  const first = await newLearner('A', 'Wa');
  const second = await newLearner('A', 'Wb');
  const title = uniq('One seat clinic');

  // SETUP (not the subject): a one-seat ILT session open to self-enrolment.
  const admin = await api(A.admin);
  const created = await admin.post('/api/admin/sessions', {
    title, session_type: 'ILT', capacity: 1, trainer: 'derived', trainer_user_id: A.trainer.id,
    venue_url: 'Room 7', date: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10),
    start_time: '09:00', end_time: '10:00', enroll_mode: 'self',
  });
  const sessionId = (created.session ?? created).id;
  const [training] = await db('SELECT id FROM courses WHERE session_id = $1', [sessionId]);

  const openCard = (page) => page.locator('div')
    .filter({ has: page.getByRole('heading', { name: title }) })
    .filter({ has: page.getByRole('button') })
    .last();

  // ── First learner books the only place ──
  const p1 = await pageAs(browser, first);
  await p1.goto('/catalogue');
  // Sessions live on the catalogue's second tab.
  await p1.getByRole('tab', { name: /Live sessions/ }).click();
  await p1.getByPlaceholder('Search sessions, trainers…').fill(title);
  await expect(openCard(p1)).toContainText('1 left');
  await openCard(p1).getByRole('button', { name: 'Book my place' }).click();
  await expect(p1.getByText(`Your place on "${title}" is booked`)).toBeVisible();
  await expect(openCard(p1).getByRole('button', { name: /Booked, see My Sessions/ })).toBeVisible();
  await p1.context().close();

  // ── Second learner finds it full and joins the waitlist ──
  const p2 = await pageAs(browser, second);
  await p2.goto('/catalogue');
  // Sessions live on the catalogue's second tab.
  await p2.getByRole('tab', { name: /Live sessions/ }).click();
  await p2.getByPlaceholder('Search sessions, trainers…').fill(title);
  await expect(openCard(p2)).toContainText('Full');
  await openCard(p2).getByRole('button', { name: 'Join the waitlist' }).click();
  await expect(p2.getByText(`You are number 1 on the waitlist for "${title}"`)).toBeVisible();
  await expect(openCard(p2)).toContainText('Number 1 on the waitlist');

  const queued = await db('SELECT user_id FROM session_waitlist WHERE session_id = $1', [sessionId]);
  expect(queued.map((r) => r.user_id)).toEqual([second.id]);
  // Waitlisted is not enrolled: no roster row and no assignment.
  expect(await db('SELECT 1 FROM session_roster WHERE session_id = $1 AND user_id = $2', [sessionId, second.id])).toHaveLength(0);
  expect(await db('SELECT 1 FROM user_course_assignments WHERE user_id = $1 AND course_id = $2', [second.id, training.id])).toHaveLength(0);

  // ── Admin promotes from the waitlist ──
  const adminPage = await pageAs(browser, A.admin);
  await adminPage.goto('/admin/sessions');
  await adminPage.getByPlaceholder('Search title, trainer, type, venue…').fill(title);
  await adminPage.getByRole('button', { name: '1 waiting' }).click();
  const wl = adminPage.getByRole('dialog');
  await expect(wl.getByRole('heading', { name: `Waitlist: ${title}` })).toBeVisible();
  await expect(wl).toContainText(second.name);
  await wl.getByRole('button', { name: 'Enrol' }).click();
  await expect(wl.getByText('Nobody is waiting.')).toBeVisible();
  await adminPage.context().close();

  await dbUntil('SELECT 1 FROM session_roster WHERE session_id = $1 AND user_id = $2', [sessionId, second.id], (r) => r.length === 1, 'promoted onto roster');
  expect(await db('SELECT 1 FROM session_waitlist WHERE session_id = $1', [sessionId])).toHaveLength(0);
  expect(await db('SELECT 1 FROM user_course_assignments WHERE user_id = $1 AND course_id = $2', [second.id, training.id])).toHaveLength(1);

  // ── Second learner now holds a place, sees it in My Sessions, then gives it up ──
  await p2.goto('/my-sessions');
  await expect(p2.getByRole('heading', { name: title })).toBeVisible();
  await p2.goto('/catalogue');
  // Sessions live on the catalogue's second tab.
  await p2.getByRole('tab', { name: /Live sessions/ }).click();
  await p2.getByPlaceholder('Search sessions, trainers…').fill(title);
  // A booked session is hidden under the default "Not yet joined"; show all.
  await p2.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'All' }).click();
  await expect(openCard(p2).getByRole('button', { name: /Booked, see My Sessions/ })).toBeVisible();
  await openCard(p2).getByRole('button', { name: 'Give up my place' }).click();
  await expect(p2.getByText(`You have given up your place on "${title}".`)).toBeVisible();

  await dbUntil('SELECT 1 FROM session_roster WHERE session_id = $1 AND user_id = $2', [sessionId, second.id], (r) => r.length === 0, 'place given up');
  expect(await db('SELECT 1 FROM user_course_assignments WHERE user_id = $1 AND course_id = $2', [second.id, training.id])).toHaveLength(0);
  // The first learner keeps their booking.
  expect(await db('SELECT 1 FROM session_roster WHERE session_id = $1 AND user_id = $2', [sessionId, first.id])).toHaveLength(1);
  await p2.context().close();
});

/*
 * The catalogue's two tabs (2026-12-01): an e-learning course open to
 * self-enrolment is listed under Courses, never under Live sessions, and
 * "Start learning" puts it in My Courses and opens it; the admin's roster marks them
 * Self-enrolled.
 */
test('the Courses tab lists an open e-learning course, and joining it adds it to My Courses', async ({ browser }) => {
  const learner = await newLearner('A', 'Cat');
  const course = await setupCourse('A', { name: uniq('Open e-learning'), lessons: 2 });
  await db('UPDATE courses SET self_enrol = 1, is_active = 1 WHERE id = $1', [course.id]);

  const page = await pageAs(browser, learner);
  await page.goto('/catalogue');
  // Courses is the tab that opens first.
  await expect(page.getByRole('tab', { name: /Courses/ })).toHaveAttribute('aria-selected', 'true');
  await page.getByPlaceholder('Search courses, tags…').fill(course.name);
  const card = page.locator('div')
    .filter({ has: page.getByRole('heading', { name: course.name }) })
    .filter({ has: page.getByRole('button') })
    .last();
  await expect(card).toBeVisible();
  // The learner count says what it counts (audit CT3).
  await expect(card.getByText('No one enrolled yet')).toBeVisible();

  // Not on the Live sessions tab.
  await page.getByRole('tab', { name: /Live sessions/ }).click();
  await page.getByPlaceholder('Search sessions, trainers…').fill(course.name);
  await expect(page.getByRole('heading', { name: course.name })).toHaveCount(0);

  await page.getByRole('tab', { name: /Courses/ }).click();
  // An e-learning course is STARTED, not booked: the button enrols the
  // learner and opens the course (a session says "Book my place" instead).
  await expect(card.getByRole('button', { name: 'Enrol now' })).toHaveCount(0);
  await card.getByRole('button', { name: 'Start learning' }).click();
  await expect(page).toHaveURL(new RegExp(`/my-courses/${course.publicId}$`));
  await dbUntil('SELECT 1 FROM user_course_assignments WHERE user_id = $1 AND course_id = $2', [learner.id, course.id], (r) => r.length === 1);

  // L&D sees it: the course roster marks the learner Self-enrolled.
  const admin = await pageAs(browser, fx().A.admin);
  await admin.goto('/admin/courses');
  await admin.getByPlaceholder('Search title, category, tags…').fill(course.name);
  // The card's Enrolled figure is a button that opens the roster.
  await admin.getByTitle('View the 1 learner enrolled').click();
  const roster = admin.getByRole('dialog');
  await expect(roster.getByText(learner.name)).toBeVisible();
  await expect(roster.getByText('Self-enrolled', { exact: true })).toBeVisible();
});
