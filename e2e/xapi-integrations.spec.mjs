/**
 * xAPI receive (CONTEXT.md xAPI connection, Statement, External completion,
 * Unmatched statement): an admin creates a connection on Admin > Integrations
 * and sees its secret once; a statement posted to the LRS with that secret
 * shows under Received and reaches the learner under My Courses > External
 * completions (no Spectra certificate); a statement for an unknown email waits
 * under Unmatched until the admin matches it to a person.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { request as pwRequest } from '@playwright/test';

import { test, expect, fx, db } from './support.mjs';
import { newLearner, pageAs, uniq } from './helpers-1.mjs';
import { RUNTIME_DIR } from '../playwright.config.mjs';

const apiBase = () => `http://localhost:${JSON.parse(fs.readFileSync(path.join(RUNTIME_DIR, 'env.json'), 'utf8')).PORT}`;

async function send(clientId, secret, email, title) {
  const ctx = await pwRequest.newContext({ baseURL: apiBase() });
  const id = randomUUID();
  const r = await ctx.post('/api/xapi/statements', {
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString('base64')}`,
      'X-Experience-API-Version': '1.0.3',
    },
    data: {
      id,
      actor: { mbox: `mailto:${email}` },
      verb: { id: 'http://adlnet.gov/expapi/verbs/completed' },
      object: { id: `https://www.linkedin.com/learning/${id}`, definition: { name: { 'en-US': title } } },
      result: { completion: true, duration: 'PT2H', score: { scaled: 0.85 } },
    },
  });
  expect(r.status()).toBe(200);
  await ctx.dispose();
  return id;
}

test('admin connects LinkedIn Learning; a completion reaches the learner, an unknown email is matched by the admin', async ({ browser }) => {
  const A = fx().A;
  const learner = await newLearner('A', 'Xapi');
  const other = await newLearner('A', 'Xmatch');
  const name = uniq('LinkedIn Learning');

  // ── Admin creates the connection and sees the secret once ──
  const admin = await pageAs(browser, A.admin);
  await admin.goto('/admin/dashboard');
  await admin.getByRole('link', { name: 'Integrations' }).click();
  await expect(admin).toHaveURL(/\/admin\/integrations$/);
  await admin.getByRole('button', { name: 'New connection' }).click();
  const dlg = admin.getByRole('dialog');
  await dlg.getByLabel('Name').fill(name);
  await dlg.getByRole('button', { name: 'Create connection' }).click();
  await expect(dlg.getByText('Copy the secret now')).toBeVisible();
  const clientId = (await dlg.getByTestId('xapi-client-id').textContent()).trim();
  const secret = (await dlg.getByTestId('xapi-secret').textContent()).trim();
  await expect(dlg.getByTestId('xapi-endpoint')).toContainText('/api/xapi/');
  await dlg.getByRole('button', { name: 'Done' }).click();
  await expect(admin.getByTestId('xapi-connection-row').filter({ hasText: name })).toBeVisible();
  const [conn] = await db('SELECT secret_hash FROM xapi_connections WHERE organization_id = $1 AND name = $2', [A.id, name]);
  expect(conn.secret_hash).not.toContain(secret);

  // ── The provider sends two completions: a known learner, and an unknown email ──
  const title = uniq('Excel Essentials');
  const ghostTitle = uniq('Negotiation Basics');
  await send(clientId, secret, learner.email, title);
  const ghostId = await send(clientId, secret, `${uniq('ghost').replace(/\s/g, '')}@nowhere.test`, ghostTitle);

  // ── Received lists both; the admin opens one and sees the raw statement ──
  await admin.reload();
  await admin.getByRole('tab', { name: 'Received' }).click();
  const rcvRow = admin.getByRole('tabpanel', { name: /Received/ }).getByTestId('xapi-statement-row').filter({ hasText: title });
  await expect(rcvRow).toContainText('Matched');
  await rcvRow.getByRole('button', { name: 'View statement' }).click();
  await expect(admin.getByTestId('xapi-raw')).toContainText(title);
  await admin.keyboard.press('Escape');

  // ── Unmatched: the admin matches the unknown email to a person ──
  await admin.getByRole('tab', { name: /Unmatched/ }).click();
  const ghostRow = admin.getByRole('tabpanel', { name: /Unmatched/ }).getByTestId('xapi-statement-row').filter({ hasText: ghostTitle });
  await expect(ghostRow).toBeVisible();
  await ghostRow.getByRole('button', { name: 'Match' }).click();
  const match = admin.getByRole('dialog');
  await match.getByPlaceholder('Search people').fill(other.email);
  await match.getByRole('option', { name: new RegExp(other.firstName) }).click();
  await match.getByRole('button', { name: 'Match' }).click();
  await expect(match).toBeHidden();
  await expect(admin.getByRole('tabpanel', { name: /Unmatched/ }).getByTestId('xapi-statement-row').filter({ hasText: ghostTitle })).toHaveCount(0);
  const [matched] = await db('SELECT outcome, user_id FROM xapi_statements WHERE statement_id = $1', [ghostId]);
  expect(matched).toMatchObject({ outcome: 'matched', user_id: other.id });

  // ── The learner sees it under My Courses > External completions, not in the course list ──
  const me = await pageAs(browser, learner);
  await me.goto('/my-courses');
  await expect(me.getByRole('tabpanel', { name: /My courses/ }).getByText(title)).toHaveCount(0);
  await me.getByRole('tab', { name: /External completions/ }).click();
  const row = me.getByTestId('external-completion-row').filter({ hasText: title });
  await expect(row).toContainText(name);
  await expect(row).toContainText('No Spectra certificate');
  await expect(row).toContainText('85%');
  await expect(me.getByText(/does not issue a certificate/)).toBeVisible();
});
