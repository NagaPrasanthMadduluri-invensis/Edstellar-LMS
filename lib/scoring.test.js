import { describe, it, expect } from "vitest";
import {
  validatePoints, changedRules, rulesPayload, allPointsValid, setTotalDelta,
  previewTotal, adjustmentError, historyLabel, signedPoints,
} from "./scoring";

describe("validatePoints", () => {
  it("accepts whole numbers 0 to 1000", () => {
    expect(validatePoints("0")).toEqual({ ok: true, value: 0 });
    expect(validatePoints(1000)).toEqual({ ok: true, value: 1000 });
    expect(validatePoints(" 120 ")).toEqual({ ok: true, value: 120 });
  });
  it("rejects empty, decimal, negative and too large", () => {
    expect(validatePoints("").error).toBe("required");
    expect(validatePoints("1.5").error).toBe("whole");
    expect(validatePoints("abc").error).toBe("whole");
    expect(validatePoints("-1").error).toBe("min");
    expect(validatePoints("1001").error).toBe("max");
  });
});

const saved = [
  { key: "course_completed", activity: "Course completed", points: 100, enabled: true, pointsEditable: true },
  { key: "journey_completed", activity: "Path", points: null, enabled: true, pointsEditable: false },
];

describe("changedRules", () => {
  it("lists nothing when the draft equals the saved rules", () => {
    expect(changedRules(saved, saved)).toEqual([]);
  });
  it("reports a points change and a switch change", () => {
    const draft = [
      { ...saved[0], points: 120 },
      { ...saved[1], enabled: false },
    ];
    const out = changedRules(saved, draft);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ key: "course_completed", fromPoints: 100, toPoints: 120 });
    expect(out[1]).toMatchObject({ key: "journey_completed", fromEnabled: true, toEnabled: false });
  });
  it("ignores points on a non-editable rule", () => {
    expect(changedRules(saved, [saved[0], { ...saved[1], points: 5 }])).toEqual([]);
  });
});

describe("rulesPayload and allPointsValid", () => {
  it("omits points for the path rule", () => {
    expect(rulesPayload(saved)).toEqual([
      { key: "course_completed", points: 100, enabled: true },
      { key: "journey_completed", enabled: true },
    ]);
  });
  it("flags an invalid editable rule", () => {
    expect(allPointsValid(saved)).toBe(true);
    expect(allPointsValid([{ ...saved[0], points: "" }])).toBe(false);
  });
});

describe("adjustments", () => {
  it("computes the set-total delta", () => {
    expect(setTotalDelta(80, 100)).toBe(20);
    expect(setTotalDelta(80, 30)).toBe(-50);
  });
  it("previews the resulting total", () => {
    expect(previewTotal("add", 80, "-20")).toBe(60);
    expect(previewTotal("set", 80, "10")).toBe(10);
    expect(previewTotal("add", 80, "x")).toBeNull();
  });
  it("validates inputs", () => {
    expect(adjustmentError("add", 80, "50", "Great work")).toBeNull();
    expect(adjustmentError("add", 80, "0", "x")).toBe("zero");
    expect(adjustmentError("add", 10, "-20", "x")).toBe("belowZero");
    expect(adjustmentError("set", 80, "80", "x")).toBe("same");
    expect(adjustmentError("set", 80, "-1", "x")).toBe("negative");
    expect(adjustmentError("add", 80, "5", "   ")).toBe("reasonRequired");
    expect(adjustmentError("add", 80, "5", "a".repeat(201))).toBe("reasonLong");
    expect(adjustmentError("add", 80, "1.5", "x")).toBe("whole");
    expect(adjustmentError("add", null, "-500", "x")).toBeNull();
    expect(adjustmentError("set", undefined, "40", "x")).toBeNull();
    expect(previewTotal("add", null, "5")).toBeNull();
  });
});

describe("historyLabel", () => {
  it("labels manual adjustments by sign", () => {
    expect(historyLabel({ type: "manual_adjustment", points: 50, detail: "Great" })).toEqual({ kind: "awarded", reason: "Great" });
    expect(historyLabel({ type: "manual_adjustment", points: -5, detail: "Fix" })).toEqual({ kind: "adjusted", reason: "Fix" });
  });
  it("leaves other rows plain", () => {
    expect(historyLabel({ type: "course_completed", points: 100 }).kind).toBe("plain");
  });
  it("formats signed points", () => {
    expect(signedPoints(50)).toBe("+50");
    expect(signedPoints(-20)).toBe("-20");
    expect(signedPoints(0)).toBe("0");
  });
});
