export interface Photo {
  /** A file in public/gallery, for example "/gallery/rain.webp". */
  src: string;
  width: number;
  height: number;
  title: string;
  /** What the photo shows, for people who can't see it. */
  alt: string;
}

/** Hung in this order, starting with the big frame facing the entrance. While this is empty, blank frames hang instead. */
export const photos: Photo[] = [];

/** Visitors only find the gallery once photos hang in it. It is always open while developing. */
export const galleryOpen = photos.length > 0 || process.env.NODE_ENV !== "production";
