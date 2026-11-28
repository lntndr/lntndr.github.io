// Section headings (h2) of a post: anchors in the Markdown and the list for the index.

const plainText = (inline) =>
  (inline.children ?? [])
    .filter((token) => token.type === "text" || token.type === "code_inline")
    .map((token) => token.content)
    .join("");

// markdown-it plugin: gives every h2 an id from its text, unique within the document.
export const headingIds = (md, slugify) => {
  md.core.ruler.push("heading_ids", (state) => {
    const used = new Map();
    state.tokens.forEach((token, index) => {
      if (token.type !== "heading_open" || token.tag !== "h2" || token.attrGet("id")) return;
      const base = slugify(plainText(state.tokens[index + 1])) || "sezione";
      const count = (used.get(base) ?? 0) + 1;
      used.set(base, count);
      token.attrSet("id", count === 1 ? base : `${base}-${count}`);
    });
  });
};

// Reads the h2 headings with an id back from the rendered HTML, in order.
export const sectionsFrom = (html = "") =>
  [...String(html).matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)].map(([, id, inner]) => ({
    id,
    text: inner.replace(/<[^>]*>/g, "").trim(),
  }));
