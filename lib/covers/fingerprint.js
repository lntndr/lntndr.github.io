import { createHash } from "node:crypto";

// Keeps only the words, so formatting changes do not alter the fingerprint.
export function normalizeWords(title = "", markdown = "") {
  const text = `${title}\n${markdown}`
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .normalize("NFKC")
    .toLocaleLowerCase("it");
  return text.match(/[\p{L}\p{N}]+/gu)?.join(" ") ?? "";
}

export function fingerprint(title, markdown) {
  return createHash("sha256").update(normalizeWords(title, markdown)).digest("hex");
}

// Small seeded generator (sfc32), so the same fingerprint always draws the same pattern.
export function createRandom(hex) {
  let [a, b, c, d] = [0, 8, 16, 24].map((start) => parseInt(hex.slice(start, start + 8), 16) | 0);
  const next = () => {
    const result = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = ((c << 21) | (c >>> 11)) + result | 0;
    return (result >>> 0) / 4294967296;
  };
  for (let i = 0; i < 12; i++) next();
  return {
    next,
    float: (min, max) => min + next() * (max - min),
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (items) => items[Math.floor(next() * items.length)],
  };
}
