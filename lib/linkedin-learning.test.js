import { describe, expect, it } from "vitest";
import { LINKEDIN_LEARNING, applySource, sourceOf } from "./linkedin-learning";

const blank = { name_on_certificate: "", course_name: "", course_hours: "", authorized_body: "" };

describe("LinkedIn Learning preset", () => {
  it("fills the provider when LinkedIn Learning is picked", () => {
    expect(applySource(blank, "linkedin").authorized_body).toBe(LINKEDIN_LEARNING);
  });
  it("clears the provider it filled when the learner switches back", () => {
    expect(applySource(applySource(blank, "linkedin"), "elsewhere").authorized_body).toBe("");
  });
  it("keeps a provider the learner typed", () => {
    const typed = { ...blank, authorized_body: "Coursera" };
    expect(applySource(typed, "elsewhere").authorized_body).toBe("Coursera");
  });
  it("reads a hand-typed LinkedIn Learning as the preset", () => {
    expect(sourceOf({ ...blank, authorized_body: " linkedin learning " })).toBe("linkedin");
    expect(sourceOf({ ...blank, authorized_body: "Udemy" })).toBe("elsewhere");
  });
});
