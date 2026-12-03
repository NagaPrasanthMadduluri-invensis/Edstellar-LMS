/**
 * xAPI packages beside SCORM (CONTEXT.md xAPI package): a Tin Can package in a
 * course lesson launches in the Spectra player with its launch parameters
 * (endpoint, per-launch auth, actor, registration). When the content reports
 * "passed" to the LRS with that credential, the lesson completes exactly as a
 * SCORM package's would, and the player shows the course-completed footer.
 *
 * Environment limit: the e2e stack has no R2, so a package cannot be uploaded
 * or its files served (see admin-scorm.spec.mjs). The package row is written as
 * an upload would leave it, and the test plays the content's part: it reads the
 * launch parameters the player received and posts the statement the content
 * would have posted.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { request as pwRequest } from '@playwright/test';

import { test, expect, fx, db } from './support.mjs';
import { api, dbUntil, newLearner, pageAs, setupCourse, uniq } from './helpers-1.mjs';
import { RUNTIME_DIR } from '../playwright.config.mjs';

const apiBase = () => `http://localhost:${JSON.parse(fs.readFileSync(path.join(RUNTIME_DIR, 'env.json'), 'utf8')).PORT}`;

test('a learner launches a Tin Can package; the content reports passed and the lesson completes like SCORM', async ({ browser }) => {
  const A = fx().A;
  const learner = await newLearner('A', 'Tincan');

  // A Tin Can package, as an upload would leave it, inside a course lesson.
  const [pkg] = await db(
    `INSERT INTO scorm_packages (title, version, entry_point, package_dir, organization_id, created_by, standard, activity_id, claimed_at)
     VALUES ($1, '2004', 'index.html', $2, $3, $4, 'tincan', $5, now()) RETURNING id, public_id`,
    [uniq('Tin Can module'), randomUUID(), A.id, A.admin.id, `https://example.com/course/${randomUUID()}`],
  );
  const course = await setupCourse('A', { assignTo: [learner.id] });
  await db("UPDATE lessons SET content_type = 'scorm', content_url = NULL, scorm_package_id = $1 WHERE id = $2", [pkg.id, course.lessonIds[0]]);
  await (await api(A.admin)).post(`/api/admin/scorm/${pkg.id}/assign`, { user_ids: [learner.id] });

  // ── The learner opens the player: it launches the package against the LRS ──
  const page = await pageAs(browser, learner);
  const launched = page.waitForResponse((r) => r.url().includes('/api/learner/xapi/launch/') && r.status() === 200);
  await page.goto(`/scorm-player/${pkg.public_id}`);
  const launch = (await (await launched).json()).launch;
  // The standard badge is for admins (preview only, learner audit LP6); a
  // learner just sees their course. Wait for the player frame instead.
  await expect(page.locator('iframe')).toBeVisible();
  await expect(page.getByText('xAPI (Tin Can)')).toHaveCount(0);
  const frameSrc = await page.locator('iframe').getAttribute('src');
  expect(frameSrc).toContain(`/scorm/`);
  expect(frameSrc).toContain('endpoint=');
  const q = new URLSearchParams(launch.url.split('?')[1]);
  expect(JSON.parse(q.get('actor')).mbox).toBe(`mailto:${learner.email}`);
  expect(q.get('endpoint')).toMatch(/\/api\/xapi\/$/);

  // ── The content's part: report "passed" with the launch credential ──
  const ctx = await pwRequest.newContext({ baseURL: apiBase() });
  const r = await ctx.post('/api/xapi/statements', {
    headers: { Authorization: q.get('auth'), 'X-Experience-API-Version': '1.0.3' },
    data: {
      actor: JSON.parse(q.get('actor')),
      verb: { id: 'http://adlnet.gov/expapi/verbs/passed' },
      object: { id: q.get('activity_id') },
      result: { success: true, completion: true, score: { scaled: 0.9 }, duration: 'PT15M' },
      context: { registration: q.get('registration') },
    },
  });
  expect(r.status()).toBe(200);
  await ctx.dispose();

  // The lesson completes exactly as a SCORM commit completes it.
  await dbUntil('SELECT 1 FROM user_lesson_completions WHERE user_id = $1 AND lesson_id = $2', [learner.id, course.lessonIds[0]], (rows) => rows.length === 1, 'lesson completed');
  // The player reads tracking back and shows the completion footer.
  await expect(page.getByText('Course completed')).toBeVisible({ timeout: 20_000 });

  // The admin's library shows the standard.
  const admin = await pageAs(browser, A.admin);
  await admin.goto('/admin/scorm');
  await expect(admin.getByText('xAPI (Tin Can)').first()).toBeVisible();

  // The course editor's Lessons tab labels the lesson as an xAPI package, and Add lesson
  // offers "xAPI package" with its own hint (it stores as a package lesson, like SCORM).
  await admin.goto(`/admin/courses/${course.publicId}`);
  await admin.getByRole('button', { name: 'Lessons', exact: true }).click();
  await expect(admin.getByText(/xAPI package/).first()).toBeVisible({ timeout: 20_000 });
  await admin.getByRole('button', { name: 'Add lesson' }).first().click();
  const dialog = admin.getByRole('dialog');
  await dialog.getByRole('combobox').filter({ hasText: 'Video' }).click();
  await admin.getByRole('option', { name: 'xAPI package' }).click();
  await expect(dialog.getByText('Tin Can (tincan.xml) or cmi5 (cmi5.xml), as a .zip').first()).toBeVisible();
});
