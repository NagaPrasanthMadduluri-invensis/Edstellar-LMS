import { describe, it, expect } from "vitest";
import { courseState, byUrgency, daysUntil, earlyBonus, minutesLabel } from "./course-state";

const today = new Date("2026-12-03T06:30:00Z"); // midday 3 Dec 2026 in India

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
  it("lessons done with the assessment untried is assessment-due, not in progress", () => {
    const st = courseState({ status: "in-progress", progress: 100, dueDate: "2027-01-01" }, today);
    expect(st.state).toBe("assessment-due");
    expect(st.assessmentDue).toBe(true);
    expect(st.chip).toBe("chip chip-progress");
    // Below 100% it is ordinary progress.
    expect(courseState({ status: "in-progress", progress: 99 }, today).assessmentDue).toBe(false);
    // A missed attempt is "failed", and a pass is "completed": neither is due.
    expect(courseState({ status: "failed", progress: 100 }, today).assessmentDue).toBe(false);
    expect(courseState({ status: "completed", progress: 100 }, today).assessmentDue).toBe(false);
  });
  it("an urgent due date keeps its chip, and still flags the assessment", () => {
    const st = courseState({ status: "in-progress", progress: 100, dueDate: "2026-11-01" }, today);
    expect(st.state).toBe("overdue");
    expect(st.assessmentDue).toBe(true);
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
  it("names the early bonus, its last day and the days left only while it can be won (CD12)", () => {
    const reward = { earlyPoints: 75 };
    expect(earlyBonus({ reward, earlyBy: "2027-01-06" }, today)).toEqual({ points: 75, date: "2027-01-06", days: 34 });
    expect(earlyBonus({ reward, earlyBy: "2026-12-03" }, today)).toEqual({ points: 75, date: "2026-12-03", days: 0 });
    expect(earlyBonus({ reward, earlyBy: "2026-12-02" }, today)).toBeNull();
    expect(earlyBonus({ reward, earlyBy: "2027-01-06", complete: true }, today)).toBeNull();
    expect(earlyBonus({ reward: { earlyPoints: 0 }, earlyBy: "2027-01-06" }, today)).toBeNull();
    expect(earlyBonus({ reward, earlyBy: null }, today)).toBeNull();
  });
});
