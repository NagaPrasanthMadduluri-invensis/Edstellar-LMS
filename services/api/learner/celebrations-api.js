import { apiClient } from "@/lib/api-client";

/**
 * Learner Home's achievement celebrations (owner request 2026-12-03). The
 * server keeps which ones have played, so nothing replays on a refresh,
 * another device or the next sign-in.
 */
export async function fetchCelebrations() {
  return apiClient("/api/learner/celebrations");
}

/** Mark celebrations played, BEFORE they play. */
export async function markCelebrated(ids) {
  return apiClient("/api/learner/celebrations/done", { method: "POST", body: { ids } });
}
