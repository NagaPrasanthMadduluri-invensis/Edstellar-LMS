/**
 * Assessment (CONTEXT.md §18.2 step 3, §18.3 step 5, §8 points): an admin adds
 * a final assessment with one multiple-choice question on the Course page and
 * turns it Live; the learner fails once, then passes; the best passing score
 * is shown and the points reach Achievements and the Leaderboard.
 */
import { test, expect, fx, db } from './support.mjs';
import { api, dbUntil, newLearner, pageAs, setSwitch, setupCourse, uniq } from './helpers-1.mjs';

test('admin builds a live assessment; the learner fails, then passes, and earns the points', async ({ browser }) => {
  const A = fx().A;
  const learner = await newLearner('A', 'As');
  // SETUP (not the subject): a published one-lesson course assigned to the learner.
  const course = await setupCourse('A', { name: uniq('Assessed course'), assignTo: [learner.id] });
  const title = uniq('Final check');
  const question = 'What is the capital of France?';

  // ── Admin: Course page -> Assessments tab ──
  const admin = await pageAs(browser, A.admin);
  await admin.goto(`/admin/courses/${course.publicId}`);
  await expect(admin.getByRole('heading', { name: course.name })).toBeVisible();
  // C1: a course with no assessment says so, and the notice's button leads to the Assessments tab.
  const notice = admin.getByTestId('no-assessment-notice');
  await expect(notice).toContainText('No assessment yet. Learners can complete this course without being checked.');
  await notice.getByRole('button', { name: 'Add assessment' }).click();
  // Wait for the Assessments tab to draw: until it does, .last() is the
  // notice's own button again, and clicking it twice opens no dialog (CI race).
  await expect(admin.getByRole('heading', { name: 'No assessments yet' })).toBeVisible();
  await admin.getByRole('button', { name: 'Add assessment' }).last().click();
  const dlg = admin.getByRole('dialog');
  await dlg.getByPlaceholder('e.g. Module 1 knowledge check').fill(title);
  await expect(dlg.getByText('Final assessment')).toBeVisible();
  await dlg.getByRole('button', { name: 'Add assessment' }).click();
  await expect(dlg).toBeHidden();
  // The notice is gone once an assessment exists.
  await expect(admin.getByTestId('no-assessment-notice')).toHaveCount(0);

  // It starts hidden; add the question.
  const row = admin.getByRole('button', { name: new RegExp(title) });
  await expect(row).toContainText('Hidden');
  await row.click();
  await admin.getByRole('button', { name: 'Add question' }).click();
  const q = admin.getByRole('dialog');
  await q.getByPlaceholder('What do you want to ask?').fill(question);
  await q.getByPlaceholder('Option 1').fill('Paris');
  await q.getByPlaceholder('Option 2').fill('Lyon');
  // No option is preset as the correct answer: the admin must choose one.
  await expect(q.getByRole('button', { name: 'Correct answer' })).toHaveCount(0);
  await q.getByRole('button', { name: 'Add question' }).click();
  await expect(q.getByRole('alert')).toHaveText('Mark which option is correct.');
  await expect(q).toBeVisible();
  // True / False does not preset an answer either.
  await q.getByRole('combobox').first().click();
  await admin.getByRole('option', { name: 'True / False' }).click();
  await expect(q.getByRole('button', { name: 'Correct answer' })).toHaveCount(0);
  await expect(q.getByRole('button', { name: 'Mark as correct' })).toHaveCount(2);
  await q.getByRole('combobox').first().click();
  await admin.getByRole('option', { name: 'Multiple choice' }).click();
  await q.getByPlaceholder('Option 1').fill('Paris');
  await q.getByPlaceholder('Option 2').fill('Lyon');
  await q.getByRole('button', { name: 'Mark as correct' }).first().click();
  await expect(q.getByRole('alert')).toHaveCount(0);
  // Q6: an optional explanation, shown to learners after they answer.
  await q.getByLabel(/Explanation/).fill('Paris has been the capital since 987.');
  await q.getByRole('button', { name: 'Add question' }).click();
  await expect(q).toBeHidden();
  await expect(admin.getByText(question)).toBeVisible();
  await expect(admin.getByText('Paris has been the capital since 987.')).toBeVisible();

  // Turn it Live from its Edit dialog.
  await admin.getByRole('button', { name: 'Edit assessment' }).click();
  const edit = admin.getByRole('dialog');
  await setSwitch(edit.getByText('Deliver it to learners.').locator('xpath=../..').getByRole('switch'), true);
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toBeHidden();
  await expect(row).not.toContainText('Hidden');

  const [assessment] = await db('SELECT id, is_active, link_type, passing_score FROM assessments WHERE title = $1', [title]);
  expect(assessment).toEqual(expect.objectContaining({ link_type: 'course', passing_score: 60 }));
  expect(Number(assessment.is_active)).toBe(1);
  const opts = await db(
    'SELECT o.option_text, o.is_correct FROM assessment_options o JOIN assessment_questions q ON q.id = o.question_id WHERE q.assessment_id = $1 ORDER BY o.option_text',
    [assessment.id],
  );
  expect(opts.map((o) => [o.option_text, Boolean(o.is_correct)])).toEqual([['Lyon', false], ['Paris', true]]);
  await admin.context().close();

  // ── Learner: finish the lesson so the assessment unlocks ──
  const page = await pageAs(browser, learner);
  await page.goto(`/my-courses/${course.publicId}`);
  await expect(page.getByText('Complete all lessons to unlock')).toBeVisible();
  await page.getByRole('link', { name: /Lesson 1/ }).first().click();
  await page.getByRole('button', { name: 'Save & finish course' }).first().click();
  await expect(page).toHaveURL(new RegExp(`/my-courses/${course.publicId}$`));
  // Lessons done, assessment untried: not "Completed", not "In progress at
  // 100%", but "Assessment to take" (course page and My Courses alike).
  await expect(page.getByText('Assessment to take').first()).toBeVisible();
  await page.goto('/my-courses');
  const card = page.locator('a, article, li, div').filter({ has: page.getByText(course.name, { exact: true }) }).filter({ has: page.getByRole('link', { name: 'Take assessment' }) }).last();
  await expect(card.getByText('Assessment to take')).toBeVisible();
  await card.getByRole('link', { name: 'Take assessment' }).click();
  await expect(page).toHaveURL(new RegExp(`/my-courses/${course.publicId}#assessments$`));

  // ── First attempt: wrong answer ──
  await page.getByRole('link', { name: 'Start' }).click();
  await expect(page).toHaveURL(/\/assessments\//);
  // A start screen comes first: the questions are not open until the learner starts.
  await expect(page.getByRole('button', { name: 'Start attempt 1' })).toBeVisible();
  await expect(page.getByText(question)).toHaveCount(0);
  await page.getByRole('button', { name: 'Start attempt 1' }).click();
  await expect(page.getByText(question)).toBeVisible();
  await page.getByRole('radio', { name: 'Lyon' }).click();
  await page.getByRole('button', { name: 'Submit assessment' }).click();
  await expect(page.getByText('Keep Trying!')).toBeVisible();
  await expect(page.getByText('You need 60% to pass.')).toBeVisible();

  // ── Retake: right answer ──
  await page.getByRole('button', { name: 'Retake assessment' }).first().click();
  // Retake returns to the start screen, showing the earlier attempt; the next attempt starts on click.
  await expect(page.getByText(question)).toHaveCount(0);
  // The result in words as well as colour (audit AS2).
  await expect(page.getByText('#1 · 0% · Not passed')).toBeVisible();
  await page.getByRole('button', { name: 'Start attempt 2' }).click();
  await page.getByRole('radio', { name: 'Paris' }).click();
  await page.getByRole('button', { name: 'Submit assessment' }).click();
  await expect(page.getByText('Congratulations!')).toBeVisible();
  await expect(page.getByText('Paris has been the capital since 987.')).toBeVisible();

  const attempts = await db('SELECT percentage, is_passed FROM user_assessment_attempts WHERE user_id = $1 AND assessment_id = $2 ORDER BY id', [learner.id, assessment.id]);
  expect(attempts.map((a) => [Number(a.percentage), Boolean(a.is_passed)])).toEqual([[0, false], [100, true]]);

  // Course page shows the best passing score and the course complete.
  await page.getByRole('button', { name: 'Back to Course' }).first().click();
  await expect(page.getByText('Best: 100%')).toBeVisible();
  await expect(page.getByText('2 attempts')).toBeVisible();
  await expect(page.getByText('100% complete')).toBeVisible();
  await expect(page.getByRole('link', { name: 'View certificate' })).toBeVisible();

  // ── Points: course completed 100 + perfect score 200 + finished early 75 ──
  await page.goto('/achievements');
  const total = page.getByText('Total points').locator('xpath=..');
  await expect(total).toContainText('375');
  await expect(page.getByText('+200').first()).toBeVisible();

  await page.goto('/leaderboard');
  const me = page.locator('div').filter({ has: page.getByText('You', { exact: true }) }).filter({ hasText: '375' }).last();
  await expect(me).toBeVisible();

  await dbUntil('SELECT 1 FROM certificates WHERE user_id = $1 AND course_id = $2', [learner.id, course.id], (r) => r.length === 1, 'certificate after passing');
  await page.context().close();
});

test('the learner answers fill-in-the-blank, matching and multi-select questions and passes', async ({ browser }) => {
  const A = fx().A;
  const learner = await newLearner('A', 'Ty');
  // SETUP (not the subject): a live assessment with one question of each answer-based type.
  const course = await setupCourse('A', { name: uniq('Typed answers'), assignTo: [learner.id] });
  const admin = await api(A.admin);
  const { assessment } = await admin.post(`/api/admin/courses/${course.id}/assessments`, { title: uniq('Typed check') });
  const add = (q) => admin.post(`/api/admin/assessments/${assessment.id}/questions`, q);
  await add({ question_text: 'The capital of Italy is ___', question_type: 'fillblank', correct_answer: 'Rome' });
  await add({ question_text: 'Match each country to its capital', question_type: 'matching', correct_answer: 'France = Paris\nSpain = Madrid' });
  await add({ question_text: 'Which are prime?', question_type: 'multiselect', options: [{ option_text: '2', is_correct: true }, { option_text: '3', is_correct: true }, { option_text: '4' }] });
  await admin.post(`/api/admin/assessments/${assessment.id}/attach`);
  const me = await api(learner);
  await me.post(`/api/learner/lessons/${course.lessonIds[0]}/complete`);
  const [row] = await db('SELECT public_id FROM assessments WHERE id = $1', [assessment.id]);

  const page = await pageAs(browser, learner);
  await page.goto(`/my-courses/${course.publicId}/assessments/${row.public_id}`);
  await page.getByRole('button', { name: 'Start attempt 1' }).click();
  await expect(page.getByText('The capital of Italy is ___')).toBeVisible();

  // The key is not in the page: the matching question offers both capitals unpaired.
  await page.getByPlaceholder('Type your answer').fill('  rome ');
  await page.getByLabel('France').selectOption('Paris');
  await page.getByLabel('Spain').selectOption('Madrid');
  await page.getByRole('checkbox', { name: '2' }).click();
  await page.getByRole('checkbox', { name: '3' }).click();
  await expect(page.getByText('3 of 3 questions answered').first()).toBeVisible();
  await page.getByRole('button', { name: 'Submit assessment' }).click();

  await expect(page.getByText('Congratulations!')).toBeVisible();
  await expect(page.getByText('Expected answer:')).toBeVisible();
  const [attempt] = await db('SELECT score, total_questions, percentage, is_passed FROM user_assessment_attempts WHERE user_id = $1 AND assessment_id = $2', [learner.id, assessment.id]);
  expect(attempt).toEqual({ score: 3, total_questions: 3, percentage: 100, is_passed: 1 });
  await page.context().close();
});

test('Add lesson preselects the last module and offers supporting files', async ({ browser }) => {
  const A = fx().A;
  const course = await setupCourse('A', { name: uniq('Lesson dialog course') });
  const admin = await pageAs(browser, A.admin);
  await admin.goto(`/admin/courses/${course.publicId}`);
  await admin.getByRole('button', { name: 'Lessons', exact: true }).click();
  await admin.getByRole('button', { name: 'Add lesson' }).first().click();
  const dlg = admin.getByRole('dialog');
  // A1: the module is chosen already (not "Not placed"), right under the title.
  await expect(dlg.getByRole('combobox').first()).toContainText('Module 1');
  await expect(dlg.getByText('Staged lessons are invisible')).toHaveCount(0);
  // A7: supporting files are offered here.
  await expect(dlg.getByText('Supporting files')).toBeVisible();
  await admin.context().close();
});

// 1x1 transparent PNG.
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

test('a question picture is uploaded, shown to the admin and the learner, then removed', async ({ browser }) => {
  const A = fx().A;
  const learner = await newLearner('A', 'Qi');
  // SETUP (not the subject): a live assessment with one plain question, assigned and unlocked.
  const course = await setupCourse('A', { name: uniq('Picture course'), assignTo: [learner.id] });
  const api0 = await api(A.admin);
  const { assessment } = await api0.post(`/api/admin/courses/${course.id}/assessments`, { title: uniq('Picture check') });
  const question = uniq('Which logo is this');
  await api0.post(`/api/admin/assessments/${assessment.id}/questions`, {
    question_text: question, options: [{ option_text: 'Alpha', is_correct: true }, { option_text: 'Beta' }],
  });
  await api0.post(`/api/admin/assessments/${assessment.id}/attach`);
  await (await api(learner)).post(`/api/learner/lessons/${course.lessonIds[0]}/complete`);
  const [row] = await db('SELECT public_id FROM assessments WHERE id = $1', [assessment.id]);

  // Admin: add the picture to the question.
  const admin = await pageAs(browser, A.admin);
  await admin.goto(`/admin/courses/${course.publicId}`);
  await admin.getByRole('tab', { name: /Assessments/ }).or(admin.getByRole('button', { name: /^Assessments/ })).first().click();
  await admin.getByRole('button', { name: new RegExp('Picture check') }).click();
  await admin.getByRole('button', { name: 'Edit question' }).click();
  const dlg = admin.getByRole('dialog');
  await dlg.getByTestId('question-image-input').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG_1X1 });
  await expect(dlg.getByRole('button', { name: 'Replace' })).toBeVisible();
  await dlg.getByRole('button', { name: 'Save changes' }).click();
  await expect(dlg).toBeHidden();
  await expect(admin.locator('img[src^="/uploads/course-thumbnails/"]')).toBeVisible();
  const [saved] = await db('SELECT image_url FROM assessment_questions WHERE assessment_id = $1', [assessment.id]);
  expect(saved.image_url).toMatch(/^\/uploads\/course-thumbnails\/[0-9a-f-]{36}\.png$/);

  // Learner: the picture sits above the options.
  const page = await pageAs(browser, learner);
  await page.goto(`/my-courses/${course.publicId}/assessments/${row.public_id}`);
  await page.getByRole('button', { name: 'Start attempt 1' }).click();
  await expect(page.locator('img[src^="/uploads/course-thumbnails/"]')).toBeVisible();
  await page.context().close();

  // Admin: remove it again.
  await admin.getByRole('button', { name: 'Edit question' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Remove', exact: true }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
  await expect(admin.getByRole('dialog')).toBeHidden();
  await expect(admin.locator('img[src^="/uploads/course-thumbnails/"]')).toHaveCount(0);
  const [gone] = await db('SELECT image_url FROM assessment_questions WHERE assessment_id = $1', [assessment.id]);
  expect(gone.image_url).toBeNull();
  await admin.context().close();
});

test('a supporting link added in the Add lesson dialog is saved and is still there on edit', async ({ browser }) => {
  // The test runtime has no file storage (R2), so the supporting file is an external link;
  // it goes through the same create-then-attach path as an uploaded file.
  const A = fx().A;
  const course = await setupCourse('A', { name: uniq('Resource course') });
  const admin = await pageAs(browser, A.admin);
  await admin.goto(`/admin/courses/${course.publicId}`);
  await admin.getByRole('button', { name: 'Lessons', exact: true }).click();
  await admin.getByRole('button', { name: 'Add lesson' }).first().click();
  const dlg = admin.getByRole('dialog');
  const lessonTitle = uniq('Lesson with handout');
  await dlg.getByPlaceholder(/^e\.g\. Introduction to/).fill(lessonTitle);
  await dlg.getByPlaceholder('https://…').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await dlg.getByRole('button', { name: 'External link' }).click();
  await dlg.getByPlaceholder('Label shown to the learner (optional)').fill('Handbook');
  await dlg.getByPlaceholder('https://example.com/handbook.pdf').fill('https://example.test/handbook.pdf');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByText('Handbook', { exact: true })).toBeVisible();
  await dlg.getByRole('button', { name: 'Add lesson' }).click();
  await expect(dlg).toBeHidden();
  const [lesson] = await dbUntil('SELECT id FROM lessons WHERE title = $1', [lessonTitle], (r) => r.length === 1, 'lesson saved');
  const res = await dbUntil('SELECT title, url FROM lesson_resources WHERE lesson_id = $1', [lesson.id], (r) => r.length === 1, 'resource saved');
  expect(res[0]).toEqual(expect.objectContaining({ title: 'Handbook' }));

  // Reopen it: the resource is loaded into the dialog.
  await admin.getByText(lessonTitle).first().locator('xpath=ancestor::*[.//button[@aria-label="Edit lesson"]][1]').getByRole('button', { name: 'Edit lesson' }).click();
  await expect(admin.getByRole('dialog').getByText('Handbook', { exact: true })).toBeVisible();
  await admin.context().close();
});
