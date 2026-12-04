/**
 * The design-preview pages (Gloss learner Home /test, /testcourses, admin
 * /admintest, and the /onboarding mockup with its four steps). Each signs in
 * as the role its layout allows and renders a real heading, not just a 200.
 */
import { test, expect, signIn, fx } from './support.mjs';

const learnerPages = ['/test', '/testcourses'];
const adminPages = ['/admintest', '/onboarding', '/onboarding/add-learners', '/onboarding/preview-course', '/onboarding/review-assign', '/onboarding/track-completion'];

test('learner previews render a heading', async ({ page }) => {
  await signIn(page, fx().A.learner);
  for (const url of learnerPages) {
    await page.goto(url);
    await expect(page).toHaveURL(new RegExp(`${url}$`));
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 30_000 });
  }
});

test('admin previews render a heading', async ({ page }) => {
  await signIn(page, fx().B.admin);
  for (const url of adminPages) {
    await page.goto(url);
    await expect(page).toHaveURL(new RegExp(`${url}$`));
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 30_000 });
  }
});
