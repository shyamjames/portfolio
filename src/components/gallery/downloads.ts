// Fetches the photos and knows how far along each one is. The door on the home page can start
// early, and the gallery then picks up the same downloads.

interface Download {
  /** 0 to 1. */
  share: number;
  image: Promise<HTMLImageElement>;
}

const downloads = new Map<string, Download>();

export function download(src: string): Download {
  const known = downloads.get(src);
  if (known) return known;
  const item: Download = { share: 0, image: fetchImage(src, (share) => (item.share = share)) };
  downloads.set(src, item);
  // A failed one may be tried again on the next visit.
  item.image.catch(() => downloads.delete(src));
  return item;
}

/** How much of it is here, without starting anything. */
export const arrived = (src: string) => downloads.get(src)?.share ?? 0;

/** The gallery's code, and after it the photos of the first room, so a slow connection has a room to show first. */
export async function getRoom(sources: string[]) {
  const room = await import("./world");
  for (const src of sources) download(src);
  return room;
}

async function fetchImage(src: string, report: (share: number) => void) {
  const response = await fetch(src);
  if (!response.ok || !response.body) throw new Error(`${src} did not load (${response.status})`);
  const size = Number(response.headers.get("content-length"));
  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    if (size) report(Math.min(1, got / size));
  }
  const url = URL.createObjectURL(new Blob(chunks, { type: response.headers.get("content-type") ?? "" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    report(1);
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}
