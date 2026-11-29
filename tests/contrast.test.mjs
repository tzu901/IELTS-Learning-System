import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const source = path => readFileSync(new URL(path, import.meta.url), "utf8");
// Page text can sit on the light band at the top of the page, so each aurora stop counts as a background.
const aurora = ["aurora-1", "aurora-2", "aurora-3", "aurora-4"];
const textPairs = [
  ["ink", "bg", "surface", "surface-tint", "caution-bg", "danger-bg", "success-bg", ...aurora],
  ["ink-muted", "bg", "surface", "surface-tint", "surface-hover", ...aurora],
  ["ink-accent", "surface", "surface-tint"],
  ["link", "bg", "surface", "surface-tint", ...aurora],
  ["on-accent", "accent", "accent-hover"],
  ["on-highlight", "highlight", "highlight-hover"],
  ["success-ink", "success-bg"],
  ["danger-ink", "danger-bg", "surface"],
];
// --ink-display is only used at 2.75rem and above (WCAG large text).
const largeTextPairs = [
  ["ink-display", "bg", "surface", ...aurora],
];
const boundaryPairs = [
  ["line-control", "bg", "surface", "surface-tint", "surface-hover", "caution-bg", "success-bg", "danger-bg", "track"],
  ["data", "track", "surface-tint"],
  ["target", "track", "surface-tint"],
  ["focus", "bg", "surface", "surface-tint", "surface-hover", "caution-bg", "success-bg", "danger-bg", ...aurora],
  ["accent", "bg", "surface", ...aurora],
];

function luminance(hex) {
  const [red, green, blue] = hex.slice(1).match(/../g).map(channel => {
    const value = parseInt(channel, 16) / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return .2126 * red + .7152 * green + .0722 * blue;
}

test("light and dark tokens meet WCAG color contrast thresholds", () => {
  const roots = [...source("../src/styles/tokens.css").matchAll(/:root(?:\[data-theme="dark"\])?\s*\{([^}]*)\}/g)];
  assert.equal(roots.length, 2, "expected one light root and one dark root");
  const palettes = roots.map(([, block]) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[\da-f]{6});/gi)].map(([, key, hex]) => [key, luminance(hex)])));
  const failures = [];
  for (const [index, theme] of ["light", "dark"].entries()) {
    const tokens = {...palettes[0], ...palettes[index]};
    for (const [minimum, pairs] of [[4.5, textPairs], [3, largeTextPairs], [3, boundaryPairs]]) {
      for (const [foreground, ...backgrounds] of pairs) {
        for (const background of backgrounds) {
          const fg = tokens[foreground];
          const bg = tokens[background];
          assert(Number.isFinite(fg) && Number.isFinite(bg), `${theme}: missing ${foreground} or ${background}`);
          const ratio = (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05);
          if (ratio < minimum) failures.push(`${theme}: ${foreground} on ${background} is ${ratio.toFixed(2)}:1, needs ${minimum}:1`);
        }
      }
    }
  }
  assert.equal(failures.length, 0, failures.join("\n"));
});

test("stylesheets reference the shared palette", () => {
  const src = fileURLToPath(new URL("../src/", import.meta.url));
  const stylesheets = readdirSync(src, {recursive: true})
    .filter(path => path.endsWith(".css") && path !== join("styles", "tokens.css"))
    .map(path => join(src, path));
  stylesheets.push(fileURLToPath(new URL("../src/legacy/practice.css", import.meta.url)));
  for (const path of stylesheets) {
    assert.doesNotMatch(readFileSync(path, "utf8"), /#[\da-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklab|oklch)\(/i, path);
  }
});
