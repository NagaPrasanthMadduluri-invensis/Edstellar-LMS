/**
 * LinkedIn for certificates (2026-12-02; CONTEXT.md §8 Certificate):
 *  - an Admin sets the organisation's LinkedIn Company Page ID in Organization
 *    settings (digits only, refused otherwise);
 *  - a learner with a certificate sees "Add to LinkedIn" and "Share on
 *    LinkedIn", plain links whose parameters name their organisation by that ID
 *    and point at the public verify page;
 *  - the public verify page carries the credential in its og:title, so a
 *    LinkedIn post previews it;
 *  - the external certification form offers LinkedIn Learning as a preset.
 */
import { test, expect, db, fx } from './support.mjs';
import { dbUntil, newLearner, pageAs, setupCourse } from './helpers-1.mjs';
import { completeCourse } from './helpers-3.mjs';

test('Admin sets the LinkedIn page ID; the learner gets Add to LinkedIn and Share links; verify has og:title', async ({ browser }) => {
  const A = fx().A;
  const learner = await newLearner('A', 'Lin');
  const course = await setupCourse('A', { assignTo: [learner.id] });
  await completeCourse(learner, course);
  const [cert] = await dbUntil(
    'SELECT certificate_code FROM certificates WHERE user_id = $1 AND course_id = $2',
    [learner.id, course.id], (r) => r.length === 1, 'certificate issued',
  );

  try {
    // ── Admin: Organization settings ──
    const admin = await pageAs(browser, A.admin);
    await admin.goto('/admin/dashboard');
    await admin.getByRole('button', { name: new RegExp(`^${A.admin.firstName}`) }).first().click();
    await admin.getByRole('menuitem', { name: 'Organization settings' }).click();
    const dlg = admin.getByRole('dialog');
    await dlg.getByRole('button', { name: 'Edit details' }).click();
    const field = dlg.getByLabel('LinkedIn Company Page ID');
    await field.fill('lumen works');
    await expect(dlg.getByText('Use the page\'s number only, digits with no spaces.')).toBeVisible();
    await expect(dlg.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await field.fill('7654321');
    await dlg.getByRole('button', { name: 'Save changes' }).click();
    await expect.poll(async () => (await db('SELECT linkedin_page_id FROM organizations WHERE id = $1', [A.id]))[0].linkedin_page_id).toBe('7654321');
    await admin.context().close();

    // ── Learner: the two LinkedIn links ──
    const page = await pageAs(browser, learner);
    await page.goto('/certifications');
    // The LinkedIn links live inside the certificate's Share menu.
    await page.getByTestId('certificate-share').first().click();
    const add = page.getByTestId('add-to-linkedin').first();
    await expect(add).toBeVisible();
    await expect(add).toHaveAttribute('target', '_blank');
    const href = new URL(await add.getAttribute('href'));
    expect(href.origin + href.pathname).toBe('https://www.linkedin.com/profile/add');
    expect(href.searchParams.get('startTask')).toBe('CERTIFICATION_NAME');
    expect(href.searchParams.get('name')).toBe(course.name);
    expect(href.searchParams.get('organizationId')).toBe('7654321');
    expect(href.searchParams.get('certId')).toBe(cert.certificate_code);
    expect(href.searchParams.get('certUrl')).toMatch(new RegExp(`/verify/${cert.certificate_code}$`));
    const share = page.getByTestId('share-on-linkedin').first();
    expect(await share.getAttribute('href')).toMatch(/^https:\/\/www\.linkedin\.com\/sharing\/share-offsite\/\?url=/);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('add-to-linkedin').first()).toBeHidden();

    // ── The external certification form offers LinkedIn Learning ──
    await page.getByRole('button', { name: /Add external certification/ }).click();
    const ext = page.getByRole('dialog');
    await ext.getByRole('radio', { name: 'LinkedIn Learning' }).click();
    await expect(ext.getByPlaceholder('e.g. AXELOS')).toHaveValue('LinkedIn Learning');
    await expect(ext.getByText(/open Me, then Learning history/)).toBeVisible();
    await ext.getByRole('radio', { name: 'Another provider' }).click();
    await expect(ext.getByPlaceholder('e.g. AXELOS')).toHaveValue('');
    await page.context().close();

    // ── Public verify page: the credential is in the preview tags ──
    const anon = await browser.newContext();
    const pub = await anon.newPage();
    await pub.goto(`/verify/${cert.certificate_code}`);
    await expect(pub.locator('meta[property="og:title"]')).toHaveAttribute('content', new RegExp(course.name));
    await anon.close();
  } finally {
    await db('UPDATE organizations SET linkedin_page_id = NULL WHERE id = $1', [A.id]);
  }
});
