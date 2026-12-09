import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Guard: every date the client shows is India time (lib/dates.js). Raw
 * browser-zone formatting or "today" must not creep back in. A Date method
 * that formats must name a `timeZone` in the same call; reading the browser's
 * hour or slicing a UTC ISO string as "today" is not allowed. Go through
 * lib/dates.js (formatDay, indiaDayOf, todayIndia, indiaParts, ...) instead.
 */

const root = path.resolve(__dirname, "..");
const DIRS = ["app", "components", "lib", "hooks", "i18n", "providers"];

// Files that may format without a zone, with the reason.
const ALLOW = new Set([
  "lib/dates.js", // the helper itself
  "components/ui/calendar.jsx", // the date picker's own grid (calendar days, local by design)
  "lib/tenant-account.js", // a number's toLocaleString, not a date
  "components/platform/organization-hris-sync.jsx", // owner 2026-12-09: HRIS sync left out of the India-time change
]);

const FORMAT_CALL = /\.(toLocaleDateString|toLocaleTimeString|toLocaleString)\(|new Intl\.DateTimeFormat\(/g;
const BANNED = [
  [/\bgetHours\(\)/, "getHours() reads the browser's zone; use indiaParts(...).hour"],
  [/new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)/, "a UTC day is not today; use todayIndia()"],
];

function files(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...files(full));
    else if (/\.(js|jsx|mjs)$/.test(entry.name) && !/\.test\.(js|jsx|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

/** The text of the call starting at `start`: up to its matching close paren. */
function callText(src, start) {
  let depth = 0;
  for (let i = src.indexOf("(", start); i < src.length; i += 1) {
    if (src[i] === "(") depth += 1;
    else if (src[i] === ")") {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  return src.slice(start);
}

describe("India time guard", () => {
  it("formats dates only with a named time zone, and never reads the browser's day", () => {
    const problems = [];
    for (const dir of DIRS) {
      const abs = path.join(root, dir);
      if (!fs.existsSync(abs)) continue;
      for (const file of files(abs)) {
        const rel = path.relative(root, file).split(path.sep).join("/");
        if (ALLOW.has(rel)) continue;
        const src = fs.readFileSync(file, "utf8");
        for (const m of src.matchAll(FORMAT_CALL)) {
          const call = callText(src, m.index);
          // A bare number format (`n.toLocaleString()`) has no arguments.
          if (/^\.toLocaleString\(\s*\)$/.test(call)) continue;
          if (!/timeZone/.test(call)) {
            const line = src.slice(0, m.index).split("\n").length;
            problems.push(`${rel}:${line} formats a date without timeZone`);
          }
        }
        for (const [re, why] of BANNED) {
          src.split("\n").forEach((text, i) => {
            if (re.test(text)) problems.push(`${rel}:${i + 1} ${why}`);
          });
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
