import { describe, expect, it } from "vitest";

import en from "../messages/en/adminOrg.json";
import {
  SERVICE_FORMS, SERVICE_GROUPS, catalogueKey,
} from "./edstellar-services";

/** Every display string the catalogue holds, the way the page looks them up. */
function catalogueStrings() {
  const out = new Set();
  const walk = (value, key) => {
    if (typeof value === "string") {
      if (!["id", "type", "key", "tone", "icon", "formKey"].includes(key)) out.add(value);
    } else if (Array.isArray(value)) {
      value.forEach((v) => walk(v, key));
    } else if (value && typeof value === "object") {
      Object.entries(value).forEach(([k, v]) => walk(v, k));
    }
  };
  walk(SERVICE_GROUPS);
  walk(SERVICE_FORMS);
  return [...out];
}

describe("catalogueKey", () => {
  it("is stable and readable", () => {
    expect(catalogueKey("Training Needs Analysis (TNA)")).toBe(catalogueKey("Training Needs Analysis (TNA)"));
    expect(catalogueKey("Training Needs Analysis (TNA)")).toMatch(/^trainingNeedsAnalysisTna_[a-z0-9]+$/);
  });

  it("gives every catalogue string its own key", () => {
    const strings = catalogueStrings();
    const keys = new Set(strings.map(catalogueKey));
    expect(keys.size).toBe(strings.length);
  });

  it("has an English message for every catalogue string", () => {
    const messages = en.adminOrg.catalogue;
    const missing = catalogueStrings().filter((s) => !(catalogueKey(s) in messages));
    expect(missing).toEqual([]);
  });
});
