import { describe, expect, it } from "vitest";
import {
  APP_TIME_ZONE, addDaysIso, daysBetween, formatDay, formatDayLong, formatDayShort, formatDayTime,
  formatRelative, formatTime, formatTimeRange, indiaDayOf, indiaParts, isCalendarDay, toDate, toInstant,
  todayIndia,
} from "./dates";

// The suite also runs under TZ=Asia/Tokyo and TZ=America/Los_Angeles
// (`npm run test:tz`); every expectation here must hold in any process zone.

describe("toDate (legacy)", () => {
  it("keeps a bare date on its own local day", () => {
    const d = toDate("2026-05-31");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 4, 31]);
  });
  it("reads UTC midnight as an instant (dates arrive as bare YYYY-MM-DD)", () => {
    expect(toDate("2026-05-31T00:00:00.000Z").toISOString()).toBe("2026-05-31T00:00:00.000Z");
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

describe("India time helpers", () => {
  it("names the zone", () => {
    expect(APP_TIME_ZONE).toBe("Asia/Kolkata");
  });
  it("recognises calendar days only", () => {
    expect(isCalendarDay("2026-12-10")).toBe(true);
    expect(isCalendarDay("2026-02-30")).toBe(false);
    expect(isCalendarDay("2026-12-10T00:00:00Z")).toBe(false);
    expect(isCalendarDay(new Date())).toBe(false);
    expect(isCalendarDay(null)).toBe(false);
  });
  it("reads instants in every server form", () => {
    const want = "2026-12-09T19:00:00.000Z";
    expect(toInstant("2026-12-09T19:00:00Z").toISOString()).toBe(want);
    expect(toInstant("2026-12-09T19:00:00.000000Z").toISOString()).toBe(want);
    expect(toInstant("2026-12-09 19:00:00+00").toISOString()).toBe(want);
    expect(toInstant("2026-12-10 00:30:00+05:30").toISOString()).toBe(want);
    expect(toInstant("2026-12-10 00:30:00.123456+05:30").toISOString()).toBe("2026-12-09T19:00:00.123Z");
    expect(toInstant(new Date(want)).toISOString()).toBe(want);
    expect(toInstant(Date.parse(want)).toISOString()).toBe(want);
  });
  it("makes a calendar day the start of that India day", () => {
    expect(toInstant("2026-12-10").toISOString()).toBe("2026-12-09T18:30:00.000Z");
  });
  it("returns null for clocks, empty and garbage", () => {
    for (const v of [null, undefined, "", "14:30", "nope", "2026-13-40"]) expect(toInstant(v)).toBeNull();
  });
  it("gives India parts of an instant", () => {
    expect(indiaParts("2026-12-09T19:00:00Z")).toEqual({
      year: 2026, month: 12, day: 10, hour: 0, minute: 30, second: 0, weekday: 4,
    });
    expect(indiaParts("2026-12-10")).toMatchObject({ year: 2026, month: 12, day: 10, hour: 0 });
    expect(indiaParts("bad")).toBeNull();
  });
  it("takes the India day of an instant across the 00:00-05:30 window", () => {
    expect(indiaDayOf("2026-12-09T18:29:59.999Z")).toBe("2026-12-09");
    expect(indiaDayOf("2026-12-09T18:30:00Z")).toBe("2026-12-10");
    expect(indiaDayOf("2026-12-09 19:00:00+00")).toBe("2026-12-10");
    expect(indiaDayOf("2026-12-10")).toBe("2026-12-10");
    expect(indiaDayOf(null)).toBeNull();
    expect(indiaDayOf("garbage")).toBeNull();
  });
  it("knows today in India", () => {
    expect(todayIndia(new Date("2026-12-09T19:00:00Z"))).toBe("2026-12-10");
    expect(todayIndia(new Date("2026-12-09T18:00:00Z"))).toBe("2026-12-09");
    expect(todayIndia()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it("adds days and counts days between calendar days", () => {
    expect(addDaysIso("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysIso("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDaysIso("bad", 1)).toBeNull();
    expect(daysBetween("2026-12-09", "2026-12-16")).toBe(7);
    expect(daysBetween("2026-12-16", "2026-12-09")).toBe(-7);
    expect(daysBetween("2026-12-09T19:00:00Z", "2026-12-10")).toBe(0);
    expect(daysBetween("x", "2026-12-10")).toBeNull();
  });
});

describe("formatters", () => {
  it("writes an instant in India time", () => {
    expect(formatDay("2026-12-09T19:00:00Z", "en")).toBe("10 Dec 2026");
    expect(formatTime("2026-12-09T19:00:00Z", "en")).toBe("00:30");
    expect(formatDayTime("2026-12-09T19:00:00Z", "en")).toMatch(/^10 Dec 2026,? 00:30$/);
  });
  it("reads the legacy Postgres text the same way", () => {
    expect(formatDay("2026-12-09 19:00:00+00", "en")).toBe("10 Dec 2026");
    expect(formatTime("2026-12-09 19:00:00+00", "en")).toBe("00:30");
    expect(formatTime("2026-12-10 00:30:00+05:30", "en")).toBe("00:30");
  });
  it("never shifts a calendar day", () => {
    expect(formatDay("2026-12-10", "en")).toBe("10 Dec 2026");
    expect(formatDayLong("2026-12-10", "en")).toBe("10 December 2026");
    expect(formatDayShort("2026-12-10", "en", new Date("2026-06-01T12:00:00Z"))).toBe("10 Dec");
    expect(formatDay("2026-01-01", "en")).toBe("1 Jan 2026");
  });
  it("prints a HH:MM wall clock as is", () => {
    expect(formatTime("14:30", "en")).toBe("14:30");
    expect(formatTime("09:05:00", "en")).toBe("09:05");
    expect(formatTimeRange("14:16", "14:24", "en")).toMatch(/^14:16\s?[–-]\s?14:24$/);
  });
  it("writes instant ranges in India time", () => {
    expect(formatTimeRange("2026-12-09T08:46:00Z", "2026-12-09T08:54:00Z", "en"))
      .toMatch(/^14:16\s?[–-]\s?14:24$/);
    expect(formatTimeRange("2026-12-09T08:46:00Z", null, "en")).toBe("14:16");
  });
  it("writes English day-first and other locales their own way", () => {
    expect(formatDay("2026-11-27", "en")).toBe("27 Nov 2026");
    expect(formatDay("2026-11-27", "fr")).toMatch(/27 nov\.? 2026/);
  });
  it("switches the short form's 'this year' at India new year", () => {
    const before = new Date("2026-12-31T18:29:00Z");
    const after = new Date("2026-12-31T18:30:00Z");
    expect(formatDayShort("2026-11-27", "en", before)).toBe("27 Nov");
    expect(formatDayShort("2026-11-27", "en", after)).toBe("27 Nov 2026");
    expect(formatDayShort("2025-11-27", "en", before)).toBe("27 Nov 2025");
  });
  it("returns null for invalid input", () => {
    expect(formatDay("", "en")).toBeNull();
    expect(formatDayShort("x", "en")).toBeNull();
    expect(formatTime(null, "en")).toBeNull();
    expect(formatTime("25:00", "en")).toBeNull();
    expect(formatTimeRange(null, null, "en")).toBeNull();
    expect(formatDayTime("bad", "en")).toBeNull();
    expect(formatRelative("bad", "en")).toBeNull();
  });
  it("writes relative time for recent dates only", () => {
    const now = new Date("2026-12-03T06:30:00Z");
    expect(formatRelative("2026-12-01T06:30:00Z", "en", now)).toBe("2 days ago");
    expect(formatRelative("2026-11-01T06:30:00Z", "en", now)).toBe("1 Nov");
  });
});

describe("review fixes", () => {
  it("an instant at 00:00:00 UTC is 05:30 India, not a calendar day", () => {
    expect(formatTime("2026-12-09T00:00:00Z")).toBe("05:30");
    expect(indiaDayOf("2026-12-09T00:00:00Z")).toBe("2026-12-09");
  });
  it("a zone-less datetime is read as UTC, like v2", () => {
    expect(toInstant("2026-12-09T10:00:00").toISOString()).toBe("2026-12-09T10:00:00.000Z");
  });
});
