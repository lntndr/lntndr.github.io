import assert from "node:assert/strict";
import { test } from "node:test";
import markdownIt from "markdown-it";
import slugify from "@sindresorhus/slugify";
import { headingIds, sectionsFrom } from "../lib/sections.js";

const render = (source) => {
  const md = markdownIt();
  headingIds(md, (text) => slugify(text, { decamelize: false }));
  return md.render(source);
};

test("h2 headings get an id from their text", () => {
  assert.match(render("## Perché un archivio"), /<h2 id="perche-un-archivio">/);
});

test("repeated headings get a numbered id", () => {
  const html = render("## Note\n\n## Note\n");
  assert.match(html, /id="note"/);
  assert.match(html, /id="note-2"/);
});

test("other heading levels are left alone", () => {
  assert.doesNotMatch(render("### Dettaglio"), /id=/);
});

test("sections are read back in order, without inline markup", () => {
  const html = render("## Primo *titolo*\n\ntesto\n\n## Secondo `codice`\n");
  assert.deepEqual(sectionsFrom(html), [
    { id: "primo-titolo", text: "Primo titolo" },
    { id: "secondo-codice", text: "Secondo codice" },
  ]);
});
