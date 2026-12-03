import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { coursePhotoFor, COURSE_PHOTO_COUNT } from "./course-photos";

describe("course fallback photos", () => {
  it("is stable for the same course", () => {
    const a = coursePhotoFor({ category: "Compliance", seed: "abc" });
    expect(coursePhotoFor({ category: "Compliance", seed: "abc" })).toBe(a);
  });
  it("points at a real file in public/course-art", () => {
    for (const seed of ["a", "b", "c", 1, 2, 3]) {
      for (const category of ["Compliance", "Technical", "Leadership", undefined, "Unknown"]) {
        const src = coursePhotoFor({ category, seed });
        expect(src).toMatch(/^\/course-art\/.+\.jpg$/);
        expect(existsSync(join(process.cwd(), "public", src))).toBe(true);
      }
    }
  });
  it("ships the whole set", () => {
    expect(COURSE_PHOTO_COUNT).toBeGreaterThanOrEqual(21);
  });
});
