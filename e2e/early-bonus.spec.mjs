/**
 * The "finished early" bonus says when it runs out (audit CD12, CONTEXT.md
 * §8 Course reward): the My Courses card and the course page's points panel
 * both name its last day and the days left, while it can still be won.
 */
import { test, expect } from './support.mjs';
import { newLearner, pageAs, setupCourse, uniq } from './helpers-1.mjs';

test('the early bonus names its last day and the days left on the card and the course page', async ({ browser }) => {
  const learner = await newLearner('A', 'Early');
  const course = await setupCourse('A', { name: uniq('Early course'), lessons: 2, assignTo: [learner.id] });

  const page = await pageAs(browser, learner);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/my-courses');
  await expect(page.getByText(new RegExp(`\\+\\d+ if finished by \\d{1,2} \\w+ \\d{4} \\(\\d+ days left\\)`)).first()).toBeVisible();

  await page.goto(`/my-courses/${course.publicId}`);
  const panel = page.locator('section[aria-labelledby="course-points"]');
  await expect(panel.getByText(/^Finish by \d{1,2} \w+ \d{4} \(early\) · \d+ days left$/)).toBeVisible();
});
