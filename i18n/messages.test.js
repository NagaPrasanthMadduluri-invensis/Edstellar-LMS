import { describe, expect, it } from "vitest";

import { LOCALES, matchAcceptLanguage, dirFor } from "./config";
import { flatten, withEnglishFallback } from "./messages";
import { placeholders } from "./message-tools";
import { navKey } from "../lib/nav-i18n";

import fs from "node:fs";
import path from "node:path";
import { MESSAGE_FILES } from "./namespaces";

const DIR = path.join(__dirname, "..", "messages");
const read = (locale, file) => JSON.parse(fs.readFileSync(path.join(DIR, locale, `${file}.json`), "utf8"));
const load = (locale) => Object.assign({}, ...MESSAGE_FILES.map((f) => read(locale, f)));

const ALL = Object.fromEntries(LOCALES.map((l) => [l, load(l)]));
const en = ALL.en;
const english = flatten(en);

describe("message files", () => {
  it("exist for every product language, one file per area, each owning its own key", () => {
    for (const locale of LOCALES) {
      const onDisk = fs.readdirSync(path.join(DIR, locale)).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")).sort();
      expect(onDisk).toEqual([...MESSAGE_FILES].sort());
      for (const file of MESSAGE_FILES) {
        const keys = Object.keys(read(locale, file));
        // auth.json owns "auth"; common.json owns "language" and "nav".
        if (file !== "common") expect(keys).toEqual([file]);
      }
    }
  });

  for (const locale of LOCALES.filter((l) => l !== "en")) {
    describe(locale, () => {
      const own = flatten(ALL[locale]);

      it("has every English key and no extra ones", () => {
        expect(Object.keys(own).filter((k) => !(k in english))).toEqual([]);
        expect(Object.keys(english).filter((k) => !(k in own))).toEqual([]);
      });

      it("keeps every {placeholder} English uses", () => {
        const wrong = Object.keys(english).filter(
          (k) => k in own && placeholders(own[k]).join() !== placeholders(english[k]).join(),
        );
        expect(wrong).toEqual([]);
      });

      it("has no empty strings", () => {
        expect(Object.entries(own).filter(([, v]) => !String(v).trim()).map(([k]) => k)).toEqual([]);
      });
    });
  }

  it("never uses an em dash in English copy (house rule)", () => {
    expect(Object.entries(english).filter(([, v]) => String(v).includes("—")).map(([k]) => k)).toEqual([]);
  });
});

describe("withEnglishFallback", () => {
  it("fills a missing or empty translation with English", () => {
    const merged = withEnglishFallback({ a: { b: "Hi", c: "Bye" } }, { a: { b: "Hola", c: "" } });
    expect(merged).toEqual({ a: { b: "Hola", c: "Bye" } });
  });
});

describe("matchAcceptLanguage", () => {
  it("picks the best supported language by quality", () => {
    expect(matchAcceptLanguage("de-DE,fr;q=0.8,en;q=0.5")).toBe("fr");
    expect(matchAcceptLanguage("pt-PT,pt;q=0.9")).toBe("pt-BR");
    expect(matchAcceptLanguage("ar-SA")).toBe("ar");
    expect(matchAcceptLanguage("de,ja")).toBeNull();
    expect(matchAcceptLanguage(null)).toBeNull();
  });

  it("marks only Arabic right-to-left", () => {
    expect(dirFor("ar")).toBe("rtl");
    expect(dirFor("fr")).toBe("ltr");
  });
});

describe("navKey", () => {
  it("turns an English sidebar label into its message key", () => {
    expect(navKey("Surveys & Feedback")).toBe("surveysFeedback");
    expect(navKey("AI Insights")).toBe("aiInsights");
    expect(navKey("My Learning Paths")).toBe("myLearningPaths");
  });

  it("has a message for every learner sidebar label", async () => {
    const { learnerNav } = await import("../lib/nav-config");
    const labels = learnerNav.sections.flatMap((s) =>
      s.link ? [s.link.title] : [s.label, ...s.items.map((i) => i.title)],
    ).concat(learnerNav.footer.map((f) => f.title)).filter(Boolean);
    expect(labels.filter((l) => !(navKey(l) in en.nav))).toEqual([]);
  });
});

describe("code uses only keys that exist", () => {
  it("every t(...) key and dynamic prefix in the app is in the English messages", async () => {
    const { spawnSync } = await import("node:child_process");
    const r = spawnSync(process.execPath, [path.join(__dirname, "..", "scripts", "i18n-keycheck.mjs")], { encoding: "utf8" });
    expect(r.stdout.split("\n").filter((l) => l.includes("missing") && !l.includes("files scanned"))).toEqual([]);
    expect(r.status).toBe(0);
  });
});
