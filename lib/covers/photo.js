import { readdirSync, existsSync } from "node:fs";
import { extname, join } from "node:path";
import Image, { generateHTML } from "@11ty/eleventy-img";
import sharp from "sharp";
import { mediaFile } from "./graphic.js";

export const LABEL_CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"];
export const MAX_MASTER_SIDE = 2600;
const MASTER_TYPES = new Set([".jpg", ".jpeg", ".png"]);
const RASTER_TYPES = new Set([...MASTER_TYPES, ".webp", ".avif"]);

// Reads and checks the photo settings of a post.
export function parsePhoto(data) {
  const where = `Copertina di "${data.title}"`;
  const photo = data.photo;
  if (!photo?.src) throw new Error(`${where}: la foto richiede un file (src).`);
  if (!String(photo.alt ?? "").trim()) throw new Error(`${where}: la foto richiede una descrizione (alt).`);
  const focus = photo.focus ?? "50% 50%";
  const match = String(focus).match(/^(\d{1,3})% (\d{1,3})%$/);
  if (!match || +match[1] > 100 || +match[2] > 100) {
    throw new Error(`${where}: il punto focale deve essere come 30% 60%.`);
  }
  const label = photo.label ?? "bottom-left";
  if (!LABEL_CORNERS.includes(label)) {
    throw new Error(`${where}: l'etichetta deve essere uno tra ${LABEL_CORNERS.join(", ")}.`);
  }
  if (!MASTER_TYPES.has(extname(photo.src).toLowerCase())) {
    throw new Error(`${where}: la foto deve essere JPEG o PNG.`);
  }
  return { src: photo.src, alt: photo.alt, focus, label };
}

// Lists what would leak or bloat the public repository if this file were committed.
export async function masterProblems(file) {
  const meta = await sharp(file).metadata();
  const problems = [];
  if (meta.exif) problems.push("dati EXIF");
  if (meta.xmp) problems.push("dati XMP");
  if (meta.iptc) problems.push("dati IPTC");
  if (meta.comments?.length) problems.push("commenti");
  if (Math.max(meta.width, meta.height) > MAX_MASTER_SIDE) problems.push(`lato oltre ${MAX_MASTER_SIDE} px`);
  return problems;
}

// Stops the build when any image in the media folders still carries personal metadata.
export async function checkMasters(folders) {
  const failures = [];
  for (const folder of folders) {
    if (!existsSync(folder)) continue;
    for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !RASTER_TYPES.has(extname(entry.name).toLowerCase())) continue;
      const file = join(entry.parentPath, entry.name);
      const problems = await masterProblems(file);
      if (problems.length) failures.push(`${file}: ${problems.join(", ")}`);
    }
  }
  if (failures.length) {
    throw new Error(`Immagini da ripulire prima del commit, con npm run photo:prepare:\n${failures.join("\n")}`);
  }
}

// Generates the responsive images of a photo cover and returns its markup.
export async function photoCover(data, inputPath, outputDir, sourceRoot = "src") {
  const photo = parsePhoto(data);
  const { file } = mediaFile(photo.src, inputPath, data.title, sourceRoot);
  const metadata = await Image(file, {
    widths: [480, 800, 1200, 1800],
    formats: ["avif", "webp", "jpeg"],
    outputDir: join(outputDir, "img/covers"),
    urlPath: "/img/covers/",
  });
  const html = generateHTML(metadata, {
    alt: photo.alt,
    sizes: "(max-width: 40rem) 100vw, 60vw",
    loading: "lazy",
    decoding: "async",
  }).replace("<picture>", '<picture class="cover__photo">');
  return { html, focus: photo.focus, label: photo.label };
}
