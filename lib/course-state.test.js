import { describe, it, expect } from "vitest";
import { courseState, byUrgency, daysUntil, minutesLabel } from "./course-state";

const today = new Date(2026, 11, 3); // 3 Dec 2026, local

describe("course state", () => {
  it("counts whole days to a due date", () => {
    expect(daysUntil("2026-12-10", today)).toBe(7);
    expect(daysUntil("2026-12-01", today)).toBe(-2);
    expect(daysUntil(null, today)).toBeNull();
  });
  it("never shows a failed course as in progress", () => {
    expect(courseState({ status: "failed", dueDate: "2027-01-30" }, today).state).toBe("failed");
  });
  it("overdue beats everything but completed", () => {
    expect(courseState({ status: "failed", dueDate: "2026-11-22" }, today).state).toBe("overdue");
    expect(courseState({ status: "in-progress", dueDate: "2026-11-22" }, today).state).toBe("overdue");
    expect(courseState({ status: "completed", dueDate: "2026-11-22" }, today).state).toBe("completed");
  });
  it("due within 7 days is due-soon; later is by progress", () => {
    expect(courseState({ status: "assigned", dueDate: "2026-12-10" }, today).state).toBe("due-soon");
    expect(courseState({ status: "assigned", dueDate: "2026-12-11" }, today).state).toBe("not-started");
    expect(courseState({ status: "in-progress", dueDate: "2027-01-01" }, today).state).toBe("in-progress");
  });
  it("sorts the course to act on first", () => {
    const list = [
      { status: "completed", dueDate: "2026-11-01" },
      { status: "in-progress", dueDate: "2027-01-01" },
      { status: "assigned", dueDate: "2026-11-20" },
    ].sort((a, b) => byUrgency(a, b, today));
    expect(list.map((c) => c.status)).toEqual(["assigned", "in-progress", "completed"]);
  });
  it("writes minutes in words", () => {
    const t = (k, v) => ({ minutes: `${v.m} min`, hours: `${v.h}h`, hoursMinutes: `${v.h}h ${v.m}m` })[k];
    expect(minutesLabel(25, t)).toBe("25 min");
    expect(minutesLabel(120, t)).toBe("2h");
    expect(minutesLabel(75, t)).toBe("1h 15m");
  });
});
