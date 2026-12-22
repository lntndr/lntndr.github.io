import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Browser zoom narrows the window in CSS pixels, so a size tied to vw shrinks while the reader enlarges it (WCAG 1.4.4).
// Every fluid font size must reach twice its size at 300% zoom at the latest, on windows from 1024 to 2560 px.
const css = readFileSync(new URL("../src/static/css/site.css", import.meta.url), "utf8");
const sizes = [...css.matchAll(/font-size:\s*([^;]*vw[^;]*);/g)].map(([, value]) => value);

test("fluid font sizes have the form clamp(rem, rem + vw, rem)", () => {
  assert.ok(sizes.length > 0);
  for (const size of sizes) assert.match(size, /^clamp\([\d.]+rem, [\d.]+rem \+ [\d.]+vw, [\d.]+rem\)$/);
});

test("fluid font sizes double by 300% zoom", () => {
  for (const size of sizes) {
    const [min, base, slope, max] = size.match(/[\d.]+/g).map(Number);
    const at = (width) => Math.min(max * 16, Math.max(min * 16, base * 16 + (slope * width) / 100));
    for (let width = 1024; width <= 2560; width += 8) {
      const growth = (3 * at(width / 3)) / at(width);
      assert.ok(growth >= 2, `${size} a ${width}px: ${growth.toFixed(2)}x`);
    }
  }
});
