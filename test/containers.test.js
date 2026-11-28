import assert from "node:assert/strict";
import { test } from "node:test";
import markdownIt from "markdown-it";
import { containers } from "../lib/containers.js";
import { figures } from "../lib/figures.js";

const render = (source) => markdownIt().use(containers).use(figures).render(source);

test("a margin block becomes an aside", () => {
  assert.equal(render("::: margine\nUna nota *senza* numero.\n:::\n"), '<aside class="margin-note">\n<p>Una nota <em>senza</em> numero.</p>\n</aside>\n');
});

test("a wide block wraps its content", () => {
  assert.match(render('::: largo\n![Mappa](mappa.svg "Una mappa larga")\n:::\n'), /^<div class="wide">\n<figure class="figure">\n<figcaption>Una mappa larga<\/figcaption>/);
});

test("an unknown block name is left as text", () => {
  assert.equal(render("::: altro\nTesto.\n:::\n"), "<p>::: altro\nTesto.\n:::</p>\n");
});
