import assert from "node:assert/strict";
import { test } from "node:test";
import markdownIt from "markdown-it";
import { sideNotes } from "../lib/notes.js";
import { sectionsFrom } from "../lib/sections.js";

const render = (source) => markdownIt().use(sideNotes).render(source);

const source = "Testo con nota[^a] e un'altra[^b].\n\nDi nuovo la prima[^a].\n\n[^a]: Una nota con *corsivo*.\n[^b]: Seconda nota.\n";

test("the reference links to the note at the end and back", () => {
  const html = render(source);
  assert.match(html, /<a class="note-ref__link" href="#nota-1" id="rif-1">1<\/a>/);
  assert.match(html, /<li id="nota-1">/);
  assert.match(html, /href="#rif-1">.*Torna al testo<\/span><\/a>/);
});

test("the side note sits after its first reference, hidden without CSS", () => {
  const html = render(source);
  assert.match(html, /<span class="sidenote" hidden>.*Nota <\/span>1<\/span> Una nota con <em>corsivo<\/em>\.<\/span>/);
  assert.equal(html.match(/class="sidenote"/g).length, 2);
});

test("a repeated reference gets its own id and back link, without a second side note", () => {
  const html = render(source);
  assert.match(html, /id="rif-1-2"/);
  assert.match(html, /href="#rif-1-2"><span aria-hidden="true">↩︎<sup>2<\/sup><\/span><span class="visually-hidden">Torna al richiamo 2 nel testo/);
});

test("the notes heading stays out of the section index", () => {
  assert.deepEqual(sectionsFrom(render(source)), []);
});

test("text without notes is unchanged", () => {
  assert.equal(render("Solo testo."), "<p>Solo testo.</p>\n");
});

test("an inline note gets a side note too", () => {
  const html = render("Testo.^[Nota scritta nel testo.]\n");
  assert.match(html, /<span class="sidenote" hidden>.*Nota scritta nel testo\.<\/span>/);
});

test("a long note is reported with its file, a short one is not", () => {
  const warnings = [];
  const md = markdownIt().use(sideNotes, { longNote: 20, warn: (message) => warnings.push(message) });
  md.render("Breve[^a] e lunga[^b].\n\n[^a]: Corta.\n[^b]: Questa nota supera i venti caratteri.\n", {
    page: { inputPath: "./src/blog/posts/prova.md" },
  });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /prova\.md: la nota 2 è lunga 37 caratteri \(oltre 20\)/);
});
