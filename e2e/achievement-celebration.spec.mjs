/**
 * The achievement celebration on Learner Home (CONTEXT.md "Achievement
 * celebration", owner request 2026-12-03): an achievement flies to the
 * Achievements strip and leaves it gold for the day, plays once ever (never
 * on a refresh), several play one after another, an assignment is never
 * celebrated, and reduced motion gets the gold without the flight.
 */
import { test, expect, fx, db, signIn, apiAs } from './support.mjs';
import { newLearner } from './helpers-1.mjs';

/** Sign-in lands on Home; navigating again would reload mid-celebration. */
async function home(page) {
  if (!new URL(page.url()).pathname.startsWith('/dashboard')) await page.goto('/dashboard');
}

async function achievement(learner, type, title, minutesAgo = 0) {
  const [row] = await db(
    `INSERT INTO notifications (organization_id, user_id, type, title, body, link, actor_name, created_at)
     VALUES ($1, $2, $3, $4, 'From the journey', '/achievements', 'Edstellar', now() - ($5 || ' minutes')::interval) RETURNING id`,
    [fx().A.id, learner.id, type, title, minutesAgo],
  );
  return row.id;
}

test('an achievement celebrates once, flies to Achievements and leaves it gold for the day', async ({ browser }) => {
  const learner = await newLearner('A', 'Cel');
  const id = await achievement(learner, 'badge_earned', 'Badge earned: Fast Starter');
  const page = await (await browser.newContext()).newPage();
  await signIn(page, learner);
  await home(page);

  const card = page.getByTestId('achievement-celebration');
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card).toContainText('Achievement unlocked');
  await expect(card).toContainText('Badge earned: Fast Starter');
  const strip = page.locator('[data-achievements]');
  // A badge lands on the Badges box, and only that box turns gold.
  const badges = page.locator('[data-achievement-tile="badges"]');
  await expect(badges).toHaveAttribute('data-gold', 'on', { timeout: 8_000 });
  await expect(page.locator('[data-achievement-tile="certs"]')).not.toHaveAttribute('data-gold', 'on');
  await expect(card).toHaveCount(0, { timeout: 8_000 });
  // Recorded on the server before it played.
  const [n] = await db('SELECT celebrated_at FROM notifications WHERE id = $1', [id]);
  expect(n.celebrated_at).not.toBeNull();
  // View all still goes where it did.
  await expect(strip.getByRole('link', { name: /view all/i })).toHaveAttribute('href', '/achievements');
  // No static strip sits above Do now: a new badge is a popup, never inline text.
  await expect(page.getByText(/you earned the .* badge/i)).toHaveCount(0);

  // A refresh never replays it, and the gold stays for the rest of the day.
  await page.reload();
  await expect(page.locator('[data-achievement-tile="badges"]')).toHaveAttribute('data-gold', 'on', { timeout: 15_000 });
  await page.waitForTimeout(2500);
  await expect(page.getByTestId('achievement-celebration')).toHaveCount(0);
});

test('several play one after another, each to its own box, the fourth onwards folded into one; an assignment is not celebrated', async ({ browser }) => {
  test.setTimeout(90_000);
  const learner = await newLearner('A', 'Cel');
  await achievement(learner, 'course_assigned', 'New course assigned: Not a celebration', 6);
  await achievement(learner, 'course_completed', 'Course completed: First', 5);
  await achievement(learner, 'skill_gained', 'Skill gained: SQL', 4);
  await achievement(learner, 'points_milestone', '100 points reached', 3);
  await achievement(learner, 'streak_milestone', '3-day learning streak', 2);
  await achievement(learner, 'certificate_issued', 'Certificate issued', 1);
  const page = await (await browser.newContext()).newPage();
  await signIn(page, learner);
  await home(page);

  const card = page.getByTestId('achievement-celebration');
  const seen = [];
  for (const title of ['Course completed: First', 'Skill gained: SQL', '100 points reached', '+2 more achievements']) {
    await expect(card).toContainText(title, { timeout: 15_000 });
    seen.push(title);
    // Never two at once.
    await expect(card).toHaveCount(1);
  }
  expect(seen).toHaveLength(4);
  // Each landed on its own box: points (completion, milestone), skills, and
  // the folded streak and certificate light theirs together.
  for (const tile of ['points', 'skills', 'streak', 'certs']) {
    await expect(page.locator(`[data-achievement-tile="${tile}"]`)).toHaveAttribute('data-gold', 'on', { timeout: 8_000 });
  }
  await expect(page.locator('[data-achievement-tile="badges"]')).not.toHaveAttribute('data-gold', 'on');
  const rows = await db(
    "SELECT type, celebrated_at IS NOT NULL AS done FROM notifications WHERE user_id = $1 ORDER BY id", [learner.id]);
  expect(rows.find((r) => r.type === 'course_assigned').done).toBe(false);
  const celebrated = ['course_completed', 'skill_gained', 'points_milestone', 'streak_milestone', 'certificate_issued'];
  expect(rows.filter((r) => celebrated.includes(r.type)).map((r) => r.done)).toEqual([true, true, true, true, true]);
});

test('with reduced motion the strip turns gold without the flight', async ({ browser }) => {
  const learner = await newLearner('A', 'Cel');
  await achievement(learner, 'leaderboard_best', 'You reached the top 10');
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await signIn(page, learner);
  await home(page);
  await expect(page.getByTestId('achievement-celebration')).toContainText('You reached the top 10', { timeout: 15_000 });
  await expect(page.locator('[data-achievement-tile="rank"]')).toHaveAttribute('data-gold', 'on', { timeout: 5_000 });
  await expect(page.locator('canvas[aria-hidden]').first()).toBeAttached();
});

test('a freshly earned badge is a popup only: Home has no "You earned the badge" strip above Do now', async ({ browser, request }) => {
  const learner = await newLearner('A', 'Cel');
  await db(
    `INSERT INTO user_badges (organization_id, user_id, badge_key, earned_at) VALUES ($1, $2, 'first_steps', now())`,
    [fx().A.id, learner.id],
  );
  // Precondition: the API still reports a recent badge, so the old strip would have rendered.
  const api = await apiAs(request, learner);
  const res = await api.get('/api/learner/dashboard');
  expect(res.ok()).toBe(true);
  const body = await res.json();
  expect((body.data ?? body).latest_badge).toMatchObject({ label: 'First Steps' });

  const page = await (await browser.newContext()).newPage();
  await signIn(page, learner);
  await home(page);
  await expect(page.locator('#home-do-now')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/you earned the .* badge/i)).toHaveCount(0);
  await expect(page.getByText('First Steps')).toHaveCount(0);
});
