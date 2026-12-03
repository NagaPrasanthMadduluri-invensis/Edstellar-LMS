import { describe, it, expect } from "vitest";
import { timingOf, isAhead, joinLink, joinOpensLabel } from "./session-timing";

describe("session timing", () => {
  it("prefers the API's timing", () => {
    expect(timingOf({ timing: "ended", display_status: "in_progress" })).toBe("ended");
  });
  it("falls back to display_status", () => {
    expect(timingOf({ display_status: "in_progress" })).toBe("live");
    expect(timingOf({ status: "completed" })).toBe("ended");
    expect(timingOf({})).toBe("upcoming");
  });
  it("counts upcoming and live as ahead, ended and cancelled as not", () => {
    expect(isAhead({ timing: "live" })).toBe(true);
    expect(isAhead({ timing: "upcoming" })).toBe(true);
    expect(isAhead({ timing: "ended" })).toBe(false);
    expect(isAhead({ timing: "cancelled" })).toBe(false);
  });
  it("offers a join link only for a virtual session with a URL", () => {
    expect(joinLink({ session_type: "Virtual", venue_url: "https://meet.example/x" })).toBe("https://meet.example/x");
    expect(joinLink({ session_type: "ILT", venue_url: "https://meet.example/x" })).toBeNull();
    expect(joinLink({ session_type: "Virtual", venue_url: "Room 4" })).toBeNull();
  });
  it("formats the join time, or null", () => {
    expect(joinOpensLabel({ join_opens_at: null }, "en")).toBeNull();
    expect(joinOpensLabel({ join_opens_at: "2026-12-03T09:50:00.000Z" }, "en")).toMatch(/\d/);
  });
});
