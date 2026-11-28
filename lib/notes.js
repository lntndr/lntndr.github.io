// Notes written as Markdown footnotes ([^1]), rendered twice:
// - a side note right after the reference, shown in the right margin on wide screens;
// - a numbered list at the end of the post, shown everywhere else.
// The side note and its plain number carry `hidden`, so feeds and reader views
// (which ignore the site CSS) show each note once, at the end. The CSS reveals them on wide screens.
import footnote from "markdown-it-footnote";

const refId = ({ id, subId }) => `rif-${id + 1}${subId > 0 ? `-${subId + 1}` : ""}`;

export const sideNotes = (md) => {
  md.use(footnote);

  // Keeps each note's inline tokens, so the reference can render the note beside itself.
  md.core.ruler.after("footnote_tail", "side_notes", (state) => {
    const notes = new Map();
    let current = null;
    for (const token of state.tokens) {
      if (token.type === "footnote_open") current = token.meta.id;
      else if (token.type === "footnote_close") current = null;
      else if (current !== null && token.type === "inline") {
        notes.set(current, [...(notes.get(current) ?? []), token]);
      }
    }
    state.env.sideNotes = notes;
  });

  const rules = md.renderer.rules;

  rules.footnote_ref = (tokens, idx, options, env, slf) => {
    const { meta } = tokens[idx];
    const n = meta.id + 1;
    let html =
      `<sup class="note-ref"><a class="note-ref__link" href="#nota-${n}" id="${refId(meta)}">${n}</a>` +
      `<span class="note-ref__num" aria-hidden="true" hidden>${n}</span></sup>`;
    // Inline notes (^[...]) carry no subId: they are always a first reference.
    if (!meta.subId) {
      const text = (env.sideNotes?.get(meta.id) ?? [])
        .map((inline) => slf.renderInline(inline.children, options, env))
        .join(" ");
      html +=
        `<span class="sidenote" hidden><span class="sidenote__num">` +
        `<span class="visually-hidden">Nota </span>${n}</span> ${text}</span>`;
    }
    return html;
  };

  rules.footnote_block_open = () =>
    '<section class="notes" aria-labelledby="note-titolo">\n' +
    '<h2 class="notes__title" id="note-titolo">Note</h2>\n<ol class="notes__list">\n';
  rules.footnote_block_close = () => "</ol>\n</section>\n";
  rules.footnote_open = (tokens, idx) => `<li id="nota-${tokens[idx].meta.id + 1}">`;
  rules.footnote_close = () => "</li>\n";
  // One way back per reference; from the second one on, the arrow carries its number.
  // The arrow is decorative: the link's name is the hidden text, so what is seen and heard match.
  rules.footnote_anchor = (tokens, idx) => {
    const { meta } = tokens[idx];
    const nth = meta.subId + 1;
    const said = nth === 1 ? "Torna al testo" : `Torna al richiamo ${nth} nel testo`;
    const mark = nth === 1 ? "" : `<sup>${nth}</sup>`;
    return (
      ` <a class="notes__back" href="#${refId(meta)}">` +
      `<span aria-hidden="true">↩︎${mark}</span><span class="visually-hidden">${said}</span></a>`
    );
  };
};
