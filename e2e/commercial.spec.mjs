/**
 * Edstellar services and referrals (CONTEXT.md §14 Commercial and platform):
 * admin A requests a service through its questionnaire, the platform answers
 * it and admin A reads the reply; admin A refers a company (the prospect is
 * emailed as a direct outbox row with no user), the platform marks it
 * converted and admin A sees the status and the reward tier.
 */
import { test, expect, fx, db, apiAs } from './support.mjs';
import { as, expectInBell, choose, uniq } from './helpers-2.mjs';

const TNA = 'Training Needs Analysis (TNA)';

test('a service request is filled in, answered by Edstellar, and the admin reads the reply', async ({ browser }) => {
  const f = fx();
  const admin = await as(browser, f.A.admin);

  // The admin opens the catalogue and requests TNA.
  await admin.goto('/admin/services');
  await expect(admin.getByRole('heading', { name: TNA, exact: true })).toBeVisible();
  const card = admin.locator('div')
    .filter({ has: admin.getByRole('heading', { name: TNA, exact: true }) })
    .filter({ has: admin.getByRole('button', { name: /^Request/ }) })
    .last();
  await card.getByRole('button', { name: /^Request/ }).click();

  const dlg = admin.getByRole('dialog');
  await expect(dlg.getByRole('heading', { name: `${TNA} Request` })).toBeVisible();
  await dlg.getByRole('button', { name: 'Identified performance gaps' }).click();
  await dlg.getByRole('button', { name: 'Team / department level' }).click();
  await choose(admin, dlg.getByRole('combobox').first(), '50–200');
  const situation = `Sales onboarding gaps ${uniq('S')}`;
  await dlg.locator('textarea').first().fill(situation);
  await dlg.getByRole('button', { name: 'Submit request' }).click();

  await expect(dlg.getByText('Request submitted')).toBeVisible();
  const refNo = (await dlg.locator('span.font-mono').first().innerText()).trim();
  const [row] = await db('SELECT id, status, answers, organization_id FROM service_requests WHERE ref_no = $1', [refNo]);
  expect(row).toMatchObject({ status: 'pending', organization_id: f.A.id });
  expect(row.answers).toMatchObject({
    trigger: ['Identified performance gaps'],
    scope: 'Team / department level',
    headcount: '50–200',
    context: situation,
  });
  await dlg.getByRole('button', { name: 'Done' }).click();
  await expect(dlg).toBeHidden();
  const mine = admin.getByRole('row').filter({ hasText: refNo });
  await expect(mine).toContainText(TNA);
  await expect(mine).toContainText('Pending');

  // Edstellar opens it from its queue, reads the answers and talks to the admin.
  const sa = await as(browser, f.platform.admin);
  await sa.getByRole('link', { name: 'Service Requests' }).click();
  await expect(sa).toHaveURL(/\/platform\/services$/);
  await sa.getByPlaceholder('Search ref, tenant, service, contact…').fill(refNo);
  const queued = sa.getByRole('row').filter({ hasText: refNo });
  await expect(queued).toContainText('Org A E2E');
  await expect(queued).toContainText('Pending');
  await queued.getByRole('button', { name: `Open ${refNo}` }).click();
  const panel = sa.getByRole('dialog');
  await expect(panel.getByText(TNA).first()).toBeVisible();
  await expect(panel.getByText('Identified performance gaps')).toBeVisible();
  await expect(panel.getByText(situation)).toBeVisible();
  await expect(panel.getByText('No messages yet. Write the first one below.')).toBeVisible();

  const hello = `Hello, who will join the call? ${uniq('M')}`;
  await panel.getByLabel('Reply').fill(hello);
  await panel.getByRole('button', { name: 'Send' }).click();
  const log = panel.getByRole('log', { name: 'Conversation' });
  await expect(log).toContainText(hello);

  await choose(sa, panel.getByRole('combobox', { name: 'Status' }), 'In discussion');
  const note = `Discovery call booked ${uniq('N')}`;
  await panel.getByLabel(/Note back to the tenant/).fill(note);
  await panel.getByRole('button', { name: 'Save update' }).click();
  await expect(log).toContainText(note);
  await expect(log).toContainText(/changed the status from Pending to In discussion/);
  // Both messages and the status line appear in the order they happened.
  const text = await log.innerText();
  expect(text.indexOf(hello)).toBeLessThan(text.indexOf(note));
  expect(text.indexOf(note)).toBeLessThan(text.indexOf('changed the status'));
  const stored = await db('SELECT kind, side, body FROM service_request_messages WHERE request_id = $1 ORDER BY created_at, id', [row.id]);
  expect(stored.map((m) => [m.kind, m.side])).toEqual([['message', 'edstellar'], ['message', 'edstellar'], ['status', 'edstellar']]);
  expect((await db('SELECT status FROM service_requests WHERE id = $1', [row.id]))[0].status).toBe('in_discussion');

  // The admin sees an unread badge on the row, opens the conversation, and the badge clears.
  await admin.reload();
  const answered = admin.getByRole('row').filter({ hasText: refNo });
  await expect(answered).toContainText('In discussion');
  await expect(answered).toContainText(/\d+ unread/);
  await expect(answered).not.toContainText(note); // the row no longer prints the note
  await answered.getByRole('button', { name: new RegExp(`Open.*${refNo}`) }).click();
  const thread = admin.getByRole('dialog');
  const adminLog = thread.getByRole('log', { name: 'Conversation' });
  await expect(adminLog).toContainText(hello);
  await expect(adminLog).toContainText(note);
  await expect.poll(async () => (await db('SELECT org_last_read_at FROM service_requests WHERE id = $1', [row.id]))[0].org_last_read_at).not.toBeNull();
  const mine2 = `Thanks, Priya and Sam will join. ${uniq('R')}`;
  await thread.getByLabel('Reply').fill(mine2);
  await thread.getByRole('button', { name: 'Send' }).click();
  await expect(adminLog).toContainText(mine2);
  await admin.keyboard.press('Escape');
  await expect(thread).toBeHidden();
  await expect(answered).not.toContainText(/\d+ unread/);

  // Edstellar's row shows the new reply, and opening it clears the badge.
  await sa.goto('/platform/services'); // no ?request= deep link, which would reopen the panel and cover the table
  await sa.getByPlaceholder('Search ref, tenant, service, contact…').fill(refNo);
  const again = sa.getByRole('row').filter({ hasText: refNo });
  await expect(again).toContainText('1 new');
  await again.getByRole('button', { name: `Open ${refNo}` }).click();
  const panel2 = sa.getByRole('dialog');
  await expect(panel2.getByRole('log', { name: 'Conversation' })).toContainText(mine2);
  await expect.poll(async () => (await db('SELECT edstellar_last_read_at FROM service_requests WHERE id = $1', [row.id]))[0].edstellar_last_read_at).not.toBeNull();

  // Edstellar completes it: the conversation closes.
  await choose(sa, panel2.getByRole('combobox', { name: 'Status' }), 'Completed');
  await panel2.getByRole('button', { name: 'Save update' }).click();
  await expect(panel2.getByText('This request is closed. Send a new request to continue.')).toBeVisible();
  await expect(panel2.getByLabel('Reply')).toHaveCount(0);

  await admin.reload();
  const done = admin.getByRole('row').filter({ hasText: refNo });
  await expect(done).toContainText('Completed');
  await done.getByRole('button', { name: new RegExp(`Open.*${refNo}`) }).click();
  const closed = admin.getByRole('dialog');
  await expect(closed.getByText('This request is closed. Send a new request to continue.')).toBeVisible();
  await expect(closed.getByLabel('Reply')).toHaveCount(0);
  await expect(closed.getByRole('log', { name: 'Conversation' })).toContainText(mine2);
  await admin.keyboard.press('Escape');
  await expectInBell(admin, `Edstellar wrote about ${refNo}`);
});

test('a course training request lists its courses and training details for Edstellar, and opens from a deep link', async ({ browser, request }) => {
  const f = fx();
  // Setup (not the subject): fixture courses in the web e2e database only.
  const names = ['E2E Course Alpha', 'E2E Course Beta'];
  for (const n of names) {
    await db("INSERT INTO edstellar_courses (name, category, description) VALUES ($1, 'E2E Leadership', 'Fake course for the journey.') ON CONFLICT DO NOTHING", [n]);
  }
  const ids = (await db('SELECT public_id FROM edstellar_courses WHERE name = ANY($1) ORDER BY name', [names])).map((r) => r.public_id);
  const month = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 2, 1)).toISOString().slice(0, 7);
  const adminApi = await apiAs(request, f.A.admin);
  const made = await adminApi.post('/api/admin/services/course-requests', {
    course_ids: ids, participants: 25, participant_level: 'manager', delivery_mode: 'onsite', city: 'Pune',
    preferred_start_month: month, duration: 'two_days', contact_name: 'Pat Planner', contact_phone: '+91 98765 43210', notes: 'Prefer mornings',
  });
  expect(made.status()).toBe(201);
  const req = (await made.json()).request;

  const sa = await as(browser, f.platform.admin);
  await sa.goto('/platform/services');
  await sa.getByPlaceholder('Search ref, tenant, service, contact…').fill(req.ref_no);
  const queued = sa.getByRole('row').filter({ hasText: req.ref_no });
  await expect(queued).toContainText('Course training');
  await expect(queued).toContainText('2 courses');
  // The kind filter keeps it under Course training and drops it under Service.
  const kind = sa.getByRole('combobox', { name: 'Filter by kind' });
  await kind.click();
  await sa.getByRole('option', { name: 'Service', exact: true }).click();
  await expect(queued).toHaveCount(0);
  await kind.click();
  await sa.getByRole('option', { name: 'Course training' }).click();
  await expect(queued).toHaveCount(1);
  await queued.getByRole('button', { name: `Open ${req.ref_no}` }).click();
  const panel = sa.getByRole('dialog');
  for (const n of names) await expect(panel.getByText(n)).toBeVisible();
  await expect(panel.getByText('Participants')).toBeVisible();
  await expect(panel.getByText('25', { exact: true })).toBeVisible();
  await expect(panel.getByText('On-site')).toBeVisible();
  await expect(panel.getByText('Pune')).toBeVisible();
  await expect(panel.getByText('Pat Planner')).toBeVisible();

  // The admin's history reads it as course training and a deep link opens the panel.
  const admin = await as(browser, f.A.admin);
  await admin.goto(`/admin/services?request=${req.id}`);
  const adminPanel = admin.getByRole('dialog');
  for (const n of names) await expect(adminPanel.getByText(n)).toBeVisible();
  await admin.keyboard.press('Escape');
  await expect(admin.getByRole('row').filter({ hasText: req.ref_no })).toContainText('Course training');
});

test('a referral emails the prospect, converts on the platform, and the admin sees the reward tier', async ({ browser, request }) => {
  const f = fx();
  // Setup (not the subject): make sure this conversion reaches a reward tier.
  const [{ n: convertedBefore }] = await db(
    "SELECT COUNT(*)::int AS n FROM referrals WHERE organization_id = $1 AND status = 'converted'", [f.A.id]);
  if (convertedBefore < 1) {
    const adminApi = await apiAs(request, f.A.admin);
    const seed = await adminApi.post('/api/admin/referrals', {
      company_name: `Seed Co ${uniq('R')}`, contact_name: 'Seed Contact', contact_email: `${uniq('seed')}@prospect.e2e.test`,
    });
    expect(seed.status()).toBe(201);
    const saApi = await apiAs(request, f.platform.admin);
    const conv = await saApi.patch(`/api/platform/referrals/${(await seed.json()).referral.id}`, { status: 'converted' });
    expect(conv.status()).toBe(200);
  }
  const [{ n: base }] = await db(
    "SELECT COUNT(*)::int AS n FROM referrals WHERE organization_id = $1 AND status = 'converted'", [f.A.id]);

  const admin = await as(browser, f.A.admin);
  await admin.goto('/admin/referrals');
  await admin.getByRole('button', { name: 'Refer a company' }).click();
  const dlg = admin.getByRole('dialog', { name: 'Refer a company' });
  const company = `Globex ${uniq('C')}`;
  const email = `${uniq('pat').toLowerCase()}@prospect.e2e.test`;
  await expect(dlg.getByRole('button', { name: 'Send referral' })).toBeDisabled();
  await dlg.getByPlaceholder('Acme Corporation').fill(company);
  await dlg.getByPlaceholder('Jordan Lee').fill('Pat Prospect');
  await dlg.getByPlaceholder('jordan@acme.com').fill(email);
  await dlg.getByPlaceholder('e.g. 50-100').fill('200-500');
  await dlg.getByRole('button', { name: 'Send referral' }).click();
  await expect(dlg).toBeHidden();

  const card = admin.locator('div').filter({ hasText: company }).filter({ hasText: /REF-\d{4}-\d{4}/ }).last();
  await expect(card).toContainText('Invited');
  await expect(card).toContainText(`Pat Prospect · ${email}`);
  const [ref] = await db('SELECT id, ref_no, status, referred_by FROM referrals WHERE contact_email = $1', [email]);
  expect(ref).toMatchObject({ status: 'invited', referred_by: f.A.admin.id });
  await expect(card).toContainText(ref.ref_no);

  // The prospect invitation is queued to an address with no user behind it.
  await expect.poll(async () => (await db(
    "SELECT user_id, type, organization_id FROM email_outbox WHERE to_email = $1", [email]))[0] ?? null,
  ).toEqual({ user_id: null, type: 'referral_invite', organization_id: f.A.id });

  // Edstellar marks it converted.
  const sa = await as(browser, f.platform.admin);
  await sa.getByRole('link', { name: 'Referrals' }).click();
  await expect(sa).toHaveURL(/\/platform\/referrals$/);
  await sa.getByPlaceholder('Search ref, tenant, company, contact…').fill(company);
  const queued = sa.getByRole('row').filter({ hasText: company });
  await expect(queued).toContainText('Org A E2E');
  await expect(queued).toContainText('Invited');
  await queued.getByRole('button', { name: 'Open' }).click();
  const reply = sa.getByRole('dialog');
  await expect(reply.getByRole('heading', { name: company })).toBeVisible();
  await expect(reply.getByText('200-500')).toBeVisible();
  await choose(sa, reply.getByRole('combobox').first(), 'Converted');
  await expect(reply.getByText('Marking converted rewards the referrer')).toBeVisible();
  const note = `Signed a 12 month deal ${uniq('N')}`;
  await reply.getByPlaceholder(/Intro call booked/).fill(note);
  await reply.getByRole('button', { name: 'Save response' }).click();
  await expect(reply).toBeHidden();
  await expect(queued).toContainText('Converted');
  const [done] = await db('SELECT status, platform_note, converted_at FROM referrals WHERE id = $1', [ref.id]);
  expect(done).toMatchObject({ status: 'converted', platform_note: note });
  expect(done.converted_at).toBeTruthy();

  // The admin sees the status, the note, and the tier they reached.
  const converted = base + 1;
  const pct = converted >= 3 ? 25 : 15;
  await admin.reload();
  const row = admin.locator('div').filter({ hasText: company }).filter({ hasText: /REF-\d{4}-\d{4}/ }).last();
  await expect(row).toContainText('Converted');
  await expect(row).toContainText('Now a Spectra customer');
  await expect(row).toContainText(note);
  await expect(admin.getByText(`You have unlocked ${pct}% off`)).toBeVisible();
  await expect(admin.getByText(converted >= 3
    ? `${converted} referrals converted. You are at the top tier.`
    : `${converted} converted so far. 1 more to reach 25% off.`)).toBeVisible();
  await expectInBell(admin, `${company} is now a Spectra customer`);
});
