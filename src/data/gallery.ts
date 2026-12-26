import { closeSync, openSync, readFileSync, readSync, readdirSync } from "node:fs";
import path from "node:path";

// Reads the photos from their folders while the site is built. Only server code can import this;
// client components get the photos as props and import nothing but the types.
//
// To add photos: put the originals in public/photos/bw or public/photos/color and run
// `npm run photos`. Their order, titles and stories are in gallery.txt.

export type Tone = "bw" | "color";

export interface Photo {
  /** For example "/gallery/bw/lone-tree.webp". */
  src: string;
  width: number;
  height: number;
  title: string;
  /** What the photo shows, for people who can't see it. */
  alt: string;
  /** The story behind it, in a line or two. */
  story?: string;
}

export type Photos = Record<Tone, Photo[]>;

const FOLDER = path.join(process.cwd(), "public", "gallery");
const NOTES = path.join(process.cwd(), "src", "data", "gallery.txt");

/** Width and height from the first bytes of a webp file, which come in three kinds. Nothing for any other file. */
function size(file: string) {
  const b = Buffer.alloc(30);
  const handle = openSync(file, "r");
  readSync(handle, b, 0, 30, 0);
  closeSync(handle);
  const kind = b.toString("latin1", 12, 16);
  if (kind === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  if (kind === "VP8X") return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  if (kind === "VP8L") {
    const bits = b.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
}

type Note = Partial<Pick<Photo, "title" | "alt" | "story">>;

/** What gallery.txt says, by "folder/name" and in the order of the file. */
function readNotes() {
  const notes = new Map<string, Note>();
  let text = "";
  try {
    text = readFileSync(NOTES, "utf8");
  } catch {
    // It is optional.
  }
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => !line.startsWith("#"));
  for (const block of lines.join("\n").split(/\n\s*\n/)) {
    const [name, ...rest] = block.trim().split("\n");
    if (!name) continue;
    const note: Note = {};
    let last: keyof Note | undefined;
    for (const line of rest) {
      const [, key, value] = line.match(/^\s*(title|alt|story):\s*(.*)$/i) ?? [];
      if (key) note[(last = key.toLowerCase() as keyof Note)] = value.trim();
      else if (last) note[last] = `${note[last]} ${line.trim()}`.trim();
    }
    notes.set(name.trim().replace(/\.webp$/i, ""), note);
  }
  return notes;
}

/** "lone-tree" becomes "Lone tree". */
const titled = (name: string) => {
  const words = name.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

function readFolder(tone: Tone, notes: Map<string, Note>) {
  let files: string[] = [];
  try {
    files = readdirSync(path.join(FOLDER, tone)).filter((file) => !file.startsWith("."));
  } catch {
    // Git drops empty folders, and no folder means no photos.
  }
  const sizes = new Map<string, { width: number; height: number }>();
  for (const file of files.sort()) {
    // Downloads are sometimes a jpg with the wrong ending, so the name alone says little.
    const found = /\.webp$/.test(file) && size(path.join(FOLDER, tone, file));
    if (found) sizes.set(file.slice(0, -5), found);
    else console.warn(`Gallery: public/gallery/${tone}/${file} does not hang, because it is not a webp file. Put the original in public/photos/${tone} and run npm run photos.`);
  }
  const names = [...sizes.keys()];
  const order = [...notes.keys()].filter((key) => key.startsWith(`${tone}/`)).map((key) => key.slice(tone.length + 1));
  for (const name of order) if (!names.includes(name)) console.warn(`Gallery: gallery.txt names ${tone}/${name}, but there is no such photo.`);

  const listed = order.filter((name) => names.includes(name));
  return [...listed, ...names.filter((name) => !listed.includes(name))].map((name): Photo => {
    const note = notes.get(`${tone}/${name}`) ?? {};
    const title = note.title || titled(name);
    return {
      src: `/gallery/${tone}/${encodeURIComponent(name)}.webp`,
      ...sizes.get(name)!,
      title,
      alt: note.alt || title,
      ...(note.story && { story: note.story }),
    };
  });
}

export function readPhotos(): Photos {
  const notes = readNotes();
  return { bw: readFolder("bw", notes), color: readFolder("color", notes) };
}

/** Visitors only find the gallery once photos hang in it. It is always open while developing. */
export const isOpen = (photos: Photos) => photos.bw.length + photos.color.length > 0 || process.env.NODE_ENV !== "production";
