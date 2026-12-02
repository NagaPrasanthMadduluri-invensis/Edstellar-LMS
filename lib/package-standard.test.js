import { describe, expect, it } from "vitest";

import { isXapiPackage, isXapiStandard, lrsEndpoint, standardLabel } from "./package-standard";

describe("package standard", () => {
  it("labels each standard by its own name", () => {
    expect(standardLabel({ standard: "scorm", version: "1.2" })).toBe("SCORM 1.2");
    expect(standardLabel({ standard: "scorm", version: "2004" })).toBe("SCORM 2004");
    expect(standardLabel({ version: "2004" })).toBe("SCORM 2004");
    expect(standardLabel({ standard: "tincan", version: "2004" })).toBe("xAPI (Tin Can)");
    expect(standardLabel({ standard: "cmi5" })).toBe("cmi5");
  });
  it("knows which packages launch against the LRS", () => {
    expect(isXapiPackage({ standard: "tincan" })).toBe(true);
    expect(isXapiPackage({ standard: "cmi5" })).toBe(true);
    expect(isXapiPackage({ standard: "scorm" })).toBe(false);
    expect(isXapiPackage(null)).toBe(false);
  });
  it("reads a bare standard value, as lessons carry it", () => {
    expect(isXapiStandard("tincan")).toBe(true);
    expect(isXapiStandard("cmi5")).toBe(true);
    expect(isXapiStandard("scorm")).toBe(false);
    expect(isXapiStandard(null)).toBe(false);
  });
  it("builds the LRS endpoint from the public API origin", () => {
    expect(lrsEndpoint("https://api.example.com")).toBe("https://api.example.com/api/xapi/");
    expect(lrsEndpoint("https://api.example.com/")).toBe("https://api.example.com/api/xapi/");
  });
});
