/**
 * Skills per person (2026-12-01): an admin sees each person's gained skills on
 * Manage Users (a Skills count column, and a Skills section in the person's
 * detail popup), and a manager sees their direct reports' skills in Team
 * Learning. The Individual report's skills table is covered by the API e2e
 * (server/test/competencies.e2e-spec.ts).
 */
import { test, expect, fx, db } from './support.mjs';
import { newLearner, pageAs } from './helpers-1.mjs';
import { as } from './helpers-2.mjs';

test('admin sees a person\'s skills on Manage Users; their manager sees them in Team Learning', async ({ browser }) => {
  const f = fx();
  const learner = await newLearner('A', 'Skl');
  await db('UPDATE users SET manager_id = $2 WHERE id = $1', [learner.id, f.A.manager.id]);
  // SETUP (not the subject): two gained skills, as course completion would write them.
  const skills = await db("SELECT id, name FROM skills WHERE is_active = 1 ORDER BY id LIMIT 2");
  for (const [i, s] of skills.entries()) {
    await db(
      `INSERT INTO user_skills (organization_id, user_id, skill_id, level, earned_at, last_reinforced_at)
       VALUES ($1, $2, $3, $4, now(), now())`,
      [f.A.id, learner.id, s.id, i === 0 ? 'advanced' : 'beginner'],
    );
  }

  // ── Admin: the count in the row, the skills in the popup ──
  const admin = await pageAs(browser, f.A.admin);
  await admin.goto('/admin/users');
  await admin.getByPlaceholder('Search by name or email…').fill(learner.email);
  const row = admin.locator('tr', { hasText: learner.email });
  await expect(row.getByTitle('2 skills held')).toBeVisible();
  await row.getByRole('button', { name: `View ${learner.name}` }).click();
  const popup = admin.getByRole('dialog');
  await expect(popup.getByRole('heading', { name: /Skills held/ })).toBeVisible();
  for (const s of skills) await expect(popup.getByText(s.name, { exact: true })).toBeVisible();
  await expect(popup.getByText('Advanced', { exact: true })).toBeVisible();

  // ── Manager: the same skills on their direct report, in Team Learning ──
  const manager = await as(browser, f.A.manager);
  await manager.goto('/team-learning');
  await expect(manager.getByRole('heading', { name: 'Skills across your team' })).toBeVisible();
  // The skills card lists one row per direct report (the progress table above uses <tr>).
  const member = manager.locator('li', { hasText: learner.name });
  for (const s of skills) await expect(member.getByText(s.name, { exact: false }).first()).toBeVisible();
});
