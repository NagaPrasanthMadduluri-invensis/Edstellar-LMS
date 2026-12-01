/**
 * Every key English has, with the locale's text where it has one. A string
 * not yet translated therefore reads in English instead of breaking the page
 * or showing a key path; the parity test (`messages.test.js`) is what stops a
 * gap from shipping.
 */
export function withEnglishFallback(english, own) {
  if (own === english) return english;
  const out = {};
  for (const [key, value] of Object.entries(english)) {
    const mine = own?.[key];
    if (value && typeof value === "object") {
      out[key] = withEnglishFallback(value, mine && typeof mine === "object" ? mine : {});
    } else {
      out[key] = typeof mine === "string" && mine.length > 0 ? mine : value;
    }
  }
  return out;
}

/** Flatten nested messages to "a.b.c" -> text, for tests and tooling. */
export function flatten(messages, prefix = "") {
  const out = {};
  for (const [key, value] of Object.entries(messages)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object") Object.assign(out, flatten(value, path));
    else out[path] = value;
  }
  return out;
}

