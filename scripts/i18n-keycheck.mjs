/**
 * Static check that every translation key the code asks for exists in the
 * English messages (specs/i18n.md). For each file it maps `const x =
 * useTranslations("ns")` / `await getTranslations("ns")` to its namespace, then
 * checks x("literal") as a full key and x(`prefix.${...}`) as an existing
 * object. Prints misses; exits 1 if any.
 */
import fs from "node:fs";
import path from "node:path";
import { MESSAGE_FILES } from "../i18n/namespaces.js";
import { parse } from "@formatjs/icu-messageformat-parser";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const en = Object.assign({}, ...MESSAGE_FILES.map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, "messages/en", `${f}.json`), "utf8"))));
const get = (p) => p.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), en);

/** Argument and tag names a message needs (plural `#` and literals excluded). */
function needs(text) {
  const out = new Set();
  const walk = (nodes) => { for (const n of nodes) {
    if (n.type === 8) { out.add(n.value); walk(n.children); continue; }       // tag
    if (n.type !== 0 && n.type !== 7 && typeof n.value === "string") out.add(n.value);
    if (n.options) for (const o of Object.values(n.options)) walk(o.value);
  } };
  try { walk(parse(String(text))); } catch { return null; }
  return out;
}

/** Top-level keys of the object literal starting at src[i] === "{", or null if not a literal. */
function literalKeys(src, i) {
  if (src[i] !== "{") return null;
  let depth = 0, j = i, keys = [], token = "", spread = false;
  for (; j < src.length; j++) {
    const c = src[j];
    if (c === "{" || c === "(" || c === "[") { depth++; if (depth === 1 && c === "{") { token = ""; continue; } }
    if (c === "}" || c === ")" || c === "]") { depth--; if (depth === 0) break; }
    if (depth === 1) {
      if (c === "," ) { const k = token.trim(); if (k.startsWith("...")) spread = true; else if (/^[\w$]+$/.test(k)) keys.push(k); token = ""; continue; }
      if (c === ":") { const k = token.trim().replace(/^["']|["']$/g, ""); if (/^[\w$]+$/.test(k)) keys.push(k); token = "\u0000"; continue; }
      if (token !== "\u0000") token += c;
    }
  }
  const last = token.trim(); if (last && last !== "\u0000") { if (last.startsWith("...")) spread = true; else if (/^[\w$]+$/.test(last)) keys.push(last); }
  return spread ? null : new Set(keys);
}

const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
  const p = path.join(d, e.name);
  if (e.isDirectory()) { if (!["node_modules", ".next", ".next-e2e", "e2e", "test-results"].includes(e.name)) walk(p); }
  else if (/\.(jsx?|mjs)$/.test(e.name) && !/\.test\./.test(e.name)) files.push(p);
} };
["app", "components", "lib", "hooks"].forEach((d) => walk(path.join(ROOT, d)));

let misses = 0;
for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  const binds = [...src.matchAll(/(?:const|let)\s+(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*(?:\{\s*(?:locale:[^,}]*,\s*)?namespace:\s*)?["'`]([\w.]+)["'`]/g)]
    .map((m) => ({ name: m[1], ns: m[2], at: m.index }));
  // A use belongs to the nearest binding of that name above it (one file can
  // hold several components, each with its own `t`).
  const nsAt = (name, pos) => binds.filter((b) => b.name === name && b.at < pos).at(-1)?.ns;
  for (const name of new Set(binds.map((b) => b.name))) {
    const re = new RegExp(`(?<![\\w.])${name}(\\.rich|\\.markup|\\.raw|\\.has)?\\(\\s*(["'\`])([^"'\`$]*)(\\$\\{)?`, "g");
    for (const m of src.matchAll(re)) {
      const [, method, q, lit, dyn] = m;
      if (method === ".has") continue;
      const ns = nsAt(name, m.index);
      if (!ns) continue;
      if (dyn) {
        const prefix = lit.replace(/\.$/, "");
        const full = prefix ? `${ns}.${prefix}` : ns;
        if (typeof get(full) !== "object") { misses++; console.log(`${path.relative(ROOT, f)}: dynamic prefix ${full}.* missing`); }
      } else if (lit) {
        const full = `${ns}.${lit}`;
        const msg = get(full);
        if (typeof msg !== "string") { misses++; console.log(`${path.relative(ROOT, f)}: ${full} missing`); continue; }
        // Placeholders the message needs vs values passed (literal objects only).
        const want = needs(msg);
        let k = m.index + m[0].length;
        while (src[k] && src[k] !== q) k++;
        k++;
        while (/\s/.test(src[k] ?? "")) k++;
        if (src[k] === ",") { k++; while (/\s/.test(src[k] ?? "")) k++; }
        const given = src[k] === ")" ? new Set() : literalKeys(src, k);
        if (want && given) {
          const lacking = [...want].filter((w) => !given.has(w));
          if (lacking.length) { misses++; console.log(`${path.relative(ROOT, f)}: ${full} needs {${lacking.join(", ")}}`); }
        }
      }
    }
  }
}
console.log(`${files.length} files scanned, ${misses} missing`);
process.exit(misses ? 1 : 0);
