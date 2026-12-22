import assert from "node:assert/strict";
import test from "node:test";
import { excerpt } from "../lib/excerpt.js";

test("the excerpt is the first paragraph, without marks, links or notes", () => {
  assert.equal(excerpt("## Titolo\n\nUn *testo* con un [link](https://example.com/a_b).[^1]\n\nAltro."), "Un testo con un link.");
  assert.equal(excerpt("> Una citazione\n> su due righe."), "Una citazione su due righe.");
});

test("a long excerpt is cut at a word", () => {
  const cut = excerpt("parola ".repeat(60));
  assert.ok(cut.length <= 161);
  assert.match(cut, /parola…$/);
});

test("a text without paragraphs has no excerpt", () => {
  assert.equal(excerpt("![Alt](/a.svg)"), "");
  assert.equal(excerpt(undefined), "");
});
