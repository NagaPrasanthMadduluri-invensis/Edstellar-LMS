/**
 * Which e-learning standard a library package follows (server 0091): SCORM
 * 1.2 or 2004, or an xAPI package, Tin Can (tincan.xml) or cmi5 (cmi5.xml).
 * The names are the standards' own, so they are not translated.
 */

export const XAPI_STANDARDS = new Set(["tincan", "cmi5"]);

/** True for a Tin Can or cmi5 package, which launches against Spectra's LRS instead of the SCORM API. */
export function isXapiPackage(pkg) {
  return XAPI_STANDARDS.has(pkg?.standard);
}

/** The same test on a bare standard value, e.g. a lesson's `package_standard`. */
export function isXapiStandard(standard) {
  return XAPI_STANDARDS.has(standard);
}

/** The badge text for a package: "SCORM 1.2", "SCORM 2004", "xAPI (Tin Can)" or "cmi5". */
export function standardLabel(pkg) {
  if (pkg?.standard === "tincan") return "xAPI (Tin Can)";
  if (pkg?.standard === "cmi5") return "cmi5";
  return pkg?.version === "2004" ? "SCORM 2004" : "SCORM 1.2";
}

/** The LRS base URL launched content calls: the public API origin plus /api/xapi/. */
export function lrsEndpoint(serverUrl) {
  return `${String(serverUrl || "").replace(/\/+$/, "")}/api/xapi/`;
}
