import { describe, expect, it } from "vitest";
import {
  formatDay, formatDayShort, formatDayTime, formatRelative, formatTime, formatTimeRange, toDate,
} from "./dates";

describe("toDate", () => {
  it("keeps a bare date on its own day", () => {
    const d = toDate("2026-05-31");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 4, 31]);
  });
  it("treats a date serialised as UTC midnight as a bare day", () => {
    const d = toDate("2026-05-31T00:00:00.000Z");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 4, 31]);
  });
  it("parses a Postgres timestamp with a short offset", () => {
    expect(toDate("2026-06-06 02:54:34+00").toISOString()).toBe("2026-06-06T02:54:34.000Z");
  });
  it("parses ISO strings and Dates", () => {
    expect(toDate("2026-06-06T02:54:34Z").toISOString()).toBe("2026-06-06T02:54:34.000Z");
    const d = new Date();
    expect(toDate(d)).toBe(d);
  });
  it("returns null for empty or invalid", () => {
    for (const v of [null, undefined, "", "  ", "nope", new Date("x")]) expect(toDate(v)).toBeNull();
  });
});

describe("formatters", () => {
  it("writes English day-first", () => {
    expect(formatDay("2026-11-27", "en")).toBe("27 Nov 2026");
  });
  it("uses the locale's own convention elsewhere", () => {
    expect(formatDay("2026-11-27", "fr")).toMatch(/27 nov\.? 2026/);
  });
  it("adds the year to the short form only outside the current year", () => {
    const now = new Date(2026, 11, 3);
    expect(formatDayShort("2026-11-27", "en", now)).toBe("27 Nov");
    expect(formatDayShort("2025-11-27", "en", now)).toBe("27 Nov 2025");
  });
  it("formats 24-hour time and ranges in English", () => {
    expect(formatTime(new Date(2026, 10, 27, 14, 16), "en")).toBe("14:16");
    expect(formatTime("09:05", "en")).toBe("09:05");
    const range = formatTimeRange(new Date(2026, 10, 27, 14, 16), new Date(2026, 10, 27, 14, 24), "en");
    expect(range).toMatch(/^14:16\s?[–-]\s?14:24$/);
  });
  it("joins day and time", () => {
    expect(formatDayTime(new Date(2026, 10, 27, 14, 16), "en")).toMatch(/^27 Nov 2026,? 14:16$/);
  });
  it("returns null for invalid input", () => {
    expect(formatDay("", "en")).toBeNull();
    expect(formatDayShort("x", "en")).toBeNull();
    expect(formatTime(null, "en")).toBeNull();
    expect(formatTimeRange(null, null, "en")).toBeNull();
    expect(formatDayTime("bad", "en")).toBeNull();
    expect(formatRelative("bad", "en")).toBeNull();
  });
  it("writes relative time for recent dates only", () => {
    const now = new Date(2026, 11, 3, 12);
    expect(formatRelative(new Date(2026, 11, 1, 12), "en", now)).toBe("2 days ago");
    expect(formatRelative(new Date(2026, 10, 1, 12), "en", now)).toBe("1 Nov");
  });
});
