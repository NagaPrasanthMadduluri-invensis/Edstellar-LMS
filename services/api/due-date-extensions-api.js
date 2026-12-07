import { apiClient } from "@/lib/api-client";

/**
 * More-time requests on a course past its due date.
 *
 * Who is asking and who is deciding both come from the verified token; no
 * call takes a user id.
 */

/** Learner: ask for more time. Resolves `{ extension }` (the course's request history). */
export async function requestMoreTime({ courseId, reason }) {
  return apiClient(`/api/learner/courses/${encodeURIComponent(courseId)}/extension-request`, {
    method: "POST",
    body: { reason },
  });
}

/** Admin: the queue. Resolves `{ requests, total, counts, limit, offset }`. */
export async function fetchExtensionRequests({ status, limit = 50, offset = 0 } = {}) {
  const q = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (status) q.set("status", status);
  return apiClient(`/api/admin/extension-requests?${q.toString()}`);
}

/** Admin: approve with a new due date, or decline with an optional note. */
export async function decideExtensionRequest(id, { approve, dueDate = null, note = null }) {
  const body = { approve };
  if (approve) body.due_date = dueDate;
  if (note !== null && note !== undefined) body.note = note;
  return apiClient(`/api/admin/extension-requests/${id}`, { method: "PATCH", body });
}
