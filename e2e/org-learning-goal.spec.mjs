/**
 * The organisation's learning-hours goal for the year (0099).
 *
 * An admin sets it in Organization settings; the field refuses a value the API
 * would refuse; every learner then sees one twelfth of it as their monthly
 * goal, with a line naming where that number comes from.
 */
import { test, expect, db, fx } from './support.mjs';
import { newLearner, pageAs } from './helpers-1.mjs';

test('Admin sets the yearly learning-hours goal; the learner sees it as a monthly goal', async ({ browser }) => {
  const A = fx().A;
  const year = new Date().getFullYear();
  const learner = await newLearner('A', 'Goal');

  try {
    // ── Admin: Organization settings ──
    const admin = await pageAs(browser, A.admin);
    await admin.goto('/admin/dashboard');
    await admin.getByRole('button', { name: new RegExp(`^${A.admin.firstName}`) }).first().click();
    await admin.getByRole('menuitem', { name: 'Organization settings' }).click();
    const dlg = admin.getByRole('dialog');
    await expect(dlg.getByTestId('org-yearly-goal')).toContainText(`Learning hours goal for ${year}`);
    await expect(dlg.getByTestId('org-yearly-goal')).toContainText('120 h');

    await dlg.getByRole('button', { name: 'Edit details' }).click();
    const field = dlg.getByLabel(`Learning hours goal of the organisation for ${year}`);
    await field.fill('0');
    await expect(dlg.getByText('Enter whole hours from 1 to 2000.')).toBeVisible();
    await expect(dlg.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await field.fill('240');
    await expect(dlg.getByText('Learners see 20 hours a month as their goal.')).toBeVisible();
    await dlg.getByRole('button', { name: 'Save changes' }).click();
    await expect.poll(async () => (await db('SELECT yearly_hours_goal FROM organizations WHERE id = $1', [A.id]))[0].yearly_hours_goal).toBe(240);
    await expect(dlg.getByTestId('org-yearly-goal')).toContainText('240 h');
    await admin.context().close();

    // ── Learner: Home, My progress and Learning hours read it ──
    const page = await pageAs(browser, learner);
    const line = `Your organisation's goal for ${year}: 240 h a year, 20 h a month.`;
    await page.goto('/dashboard');
    await expect(page.getByTestId('org-goal-note')).toHaveText(line);
    await expect(page.getByText('of 20h goal')).toBeVisible();
    await page.goto('/progress');
    await expect(page.getByTestId('org-goal-note')).toHaveText(line);
    await page.goto('/learning-hours');
    await expect(page.getByTestId('org-goal-note')).toHaveText(line);
    await page.context().close();
  } finally {
    await db('UPDATE organizations SET yearly_hours_goal = NULL WHERE id = $1', [A.id]);
  }
});
