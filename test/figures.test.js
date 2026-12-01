import assert from "node:assert/strict";
import { test } from "node:test";
import markdownIt from "markdown-it";
import { figures } from "../lib/figures.js";

const render = (source) => markdownIt().use(figures).render(source);

test("an image with a title becomes a figure with the title as caption", () => {
  assert.equal(
    render('![Colline al tramonto](colline.svg "Le colline <di> casa")\n'),
    '<figure class="figure">\n<figcaption>Le colline &lt;di&gt; casa</figcaption>\n<img src="colline.svg" alt="Colline al tramonto">\n</figure>\n',
  );
});

test("a caption gets typographic apostrophes", () => {
  assert.match(render('![Colline](colline.svg "All\'altezza dell\'immagine")\n'), /<figcaption>All’altezza dell’immagine<\/figcaption>/);
});

test("an image without a title stays a plain image", () => {
  assert.equal(render("![Colline](colline.svg)\n"), '<p><img src="colline.svg" alt="Colline"></p>\n');
});

test("an image inside a sentence is left in the sentence", () => {
  assert.match(render('Testo ![icona](i.svg "titolo") testo.\n'), /^<p>Testo <img src="i.svg" alt="icona" title="titolo"> testo\.<\/p>/);
});
