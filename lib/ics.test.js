import { describe, expect, it } from "vitest";

import { buildIcs, escapeText, foldLine, icsFileName, istToUtcStamp, sessionEvents } from "./ics";

const NOW = new Date(Date.UTC(2026, 11, 1, 9, 0, 0));

function unfold(text) {
  return text.replace(/\r\n /g, "");
}

describe("istToUtcStamp", () => {
  it("converts IST to UTC (UTC+05:30, no daylight saving)", () => {
    expect(istToUtcStamp("2026-12-03", "10:00")).toBe("20261203T043000Z");
    expect(istToUtcStamp("2026-12-03", "18:15")).toBe("20261203T124500Z");
  });

  it("rolls back to the previous day before 05:30 IST", () => {
    expect(istToUtcStamp("2026-12-03", "02:00")).toBe("20261202T203000Z");
  });
});

describe("escapeText and foldLine", () => {
  it("escapes the characters RFC 5545 reserves", () => {
    expect(escapeText("a;b,c\\d\ne")).toBe("a\\;b\\,c\\\\d\\ne");
  });

  it("folds long lines at 75 octets without splitting a character", () => {
    const line = "DESCRIPTION:" + "é".repeat(80);
    const folded = foldLine(line);
    const enc = new TextEncoder();
    for (const part of folded.split("\r\n")) expect(enc.encode(part).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });
});

describe("sessionEvents", () => {
  const unbatched = {
    id: 7, public_id: "abc", title: "Negotiation, the basics", description: "Bring a case",
    trainer: "Ravi M.", venue_url: "https://meet.example.test/neg", status: "upcoming",
    date: "2026-12-03", end_date: "2026-12-03", start_time: "10:00", end_time: "12:30",
  };

  it("makes one event for a single-date session, with the join link", () => {
    const [ev, ...rest] = sessionEvents(unbatched);
    expect(rest).toEqual([]);
    expect(ev).toMatchObject({ date: "2026-12-03", start: "10:00", end: "12:30", url: "https://meet.example.test/neg", cancelled: false });
    expect(ev.uid).toBe("session-abc-s-2026-12-03@spectra-lms.edstellar.com");
    expect(ev.description).toContain("Join: https://meet.example.test/neg");
  });

  const batched = {
    id: 9, public_id: "xyz", title: "Leadership bootcamp", venue_url: "Room 4", status: "upcoming",
    my_batch_ids: [2],
    schedule: [
      { id: 11, date: "2026-12-08", change: null },
      { id: 12, date: "2026-12-09", change: "postponed" },
    ],
    sittings: [
      { batch_id: 1, name: "Batch 1 · Morning", dates: ["2026-12-08"], start_time: "09:00", end_time: "11:00", status: "scheduled" },
      { batch_id: 2, name: "Batch 2 · Afternoon", dates: ["2026-12-08"], start_time: "14:00", end_time: "16:00", status: "scheduled" },
      { batch_id: 2, name: "Batch 2 · Afternoon", dates: ["2026-12-09"], start_time: "14:00", end_time: "16:00", status: "scheduled" },
    ],
  };

  it("gives a learner only their own batch, one event per date", () => {
    const evs = sessionEvents(batched);
    expect(evs.map((e) => [e.date, e.start])).toEqual([["2026-12-08", "14:00"], ["2026-12-09", "14:00"]]);
    expect(evs[0].title).toBe("Leadership bootcamp (Batch 2 · Afternoon)");
    expect(evs[0].url).toBeNull(); // an in-person venue is a location, not a link
  });

  it("raises the sequence on a moved date so calendars replace the old time", () => {
    const evs = sessionEvents(batched);
    expect(evs.find((e) => e.date === "2026-12-09").sequence).toBe(1);
    expect(evs.find((e) => e.date === "2026-12-08").sequence).toBe(0);
  });

  it("gives a trainer every sitting", () => {
    expect(sessionEvents(batched, { mineOnly: false })).toHaveLength(3);
  });

  it("returns nothing when the learner has no batch yet, or dates are not set", () => {
    expect(sessionEvents({ ...batched, my_batch_ids: [] })).toEqual([]);
    expect(sessionEvents({ ...unbatched, date: null, end_date: null })).toEqual([]);
  });

  it("marks a cancelled session CANCELLED", () => {
    const [ev] = sessionEvents({ ...unbatched, status: "cancelled" });
    expect(ev.cancelled).toBe(true);
  });
});

describe("buildIcs", () => {
  it("writes a valid calendar with CRLF line endings, UTC times and a 30-minute reminder", () => {
    const text = buildIcs(sessionEvents({
      id: 7, title: "Negotiation, the basics", venue_url: "https://meet.example.test/neg", status: "upcoming",
      date: "2026-12-03", start_time: "10:00", end_time: "12:30",
    }), { calendarName: "Negotiation", now: NOW });
    expect(text.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(text).not.toMatch(/[^\r]\n/);
    const flat = unfold(text);
    expect(flat).toContain("DTSTART:20261203T043000Z");
    expect(flat).toContain("DTEND:20261203T070000Z");
    expect(flat).toContain("DTSTAMP:20261201T090000Z");
    expect(flat).toContain("SUMMARY:Negotiation\\, the basics");
    expect(flat).toContain("STATUS:CONFIRMED");
    expect(flat).toContain("TRIGGER:-PT30M");
  });

  it("uses an all-day event when a date has no time", () => {
    const flat = unfold(buildIcs([{ uid: "u1", title: "Day", date: "2026-12-31", start: null }], { now: NOW }));
    expect(flat).toContain("DTSTART;VALUE=DATE:20261231");
    expect(flat).toContain("DTEND;VALUE=DATE:20270101");
    expect(flat).not.toContain("VALARM");
  });

  it("cancels without a reminder", () => {
    const flat = unfold(buildIcs([{ uid: "u2", title: "Off", date: "2026-12-03", start: "10:00", end: "11:00", cancelled: true }], { now: NOW }));
    expect(flat).toContain("STATUS:CANCELLED");
    expect(flat).not.toContain("VALARM");
  });
});

describe("icsFileName", () => {
  it("makes a safe file name", () => {
    expect(icsFileName("Leadership Bootcamp: Batch 1 / Día 2")).toBe("leadership-bootcamp-batch-1-dia-2.ics");
    expect(icsFileName("")).toBe("session.ics");
  });
});
