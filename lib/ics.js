/**
 * "Add to calendar": an iCalendar (.ics, RFC 5545) file for live sessions.
 *
 * One VEVENT per session date the person attends, so a multi-day session or a
 * day batch lands as separate entries at the right times. The file opens in
 * Outlook, Apple Calendar and Google Calendar (import), and re-importing the
 * same session updates the entries instead of duplicating them: each event's
 * UID is stable (session, batch, date) and SEQUENCE rises with the date's
 * change history.
 *
 * Times are stored without a zone and shown as IST across the product, so
 * they are converted from IST (UTC+05:30, no daylight saving) to UTC here.
 */
import { calendarEntries, isMyBatch, sittingsOf } from "@/lib/sittings";

const IST_OFFSET_MINUTES = 330;
const PRODID = "-//Edstellar//Spectra LMS//EN";
const UID_DOMAIN = "spectra-lms.edstellar.com";

/** RFC 5545 TEXT escaping: backslash, semicolon, comma and newlines. */
export function escapeText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Fold a content line at 75 octets (UTF-8), continuation lines start with a space. */
export function foldLine(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74; // the leading space counts on continuations
    if (bytes + n > limit) {
      parts.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += n;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const pad = (n) => String(n).padStart(2, "0");

/** "2026-12-03" + "10:00" (IST) -> "20261203T043000Z". */
export function istToUtcStamp(date, time) {
  const [y, m, d] = String(date).slice(0, 10).split("-").map(Number);
  const [hh, mm] = String(time).split(":").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d, hh || 0, mm || 0) - IST_OFFSET_MINUTES * 60000);
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00Z`;
}

function utcNowStamp(now = new Date()) {
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
}

function nextDay(date) {
  const [y, m, d] = String(date).slice(0, 10).split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + 1));
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}`;
}

/**
 * Calendar events for one session, as the given person attends it.
 * `mineOnly`: a learner sees only their own batch on each date (when the
 * session has batches); a trainer or admin passes false to get every sitting.
 */
export function sessionEvents(session, { mineOnly = true } = {}) {
  if (!session) return [];
  const batched = sittingsOf(session).some((s) => s.batch_id != null);
  const link = typeof session.venue_url === "string" && /^https?:\/\//.test(session.venue_url) ? session.venue_url : null;
  return calendarEntries([session])
    .filter((e) => !mineOnly || !batched || isMyBatch(session, e.sitting))
    .filter((e) => e.sitting.status !== "pending")
    .map((e) => {
      const changes = (session.schedule || []).find((d) => d.date === e.date);
      const batchName = e.sitting.batch_id != null && e.sitting.name && e.sitting.name !== session.title ? e.sitting.name : null;
      return {
        uid: `session-${session.public_id ?? session.id}-${e.sitting.batch_id ?? "s"}-${changes?.id ?? e.date}@${UID_DOMAIN}`,
        title: batchName ? `${session.title} (${batchName})` : session.title,
        date: e.date,
        start: e.sitting.start_time || null,
        end: e.sitting.end_time || null,
        location: session.venue_url || "",
        url: link,
        description: [session.description, session.trainer ? `Trainer: ${session.trainer}` : null, link ? `Join: ${link}` : null]
          .filter(Boolean).join("\n"),
        cancelled: e.sitting.status === "cancelled" || session.status === "cancelled",
        // Each move of a date bumps the sequence so calendars replace the old time.
        sequence: changes?.change ? 1 : 0,
      };
    });
}

/** The .ics text for a list of events. */
export function buildIcs(events, { calendarName = "Spectra LMS", now = new Date() } = {}) {
  const stamp = utcNowStamp(now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${PRODID}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(calendarName)}`,
  ];
  for (const ev of events) {
    lines.push("BEGIN:VEVENT", `UID:${ev.uid}`, `DTSTAMP:${stamp}`);
    if (ev.start) {
      lines.push(`DTSTART:${istToUtcStamp(ev.date, ev.start)}`);
      lines.push(`DTEND:${istToUtcStamp(ev.date, ev.end || ev.start)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${String(ev.date).slice(0, 10).replace(/-/g, "")}`);
      lines.push(`DTEND;VALUE=DATE:${nextDay(ev.date)}`);
    }
    lines.push(`SUMMARY:${escapeText(ev.title)}`);
    if (ev.location) lines.push(`LOCATION:${escapeText(ev.location)}`);
    if (ev.description) lines.push(`DESCRIPTION:${escapeText(ev.description)}`);
    if (ev.url) lines.push(`URL:${ev.url}`);
    lines.push(`SEQUENCE:${ev.sequence || 0}`);
    lines.push(`STATUS:${ev.cancelled ? "CANCELLED" : "CONFIRMED"}`);
    if (ev.start && !ev.cancelled) {
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeText(ev.title)}`, "TRIGGER:-PT30M", "END:VALARM");
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** A file name safe on every OS: "leadership-bootcamp.ics". */
export function icsFileName(title) {
  const base = String(title || "session").toLowerCase().normalize("NFKD")
    .replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return `${base || "session"}.ics`;
}

/** Save the file in the browser. */
export function downloadIcs(text, fileName) {
  const blob = new Blob([text], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
