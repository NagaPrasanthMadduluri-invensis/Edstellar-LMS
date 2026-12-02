/**
 * LinkedIn Learning in the external certification form (owner decision
 * 2026-12-02). A learner who studied on LinkedIn Learning claims the course the
 * same way as any outside training: certificate PDF, manager confirms, L&D
 * approves, hours count. The preset only fills the provider for them.
 */
export const LINKEDIN_LEARNING = "LinkedIn Learning";

export const SOURCES = ["elsewhere", "linkedin"];

/** The form after picking where the learning happened. */
export function applySource(form, source) {
  if (source === "linkedin") return { ...form, authorized_body: LINKEDIN_LEARNING };
  // Leaving the preset clears the provider only if the preset filled it.
  if (form.authorized_body === LINKEDIN_LEARNING) return { ...form, authorized_body: "" };
  return form;
}

/** Which source a form reads as, e.g. when the provider was typed by hand. */
export function sourceOf(form) {
  return form.authorized_body.trim().toLowerCase() === LINKEDIN_LEARNING.toLowerCase() ? "linkedin" : "elsewhere";
}
