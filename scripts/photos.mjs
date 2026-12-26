// npm run photos
//
// Makes the site's copies of new photos. Put the originals in public/photos/bw or
// public/photos/color (git ignores both). Each one is shrunk, saved as webp without any metadata,
// and lands in the same folder of public/gallery. A copy that exists is never touched, because some
// were edited by hand: the number plates in flyover-street are blurred only there, and only there is
// crow-on-a-wire pure grey.

import { access, mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
/** The longest side, in pixels. */
const LONGEST = 1400;
const KINDS = /\.(jpe?g|png|webp|avif|tiff?|heic|heif)$/i;

/** "Lone Tree (2).JPG" becomes "lone-tree-2". The title on the site is made from this. */
const slug = (file) =>
  path
    .parse(file)
    .name.normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

let added = 0;
let kept = 0;
let failed = 0;

for (const tone of ["bw", "color"]) {
  const from = path.join(ROOT, "photos", tone);
  const to = path.join(ROOT, "gallery", tone);
  await mkdir(from, { recursive: true });
  await mkdir(to, { recursive: true });
  const made = new Map();

  for (const file of (await readdir(from)).sort()) {
    if (file.startsWith(".")) continue;
    const name = slug(file);
    const label = `${tone}/${name}.webp`;
    if (!KINDS.test(file) || !name) {
      console.warn(`  skipped  ${tone}/${file}: not a photo this command can read`);
      failed++;
      continue;
    }
    if (made.has(name)) {
      console.warn(`  skipped  ${tone}/${file}: ${made.get(name)} already uses the name ${name}. Rename one of them.`);
      failed++;
      continue;
    }
    made.set(name, file);
    try {
      const target = path.join(to, `${name}.webp`);
      if (await access(target).then(() => true, () => false)) {
        kept++;
        continue;
      }
      // Turned the right way up first, because the note that says how to turn it is removed too.
      const copy = await sharp(path.join(from, file)).autoOrient().resize(LONGEST, LONGEST, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
      const { exif, xmp, iptc, icc, width, height } = await sharp(copy).metadata();
      if (exif || xmp || iptc || icc) throw new Error("metadata was left in the copy, so it was not saved");
      // "wx" refuses to write over a file, even one that appeared a moment ago.
      await writeFile(target, copy, { flag: "wx" });
      console.log(`  added    ${label}  ${width}x${height}, ${Math.round(copy.length / 1024)} KB`);
      added++;
    } catch (error) {
      const heic = /\.hei[cf]$/i.test(file) ? " Save it as a JPG first." : "";
      console.warn(`  failed   ${tone}/${file}: ${error.message.split("\n")[0]}.${heic}`);
      failed++;
    }
  }
}

console.log(`${added} added, ${kept} already there and left alone${failed ? `, ${failed} not added` : ""}.`);
if (failed) process.exitCode = 1;
