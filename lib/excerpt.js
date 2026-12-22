import { smartApostrophes } from "./typography.js";

const LIMIT = 160;

// Plain opening words of a Markdown text, cut at a word: the first paragraph or quotation, without marks, links or note numbers.
export function excerpt(markdown = "", limit = LIMIT) {
  const block = markdown
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .find((part) => part && !/^(#|!\[|:::|<|\||```|---|\[\^)/.test(part));
  if (!block) return "";
  const text = smartApostrophes(
    block
      .replace(/^>\s?/gm, "")
      .replace(/\[\^[^\]]+\]/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[*_`]/g, "")
      .replace(/\s+/g, " ")
      .trim(),
  );
  if (text.length <= limit) return text;
  return `${text.slice(0, limit).replace(/[\s,;:.]*\s\S*$/, "")}…`;
}
