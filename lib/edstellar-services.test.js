import { describe, expect, it } from "vitest";

import en from "../messages/en/adminOrg.json";
import {
  CLOSED_STATUSES, DELIVERY_MODES, PARTICIPANT_LEVELS, REQUEST_STATUSES,
  SERVICE_FORMS, SERVICE_GROUPS, TRAINING_DURATIONS, catalogueKey,
  isClosedStatus, selectableStatuses, statusOf,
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

describe("request statuses", () => {
  it("gives completed and declined their own chips", () => {
    expect(statusOf("completed").chip).toBe("chip-complete");
    expect(statusOf("declined").chip).toBe("chip-error");
    expect(statusOf("closed").chip).toBe("chip-idle");
  });

  it("treats completed, declined and legacy closed as closed", () => {
    expect(CLOSED_STATUSES).toEqual(["completed", "declined", "closed"]);
    for (const s of REQUEST_STATUSES) {
      expect(isClosedStatus(s.key)).toBe(CLOSED_STATUSES.includes(s.key));
    }
    expect(isClosedStatus("pending")).toBe(false);
  });

  it("offers closed only when it is the current value", () => {
    expect(selectableStatuses("pending").map((s) => s.key)).toEqual(
      ["pending", "in_discussion", "proposal_sent", "completed", "declined"]);
    expect(selectableStatuses("closed").map((s) => s.key)).toContain("closed");
  });

  it("has an English status label for every status", () => {
    const messages = en.adminOrg.services.status;
    for (const s of REQUEST_STATUSES) expect(messages[s.key]).toBe(s.label);
  });
});

describe("training detail labels", () => {
  it("cover every server enum value", () => {
    expect(Object.keys(PARTICIPANT_LEVELS)).toEqual(["new_hire", "experienced", "manager", "senior_leader"]);
    expect(Object.keys(DELIVERY_MODES)).toEqual(["onsite", "virtual", "hybrid"]);
    expect(Object.keys(TRAINING_DURATIONS)).toEqual(["half_day", "one_day", "two_days", "custom"]);
  });
});

describe("parseRequestParam", () => {
  it("accepts a positive whole number", async () => {
    const { parseRequestParam } = await import("./edstellar-services");
    expect(parseRequestParam("?request=42")).toBe(42);
  });
  it("ignores anything else", async () => {
    const { parseRequestParam } = await import("./edstellar-services");
    for (const q of ["", "?request=", "?request=0", "?request=-3", "?request=1.5", "?request=abc", "?request=1e3", "?request=9007199254740993"]) {
      expect(parseRequestParam(q)).toBeNull();
    }
  });
});
