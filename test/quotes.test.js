import assert from "node:assert/strict";
import { test } from "node:test";
import markdownIt from "markdown-it";
import { quotes } from "../lib/quotes.js";

const render = (source) => markdownIt().use(quotes).render(source);

test("a closing dash line becomes the attribution outside the quote", () => {
  const html = render("Testo prima.\n\n> Una frase.\n>\n> — Qualcuno, *Un libro*\n");
  assert.match(html, /<figure class="quote">\n<blockquote>\n<p>Una frase\.<\/p>\n<\/blockquote>\n<figcaption>— Qualcuno, <em>Un libro<\/em><\/figcaption>\n<\/figure>/);
});

test("two hyphens work as the dash", () => {
  assert.match(render("Testo.\n\n> Frase.\n>\n> -- Autore\n"), /<figcaption>— Autore<\/figcaption>/);
});

test("a quotation that opens the post is an epigraph", () => {
  assert.match(render("> Frase.\n>\n> — Autore\n\nTesto.\n"), /<figure class="quote" data-kind="epigraph">/);
});

test("a quotation without attribution is left alone", () => {
  assert.equal(render("> Solo una frase.\n"), "<blockquote>\n<p>Solo una frase.</p>\n</blockquote>\n");
});

test("a quotation that is only a dash line is left alone", () => {
  assert.doesNotMatch(render("> — Solo questo\n"), /figure/);
});

test("tables scroll in a named, focusable region", () => {
  const html = render("| a | b |\n|---|---|\n| 1 | 2 |\n\n| c |\n|---|\n| 3 |\n");
  assert.match(html, /<div class="table-scroll" role="region" tabindex="0" aria-label="Tabella 1">\n<table>/);
  assert.match(html, /aria-label="Tabella 2"/);
});

test("code blocks can take keyboard focus", () => {
  assert.match(render("```\ncodice\n```\n"), /^<pre tabindex="0"><code>codice/);
});
