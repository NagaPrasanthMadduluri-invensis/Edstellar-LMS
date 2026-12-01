import { parse } from "@formatjs/icu-messageformat-parser";

/**
 * The argument names an ICU message uses, sorted, read by the real ICU parser
 * so text inside plural/select arms ("{# Comments}") is not mistaken for a
 * placeholder. A message that does not parse returns ["<invalid>"], which the
 * parity test reports as a mismatch.
 */
export function placeholders(text) {
  let ast;
  try {
    ast = parse(String(text), { ignoreTag: true });
  } catch {
    return ["<invalid>"];
  }
  const names = new Set();
  const walk = (nodes) => {
    for (const node of nodes) {
      if (node.value && typeof node.value === "string" && node.type !== 0) names.add(node.value);
      if (node.options) for (const opt of Object.values(node.options)) walk(opt.value);
      if (Array.isArray(node.children)) walk(node.children);
    }
  };
  walk(ast);
  return [...names].sort();
}
