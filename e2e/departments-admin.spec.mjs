/**
 * Departments as records with ids (CONTEXT.md §2 Department; 0079).
 *
 * 1. The platform admin opens a tenant's Edit dialog, renames a default
 *    department, removes one and adds one; the record keeps its id, the
 *    person in it shows the new name, the removed one is retired.
 * 2. Admin A adds a person from Manage Users choosing a department from the
 *    organisation's own list; the person is stored with its id.
 */
import { test, expect, fx, db } from './support.mjs';
import { api, choose, pageAs, uniq } from './helpers-1.mjs';

test('the platform renames, retires and adds a tenant department; people follow by id', async ({ browser }) => {
  const f = fx();
  const platform = await api(f.platform.admin);

  // SETUP (not the subject): a fresh tenant (with the default departments)
  // and one person in Sales.
  const slug = uniq('dep').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const name = `Deptco ${slug}`;
  await platform.post('/api/platform/organizations', {
    name, slug, seatLimit: 10,
    admin: { firstName: 'Dee', lastName: 'Owner', email: `owner@${slug}.e2e.test`, password: 'E2e-Passw0rd!' },
  });
  const [org] = await db('SELECT id FROM organizations WHERE slug = $1', [slug]);
  const [sales] = await db("SELECT id FROM organization_departments WHERE organization_id = $1 AND name = 'Sales'", [org.id]);
  const [person] = await db(
    `UPDATE users SET department = 'Sales', department_id = $2
      WHERE organization_id = $1 AND role = 'admin' RETURNING id`,
    [org.id, sales.id],
  );

  const sa = await pageAs(browser, f.platform.admin);
  await sa.goto('/platform/tenants');
  const card = sa.locator('div').filter({ hasText: name }).filter({ has: sa.getByRole('button', { name: 'Edit' }) }).last();
  await card.getByRole('button', { name: 'Edit' }).click();
  const dlg = sa.getByRole('dialog', { name });
  await expect(dlg.getByText('Departments', { exact: true })).toBeVisible();
  await expect(dlg.getByText('Technology', { exact: true })).toBeVisible();

  // Rename Sales.
  await dlg.getByRole('button', { name: 'Rename Sales' }).click();
  const rename = dlg.getByRole('textbox', { name: 'Rename Sales' });
  await rename.fill('Sales & Growth');
  await rename.press('Enter');
  // Remove Legal, add Analytics.
  await dlg.getByRole('button', { name: 'Remove Legal' }).click();
  await dlg.getByRole('textbox', { name: 'New department' }).fill('Analytics');
  await dlg.getByRole('button', { name: 'Add', exact: true }).first().click();
  await expect(dlg.getByText('Analytics', { exact: true })).toBeVisible();

  await dlg.getByRole('button', { name: /^Save/ }).click();
  await expect(dlg).toBeHidden();

  // Same record, new name; the person's name copy followed it.
  const [renamed] = await db('SELECT name, is_active FROM organization_departments WHERE id = $1', [sales.id]);
  expect(renamed).toEqual({ name: 'Sales & Growth', is_active: 1 });
  const [moved] = await db('SELECT department, department_id FROM users WHERE id = $1', [person.id]);
  expect(moved).toEqual({ department: 'Sales & Growth', department_id: sales.id });
  const [legal] = await db("SELECT is_active FROM organization_departments WHERE organization_id = $1 AND name = 'Legal'", [org.id]);
  expect(legal.is_active).toBe(0);
  const added = await db("SELECT 1 FROM organization_departments WHERE organization_id = $1 AND name = 'Analytics' AND is_active = 1", [org.id]);
  expect(added.length).toBe(1);
});

test('admin adds a person choosing a department from the organisation list; it is stored by id', async ({ browser }) => {
  const f = fx();
  // SETUP: a department of org A's own, so the choice is unambiguous.
  const dept = uniq('Dept');
  const [row] = await db(
    'INSERT INTO organization_departments (organization_id, name) VALUES ($1, $2) RETURNING id',
    [f.A.id, dept],
  );

  const page = await pageAs(browser, f.A.admin);
  await page.goto('/admin/users');
  await page.getByRole('button', { name: '+ Add User' }).click();
  const dialog = page.getByRole('dialog');
  const first = uniq('Dp').replace(/\s+/g, '');
  const email = `${first.toLowerCase()}@org-a-e2e.e2e.test`;
  await page.locator('#nu-first').fill(first);
  await page.locator('#nu-last').fill('Person');
  await page.locator('#nu-email').fill(email);
  await choose(page, page.locator('#nu-dept'), dept);
  await dialog.getByRole('button', { name: 'Add Learner' }).click();
  await expect(dialog).toBeHidden();

  await page.getByPlaceholder('Search by name or email…').fill(email);
  await expect(page.locator('tr', { hasText: email }).getByText(dept)).toBeVisible();
  const [u] = await db('SELECT department, department_id FROM users WHERE email = $1', [email]);
  expect(u).toEqual({ department: dept, department_id: row.id });
});
