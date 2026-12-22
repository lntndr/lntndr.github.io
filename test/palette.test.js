import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { contrast } from "../lib/covers/contrast.js";

// Reads the color tokens of site.css for each scheme, resolving var() references,
// so the pairs that axe cannot measure (rules, focus, tiles) are checked too.
const css = readFileSync(new URL("../src/static/css/site.css", import.meta.url), "utf8");
const declarations = (block) => Object.fromEntries([...block.matchAll(/(--color-[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));
const light = declarations(css.match(/@layer global \{\s*:root \{([^}]*)\}/)[1]);
const dark = { ...light, ...declarations(css.match(/@media \(prefers-color-scheme: dark\) \{\s*:root \{([^}]*)\}/)[1]) };
const hex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const channels = (color) => color.slice(1).match(/../g).map((h) => parseInt(h, 16));
// Resolves var() references and color-mix(in srgb, A N%, B), the two forms the tokens use.
const resolve = (tokens, value) => {
  const ref = value.match(/^var\((--[\w-]+)\)$/);
  if (ref) return resolve(tokens, tokens[ref[1]]);
  const mix = value.match(/^color-mix\(in srgb, (var\(--[\w-]+\)) (\d+)%, (var\(--[\w-]+\))\)$/);
  if (mix) {
    const [a, b] = [mix[1], mix[3]].map((v) => channels(resolve(tokens, v)));
    const t = Number(mix[2]) / 100;
    return hex(a.map((v, i) => v * t + b[i] * (1 - t)));
  }
  return value;
};
const SCHEMES = { light, dark };
const ratio = (tokens, a, b) => contrast(resolve(tokens, tokens[a]), resolve(tokens, tokens[b]));

for (const [scheme, tokens] of Object.entries(SCHEMES)) {
  test(`${scheme}: text on every ground and every cover tone reaches 4.5:1`, () => {
    const pairs = [
      ["--color-text", "--color-ground"], // page, selection
      ["--color-text", "--color-band"], // left band, cream tile
      ["--color-text", "--color-surface"], // code, paper tile, targeted note
      ["--color-on-tile-ink", "--color-tile-ink"], // ink tile
      ["--color-on-accent", "--color-accent"], // blue tile
    ];
    for (const [fg, bg] of pairs) assert.ok(ratio(tokens, fg, bg) >= 4.5, `${fg} on ${bg}: ${ratio(tokens, fg, bg).toFixed(2)}`);
  });

  // Every thin rule sits on the ground; the focus outline can also fall on the paper surface.
  test(`${scheme}: rules, the quote bar and the focus outline reach 3:1`, () => {
    assert.ok(ratio(tokens, "--color-rule", "--color-ground") >= 3, `rule: ${ratio(tokens, "--color-rule", "--color-ground").toFixed(2)}`);
    assert.ok(ratio(tokens, "--color-quote-bar", "--color-ground") >= 3, `quote bar: ${ratio(tokens, "--color-quote-bar", "--color-ground").toFixed(2)}`);
    for (const bg of ["--color-ground", "--color-surface"]) assert.ok(ratio(tokens, "--color-text", bg) >= 3, `focus on ${bg}`);
  });
}

// In light the blue is 2.74:1 on cream (the logo, which carries its name in the link); in dark it must reach 3:1.
test("dark: the blue accent reaches 3:1 on the ground", () => {
  assert.ok(ratio(dark, "--color-accent", "--color-ground") >= 3);
});

// Cream and paper tiles sit side by side in the mosaic: in dark they stay as far apart as in light.
test("dark: cream (band) and paper tiles stay as distinct as in light", () => {
  const apart = (tokens) => ratio(tokens, "--color-band", "--color-surface");
  assert.ok(apart(dark) >= apart(light) - 0.01, `${apart(dark).toFixed(2)} vs ${apart(light).toFixed(2)}`);
});

// At night the ink tile keeps a shade of its own, apart from the cream (band) and the paper tiles around it.
test("dark: the ink tile stands apart from the cream and the paper tiles", () => {
  assert.ok(ratio(dark, "--color-tile-ink", "--color-band") >= 1.5, "from the cream tile");
  assert.ok(ratio(dark, "--color-tile-ink", "--color-surface") >= 1.2, "from the paper tile");
});
