import { describe, expect, it } from "vitest";
import {
  isFutureDay,
  isLockedError,
  lockAction,
  reasonError,
  tomorrowIso,
} from "./due-date-extensions";

describe("lockAction", () => {
  it("is null while the course is not locked", () => {
    expect(lockAction({ locked: false, extension: { canRequest: true } })).toBeNull();
    expect(lockAction({})).toBeNull();
  });
  it("maps the extension summary to one action", () => {
    expect(lockAction({ locked: true, extension: { canRequest: true, pending: false } })).toBe("ask");
    expect(lockAction({ locked: true, extension: { pending: true, canRequest: false } })).toBe("pending");
    expect(lockAction({ locked: true, extension: { pending: false, canRequest: false } })).toBe("exhausted");
    expect(lockAction({ locked: true })).toBe("exhausted");
  });
});

describe("isLockedError", () => {
  it("matches only the 403 with the lock code", () => {
    expect(isLockedError({ status: 403, data: { code: "COURSE_LOCKED_OVERDUE" } })).toBe(true);
    expect(isLockedError({ status: 403, data: { code: "OTHER" } })).toBe(false);
    expect(isLockedError({ status: 500, data: { code: "COURSE_LOCKED_OVERDUE" } })).toBe(false);
    expect(isLockedError(null)).toBe(false);
  });
});

describe("reasonError", () => {
  it("enforces 10 to 500 trimmed characters", () => {
    expect(reasonError("too short")).toBe("short");
    expect(reasonError("   123456789   ")).toBe("short");
    expect(reasonError("1234567890")).toBeNull();
    expect(reasonError("x".repeat(500))).toBeNull();
    expect(reasonError("x".repeat(501))).toBe("long");
  });
});

describe("tomorrowIso / isFutureDay", () => {
  const today = new Date("2026-12-31T06:30:00Z"); // midday 31 Dec in India
  it("rolls over the year", () => {
    expect(tomorrowIso(today)).toBe("2027-01-01");
  });
  it("accepts tomorrow and later only", () => {
    expect(isFutureDay("2026-12-31", today)).toBe(false);
    expect(isFutureDay("2027-01-01", today)).toBe(true);
    expect(isFutureDay("", today)).toBe(false);
    expect(isFutureDay("01/01/2027", today)).toBe(false);
  });
});
