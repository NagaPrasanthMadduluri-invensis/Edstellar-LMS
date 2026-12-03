/**
 * Cover photos for courses that have no uploaded thumbnail.
 *
 * Real people learning and working, three per course category, served from
 * `public/course-art/` (credits in `public/course-art/CREDITS.md`). They are
 * stored with the app rather than hot-linked, so a page never depends on a
 * third-party image host being up.
 *
 * The pick is DERIVED, never random: the course's category chooses the set and
 * its id chooses the photo in it. The same course therefore always shows the
 * same picture on every screen (card, course page, Home, sessions), and two
 * neighbouring courses in one category usually differ. A course with no
 * category draws from all of them.
 *
 * Category keys mirror `lib/course-taxonomy.js` (and the server's
 * `common/course-taxonomy.ts`).
 */

const SETS = {
  "Soft Skills": ["soft-skills-1", "soft-skills-2", "soft-skills-3"],
  Technical: ["technical-1", "technical-2", "technical-3"],
  Leadership: ["leadership-1", "leadership-2", "leadership-3"],
  Compliance: ["compliance-1", "compliance-2", "compliance-3"],
  Finance: ["finance-1", "finance-2", "finance-3"],
  Operations: ["operations-1", "operations-2", "operations-3"],
  HR: ["hr-1", "hr-2", "hr-3"],
};

const ALL = Object.values(SETS).flat();

/** A small stable hash, so a UUID or a number picks the same slot every time. */
function hash(value) {
  const s = String(value ?? "");
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * @param {object} o
 * @param {string} [o.category] Course category (one of the seven)
 * @param {string|number} [o.seed] Anything stable per course: its public id,
 *   id or name
 * @returns {string} A public path such as `/course-art/compliance-2.jpg`
 */
export function coursePhotoFor({ category, seed } = {}) {
  const set = SETS[category] || ALL;
  return `/course-art/${set[hash(seed) % set.length]}.jpg`;
}

export const COURSE_PHOTO_COUNT = ALL.length;
