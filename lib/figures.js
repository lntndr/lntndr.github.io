// An image alone in its paragraph, with a title, becomes a figure whose caption is the title:
//   ![testo alternativo](foto.jpg "La didascalia")
//   → <figure class="figure"><figcaption>La didascalia</figcaption><img src="foto.jpg" alt="testo alternativo"></figure>
// The caption comes first so that, on wide screens, it can float into the margin level with the top of the image;
// on narrow screens the CSS moves it under the image. The title attribute is dropped: it would repeat the caption.
// The title skips the typographer, so its apostrophes are curled here.

import { smartApostrophes } from "./typography.js";

const htmlBlock = (state, content) => {
  const token = new state.Token("html_block", "", 0);
  token.content = content;
  return token;
};

export const figures = (md) => {
  md.core.ruler.push("figures", (state) => {
    const tokens = state.tokens;
    for (let i = 0; i < tokens.length - 2; i++) {
      const [open, inline, close] = tokens.slice(i, i + 3);
      if (open.type !== "paragraph_open" || close.type !== "paragraph_close" || inline.type !== "inline") continue;
      const parts = inline.children.filter((t) => !(t.type === "text" && !t.content.trim()));
      const image = parts.length === 1 && parts[0].type === "image" ? parts[0] : null;
      const caption = image?.attrGet("title");
      if (!caption) continue;

      image.attrs = image.attrs.filter(([name]) => name !== "title");
      tokens.splice(i, 3,
        htmlBlock(state, `<figure class="figure">\n<figcaption>${md.utils.escapeHtml(smartApostrophes(caption))}</figcaption>\n`),
        inline,
        htmlBlock(state, "\n</figure>\n"),
      );
      i += 2;
    }
  });
};
