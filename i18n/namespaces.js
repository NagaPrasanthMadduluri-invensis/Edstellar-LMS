/**
 * Every message file, one per area of the product (`messages/<locale>/<file>.json`).
 * Each file holds ONE top-level key named after it (`dashboard.json` ->
 * `{ "dashboard": { ... } }`), so files never collide when merged.
 *
 * Add a file here when you add one to `messages/en/`; the parity test fails if
 * a file exists in one place and not the other.
 */
export const MESSAGE_FILES = [
  "common",
  "auth",
  "account",
  "dashboard",
  "courses",
  "lessons",
  "community",
  "sessions",
  "progress",
  "privacy",
  "adminSessions",
  "adminPeople",
  "adminCourses",
  "adminLibrary",
  "adminContent",
  "adminInsights",
  "adminEngage",
  "adminOrg",
  "trainer",
  "integrations",
];
