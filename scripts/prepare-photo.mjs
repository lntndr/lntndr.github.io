// Makes a clean cover master: upright, at most 2500 px, without EXIF, GPS or other metadata.
// Usage: npm run photo:prepare -- original.jpg src/blog/posts/media/name.jpg
import { existsSync } from "node:fs";
import sharp from "sharp";

const [input, output] = process.argv.slice(2);
if (!input || !output || !/\.jpe?g$/i.test(output)) {
  console.error("Uso: npm run photo:prepare -- originale.jpg src/blog/posts/media/nome.jpg");
  process.exit(1);
}
if (existsSync(output)) {
  console.error(`Esiste già: ${output}`);
  process.exit(1);
}
const { width, height, size } = await sharp(input)
  .rotate()
  .resize({ width: 2500, height: 2500, fit: "inside", withoutEnlargement: true })
  .keepIccProfile()
  .jpeg({ quality: 88, mozjpeg: true })
  .toFile(output);
console.log(`${output}: ${width}x${height}, ${Math.round(size / 1024)} KB, senza metadati.`);
