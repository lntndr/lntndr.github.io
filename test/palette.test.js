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
const resolve = (tokens, value) => {
  const ref = value.match(/^var\((--[\w-]+)\)$/);
  return ref ? resolve(tokens, tokens[ref[1]]) : value;
};
const SCHEMES = { light, dark };
const ratio = (tokens, a, b) => contrast(resolve(tokens, tokens[a]), resolve(tokens, tokens[b]));

for (const [scheme, tokens] of Object.entries(SCHEMES)) {
  test(`${scheme}: text on every ground and every cover tone reaches 4.5:1`, () => {
    const pairs = [
      ["--color-text", "--color-ground"], // body, cream tile, selection
      ["--color-text", "--color-surface"], // code, paper tile, targeted note
      ["--color-ground", "--color-text"], // ink tile
      ["--color-on-accent", "--color-accent"], // blue tile
    ];
    for (const [fg, bg] of pairs) assert.ok(ratio(tokens, fg, bg) >= 4.5, `${fg} on ${bg}: ${ratio(tokens, fg, bg).toFixed(2)}`);
  });

  test(`${scheme}: rules and the focus outline reach 3:1`, () => {
    for (const bg of ["--color-ground", "--color-surface"]) {
      assert.ok(ratio(tokens, "--color-rule", bg) >= 3, `rule on ${bg}`);
      assert.ok(ratio(tokens, "--color-text", bg) >= 3, `focus on ${bg}`);
    }
  });
}

// In light the blue is 2.74:1 on cream (the logo and the quote bar, both alongside other cues); in dark it must reach 3:1.
test("dark: the blue accent reaches 3:1 on the ground", () => {
  assert.ok(ratio(dark, "--color-accent", "--color-ground") >= 3);
});

// Cream and paper tiles sit side by side in the mosaic: in dark they stay as far apart as in light.
test("dark: ground and surface tiles stay as distinct as in light", () => {
  const apart = (tokens) => ratio(tokens, "--color-ground", "--color-surface");
  assert.ok(apart(dark) >= apart(light) - 0.01, `${apart(dark).toFixed(2)} vs ${apart(light).toFixed(2)}`);
});
