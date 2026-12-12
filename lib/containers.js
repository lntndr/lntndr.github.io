// Fenced blocks for the margin column, after Tufte CSS:
//
//   ::: margine                      ::: largo
//   A note without a number,         A figure, table or code block
//   or a small figure.               as wide as the column and the margin.
//   :::                              :::
//
// "margine" becomes <aside class="margin-note">: on wide screens it sits in the margin column beside the paragraph
// that follows it; narrower, it is a small aside in the text. "largo" becomes <div class="wide">.
// "scheda" becomes <aside class="scheda">: a heading and a short text about the project, set apart between two rules.
import container from "markdown-it-container";

const block = (name, open, close) => [
  container,
  name,
  { render: (tokens, idx) => (tokens[idx].nesting === 1 ? `${open}\n` : `${close}\n`) },
];

export const containers = (md) => {
  md.use(...block("margine", '<aside class="margin-note">', "</aside>"));
  md.use(...block("largo", '<div class="wide">', "</div>"));
  md.use(...block("scheda", '<aside class="scheda">', "</aside>"));
};
