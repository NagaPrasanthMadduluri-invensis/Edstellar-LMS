/**
 * Leaderboard privacy on the admin board (CONTEXT.md §8 Leaderboard privacy):
 * a learner who opts out is not ranked, and the admin's board says how many
 * learners chose not to appear; the department filter narrows the ranking.
 */
import { test, expect, fx, db } from './support.mjs';
import { api, pageAs } from './helpers-1.mjs';
import { expectInBell } from './helpers-2.mjs';
import { learnerIn, tag } from './helpers-3.mjs';

test('an opted-out learner is counted, not ranked, on the admin Leaderboard', async ({ browser }) => {
  const A = fx().A;
  const dept = `Board ${tag()}`;
  const shown = await learnerIn('A', dept, 'Ls');
  const hidden = await learnerIn('A', dept, 'Lh');

  // SETUP (not the subject): the learner opts out from their own profile.
  const me = await api(hidden);
  await me.patch('/api/auth/profile', { leaderboard_hidden: true });
  await me.ctx.dispose();
  const [{ n }] = await db(
    "SELECT count(*)::int AS n FROM users WHERE organization_id = $1 AND role = 'learner' AND is_active = 1 AND leaderboard_hidden = 1",
    [A.id],
  );
  expect(n).toBeGreaterThan(0);

  const admin = await pageAs(browser, A.admin);
  await admin.goto('/admin/dashboard');
  await admin.getByRole('link', { name: 'Recognition' }).hover();
  await admin.getByRole('link', { name: 'Leaderboard', exact: true }).click();
  await admin.mouse.move(900, 600);
  await expect(admin).toHaveURL(/\/admin\/leaderboard$/);

  const notice = n === 1
    ? '1 learner has chosen not to appear on leaderboards'
    : `${n} learners have chosen not to appear on leaderboards`;
  await expect(admin.getByText(notice)).toBeVisible();
  await expect(admin.getByText(shown.name).first()).toBeVisible();
  await expect(admin.getByText(hidden.name)).toHaveCount(0);

  // Narrow to the new department: only the visible learner is ranked.
  await admin.getByRole('combobox').filter({ hasText: 'All Departments' }).click();
  await admin.getByRole('option', { name: dept }).click();
  await expect(admin.getByText('1 learner ranked')).toBeVisible();
  await expect(admin.getByText(shown.name).first()).toBeVisible();
  await expect(admin.getByText(hidden.name)).toHaveCount(0);
});

/**
 * Scoring Rules (0095): the admin edits what activities earn, switches a rule
 * off, locks and unlocks the rules, adjusts a learner by hand and undoes it,
 * and finally pauses points. The learner sees every change on their own pages.
 */
test('admin edits scoring rules and adjusts points, and the learner sees each change', async ({ browser }) => {
  const A = fx().A;
  const dept = `Score ${tag()}`;
  const learner = await learnerIn('A', dept, 'Sc');
  const reason = `Great workshop ${tag()}`;

  const admin = await pageAs(browser, A.admin);
  const me = await pageAs(browser, learner);
  const learnerRules = async () => {
    await me.goto('/leaderboard');
    await me.getByRole('button', { name: 'How points work' }).click();
  };
  const saveRules = async (button = 'Save') => {
    await admin.getByRole('button', { name: button, exact: true }).click();
    await admin.getByRole('button', { name: 'Confirm', exact: true }).click();
  };

  try {
    // 1. Set Course completed to 120 and save.
    await admin.goto('/admin/leaderboard');
    // Keyboard: ArrowRight on the Rankings tab selects Scoring rules.
    const rankingsTab = admin.getByRole('tab', { name: 'Rankings' });
    await rankingsTab.focus();
    await admin.keyboard.press('ArrowRight');
    await expect(admin.getByRole('tab', { name: 'Scoring rules' })).toHaveAttribute('aria-selected', 'true');
    await expect(rankingsTab).toHaveAttribute('aria-selected', 'false');
    const courseInput = admin.getByLabel('Points for Course completed');
    await expect(courseInput).toBeVisible();
    await courseInput.fill('120');
    await saveRules();
    await expect(admin.getByText('Scoring rules saved')).toBeVisible();
    const [{ n }] = await db(
      "SELECT count(*)::int AS n FROM scoring_rule_sets WHERE organization_id = $1 AND rule_values->>'course_completed' = '120'",
      [A.id],
    );
    expect(n).toBe(1);

    // 2. The learner's How points work shows 120.
    await learnerRules();
    const course = me.getByRole('row', { name: /^Course completed/ });
    await expect(course).toContainText('120');
    await expect(me.getByText('finalised by your L&D administrator')).toHaveCount(0);

    // 3. Switch Finished early off: gone for the learner, still listed as Off for the admin.
    await admin.getByRole('switch', { name: 'Finished early enabled' }).click();
    await saveRules();
    await expect(admin.getByText('Scoring rules saved')).toBeVisible();
    await expect(admin.getByRole('row', { name: /^Finished early/ }).getByText('Off', { exact: true })).toBeVisible();
    await learnerRules();
    await expect(me.getByRole('row', { name: /^Course completed/ })).toBeVisible();
    await expect(me.getByRole('row', { name: /^Finished early/ })).toHaveCount(0);

    // 4. Save and lock: inputs are disabled, the learner sees the finalised note.
    await saveRules('Save and lock');
    await expect(admin.getByText('Scoring rules are locked')).toBeVisible();
    await expect(courseInput).toBeDisabled();
    await expect(admin.getByRole('button', { name: 'Unlock to edit' })).toBeVisible();
    await learnerRules();
    await expect(me.getByText('finalised by your L&D administrator')).toBeVisible();

    // 5. Unlock.
    await admin.getByRole('button', { name: 'Unlock to edit' }).click();
    await admin.getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect(courseInput).toBeEnabled();
    await expect(admin.getByText('Scoring rules are locked')).toHaveCount(0);

    // 6. Adjust points: +50 with a reason; the learner sees it in history and in the bell.
    await admin.getByRole('tab', { name: 'Rankings' }).click();
    await admin.getByRole('combobox').filter({ hasText: 'All Departments' }).click();
    await admin.getByRole('option', { name: dept }).click();
    await admin.getByRole('button', { name: `Adjust points for ${learner.name}` }).click();
    const dlg = admin.getByRole('dialog');
    await dlg.getByLabel('Points to add or remove').fill('50');
    await dlg.getByLabel('Reason').fill(reason);
    await dlg.getByRole('button', { name: 'Save adjustment' }).click();
    await expect(dlg).toBeHidden();
    await expect(admin.getByText('Recent adjustments')).toBeVisible();
    await expect(admin.getByText(reason)).toBeVisible();

    await me.goto('/achievements');
    await expect(me.getByText(`Awarded by L&D: ${reason}`)).toBeVisible();
    await expectInBell(me, `You were awarded 50 points: ${reason}`);

    // 7. Undo in the panel: the learner's total returns to 0.
    await admin.getByRole('button', { name: 'Undo this adjustment' }).first().click();
    await admin.getByRole('button', { name: 'Undo adjustment', exact: true }).click();
    await expect(admin.getByRole('status').filter({ hasText: 'Adjustment undone' })).toBeVisible();
    await expect(admin.getByText('Undone', { exact: true })).toBeVisible();
    const [{ total }] = await db('SELECT COALESCE(SUM(delta), 0)::int AS total FROM point_adjustments WHERE user_id = $1', [learner.id]);
    expect(total).toBe(0);

    // 8. Gamification off: the learner's board says points are paused.
    await admin.getByRole('tab', { name: 'Scoring rules' }).click();
    await admin.getByRole('switch', { name: 'Points and recognition' }).click();
    await saveRules();
    await expect(admin.getByText('Scoring rules saved')).toBeVisible();
    await me.goto('/leaderboard');
    await expect(me.getByText('Points are currently paused').first()).toBeVisible();
  } finally {
    // Leave org A on the defaults for every other journey.
    const a = await api(A.admin);
    await a.post('/api/admin/scoring/unlock').catch(() => undefined);
    await a.post('/api/admin/scoring/reset');
  }
});

/** The tab row sits above the filter row: the underline never runs through the department filter. */
test('the Leaderboard tab row does not overlap the filter row', async ({ browser }) => {
  const admin = await pageAs(browser, fx().A.admin);
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await admin.setViewportSize({ width, height });
    await admin.goto('/admin/leaderboard');
    const tabs = await admin.getByRole('tablist').boundingBox();
    const filter = await admin.getByRole('combobox').filter({ hasText: 'All Departments' }).boundingBox();
    expect(filter.y).toBeGreaterThanOrEqual(tabs.y + tabs.height);
    await admin.screenshot({ path: `../.claude/runs/2026-12-07-leaderboard-tabs-overlap/ui/rankings-${width}.png` });
  }
});
