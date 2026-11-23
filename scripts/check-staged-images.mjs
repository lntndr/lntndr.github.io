// Checks the staged version of every image, because that is what enters the public history.
import { execFileSync } from "node:child_process";
import { extname } from "node:path";

const IMAGES = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif", ".tif", ".tiff", ".heic", ".heif", ".gif"]);
const git = (...args) => execFileSync("git", args, { maxBuffer: 256 * 1024 * 1024 });

const staged = git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z")
  .toString()
  .split("\0")
  .filter((path) => path && IMAGES.has(extname(path).toLowerCase()));
if (!staged.length) process.exit(0);

let masterProblems;
try {
  ({ masterProblems } = await import("../lib/covers/photo.js"));
} catch (error) {
  console.error(`Controllo immagini non eseguito (${error.message}). Prova npm install. Commit bloccato.`);
  process.exit(1);
}

const failures = [];
for (const path of staged) {
  try {
    const problems = await masterProblems(git("show", `:${path}`));
    // The size limit applies to cover masters, personal metadata to every image.
    const relevant = path.split("/").includes("media") ? problems : problems.filter((item) => !item.startsWith("lato"));
    if (relevant.length) failures.push(`${path}: ${relevant.join(", ")}`);
  } catch (error) {
    failures.push(`${path}: non leggibile (${error.message})`);
  }
}
if (failures.length) {
  console.error(`Commit bloccato, immagini da ripulire con npm run photo:prepare:\n${failures.join("\n")}`);
  process.exit(1);
}
