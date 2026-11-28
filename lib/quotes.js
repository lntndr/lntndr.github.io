// Quotations and other blocks of the post body, in the manner of Tufte CSS.
//
// - A blockquote whose last paragraph starts with a dash ("— Autore" or "-- Autore") gets an attribution.
//   HTML wants the attribution outside the quote, so it becomes
//   <figure class="quote"><blockquote>…</blockquote><figcaption>— Autore</figcaption></figure>.
// - A quotation that opens the post is its epigraph: the figure gets data-kind="epigraph".
// - Tables sit in a scrolling region, so a wide one scrolls on its own instead of widening the page.
//   The region is focusable and named, so it can be scrolled from the keyboard.
// - Code blocks are focusable for the same reason.

const DASH = /^\s*(?:—|--)\s*/;

const htmlBlock = (state, content) => {
  const token = new state.Token("html_block", "", 0);
  token.content = content;
  return token;
};

// Index of the blockquote_close that matches the blockquote_open at `start`.
const closingIndex = (tokens, start) => {
  let depth = 0;
  for (let i = start; i < tokens.length; i++) {
    if (tokens[i].type === "blockquote_open") depth++;
    else if (tokens[i].type === "blockquote_close" && --depth === 0) return i;
  }
  return -1;
};

export const quotes = (md) => {
  md.core.ruler.push("quote_attribution", (state) => {
    const tokens = state.tokens;
    for (let open = 0; open < tokens.length; open++) {
      if (tokens[open].type !== "blockquote_open" || tokens[open].level !== 0) continue;
      const close = closingIndex(tokens, open);
      // The attribution is the last paragraph directly inside the quote: paragraph_open, inline, paragraph_close.
      const [pOpen, inline, pClose] = tokens.slice(close - 3, close);
      const text = inline?.children?.[0];
      if (
        pOpen?.type !== "paragraph_open" || pOpen.level !== 1 || pClose?.type !== "paragraph_close" ||
        text?.type !== "text" || !DASH.test(text.content) || close - 3 === open + 1
      ) continue;

      text.content = `— ${text.content.replace(DASH, "")}`;
      const epigraph = tokens.slice(0, open).every((t) => t.type === "html_block" && !t.content.trim());
      const caption = [htmlBlock(state, "<figcaption>"), inline, htmlBlock(state, "</figcaption>\n</figure>\n")];
      tokens.splice(close - 3, 4, tokens[close], ...caption);
      tokens.splice(open, 0, htmlBlock(state, `<figure class="quote"${epigraph ? ' data-kind="epigraph"' : ""}>\n`));
      open = close + 1;
    }
  });

  const rules = md.renderer.rules;
  let tables = 0;
  md.core.ruler.push("count_tables", () => { tables = 0; });
  rules.table_open = () => `<div class="table-scroll" role="region" tabindex="0" aria-label="Tabella ${++tables}">\n<table>\n`;
  rules.table_close = () => "</table>\n</div>\n";

  const fence = rules.fence;
  rules.fence = (tokens, idx, options, env, slf) =>
    fence(tokens, idx, options, env, slf).replace(/^<pre>/, '<pre tabindex="0">');
};
