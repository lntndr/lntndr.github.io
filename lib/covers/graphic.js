import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, relative, resolve, sep } from "node:path";
import { readableText } from "./contrast.js";

const escapeAttribute = (value) =>
  String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Prepares a local SVG for inlining: it inherits the tile color and keeps its ids private.
export function inlineSvg(source, { alt = "", scope }) {
  const clean = source
    .replace(/<\?xml[\s\S]*?\?>/g, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();
  if (/<script\b|<foreignObject\b|\son\w+\s*=|javascript:/i.test(clean)) {
    throw new Error("L'SVG contiene script o contenuti attivi.");
  }
  const root = clean.match(/^<svg\b[^>]*>/i);
  if (!root) throw new Error("Il file non inizia con un elemento svg.");
  if (!/\bviewBox\s*=/.test(root[0])) throw new Error("L'SVG deve avere un viewBox.");

  const attributes = root[0]
    .replace(/^<svg\b/i, "")
    .replace(/\/?>$/, "")
    .replace(/\s(?:width|height|class|id|role|aria-[\w-]+|xmlns(?::\w+)?)\s*=\s*(?:"[^"]*"|'[^']*')/g, "")
    .trim();
  const access = alt ? `role="img" aria-label="${escapeAttribute(alt)}"` : 'aria-hidden="true"';
  let body = clean.slice(root[0].length).replace(/xlink:href=/g, "href=");
  for (const [, id] of body.matchAll(/\sid\s*=\s*["']([^"']+)["']/g)) {
    const safe = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    body = body
      .replace(new RegExp(`(\\sid\\s*=\\s*["'])${safe}(["'])`, "g"), `$1${scope}-${id}$2`)
      .replace(new RegExp(`(href\\s*=\\s*["']#)${safe}(["'])`, "g"), `$1${scope}-${id}$2`)
      .replace(new RegExp(`url\\(#${safe}\\)`, "g"), `url(#${scope}-${id})`);
  }
  return `<svg class="cover__graphic" ${attributes} ${access}>${body}`;
}

// Finds an image in a media folder of the site, or stops the build with a clear message.
export function mediaFile(value, inputPath, title, sourceRoot = "src") {
  const where = `Copertina di "${title}"`;
  const file = resolve(dirname(inputPath), value);
  const fromRoot = relative(resolve(sourceRoot), file);
  const parts = fromRoot.split(sep);
  if (parts[0] === ".." || !parts.slice(0, -1).includes("media")) {
    throw new Error(`${where}: l'immagine deve stare in una cartella media dentro ${sourceRoot}.`);
  }
  if (!existsSync(file)) throw new Error(`${where}: file non trovato, ${value}.`);
  return { file, parts, fromRoot };
}

// Resolves a post's graphic cover: its color, readable text color and markup.
export function graphicCover(data, inputPath, sourceRoot = "src") {
  const where = `Copertina di "${data.title}"`;
  if (!data.color) throw new Error(`${where}: la grafica richiede un colore (color).`);
  let text;
  try {
    text = readableText(data.color);
  } catch (error) {
    throw new Error(`${where}: ${error.message}`);
  }
  const { file, parts, fromRoot } = mediaFile(data.graphic, inputPath, data.title, sourceRoot);

  const extension = extname(file).toLowerCase();
  let html;
  if (extension === ".svg") {
    const scope = `g${createHash("sha256").update(`${fromRoot}\n${data.title}`).digest("hex").slice(0, 8)}`;
    try {
      html = inlineSvg(readFileSync(file, "utf8"), { alt: data.alt, scope });
    } catch (error) {
      throw new Error(`${where}: ${error.message}`);
    }
  } else if (extension === ".webp") {
    html = `<img class="cover__graphic" src="/${parts.join("/")}" alt="${escapeAttribute(data.alt ?? "")}" loading="lazy" decoding="async">`;
  } else {
    throw new Error(`${where}: formato non supportato, usa .svg o .webp.`);
  }
  return { html, background: data.color, text };
}
