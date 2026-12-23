export interface Photo {
  /** A file in public/gallery, for example "/gallery/rain.webp". */
  src: string;
  width: number;
  height: number;
  title: string;
  /** What the photo shows, for people who can't see it. */
  alt: string;
  /** The story behind it, in a line or two. */
  story?: string;
}

/** Hung in this order, starting with the big frame facing the entrance. While this is empty, blank frames hang instead. */
export const photos: Photo[] = [
  {
    src: "/gallery/canopy.webp",
    width: 1120,
    height: 1400,
    title: "Gaps in the canopy",
    alt: "Looking straight up at tree crowns that almost touch, with bright gaps of sky running between them.",
  },
  {
    src: "/gallery/metro-platform.webp",
    width: 1121,
    height: 1400,
    title: "Waiting on the platform",
    alt: "A person in a cap stands in silhouette on a metro platform, with tall apartment buildings behind the tracks.",
  },
  {
    src: "/gallery/flyover-street.webp",
    width: 904,
    height: 1130,
    title: "Beside the flyover",
    alt: "A busy street beside a flyover: an auto rickshaw, cyclists, tangled power lines and a woman in a sari walking past a parked car.",
  },
  {
    src: "/gallery/cobblestones.webp",
    width: 1121,
    height: 1400,
    title: "Cobblestones",
    alt: "Rough square paving stones laid in curved rows, with small leaves in the gaps.",
  },
  {
    src: "/gallery/night-road.webp",
    width: 1120,
    height: 1400,
    title: "Night road",
    alt: "A truck blurs past under a street lamp on a dark road, with a brightly lit white building behind it.",
  },
  {
    src: "/gallery/hand-on-glass.webp",
    width: 802,
    height: 1003,
    title: "Behind the glass",
    alt: "The dark shape of a hand pressed against textured glass, with a blurred figure behind it.",
  },
  {
    src: "/gallery/rain-on-window.webp",
    width: 1121,
    height: 1400,
    title: "Rain on the window",
    alt: "Raindrops on a car window, with the side mirror and a house out of focus behind them.",
  },
  {
    src: "/gallery/building-corner.webp",
    width: 1120,
    height: 1400,
    title: "Corner",
    alt: "The corner of a concrete building seen from below, pointing up into a cloudy sky.",
  },
  {
    src: "/gallery/window-light.webp",
    width: 1050,
    height: 1400,
    title: "Window light",
    alt: "Low sun falls through a tall window into a dark room and draws the shadows of the panes and chairs on the floor.",
  },
  {
    src: "/gallery/trees-on-the-slope.webp",
    width: 1050,
    height: 1400,
    title: "Trees on the slope",
    alt: "Tall thin trees climb a steep hillside into the mist, with a bus and cars small in the corner below.",
  },
  {
    src: "/gallery/rock-in-the-mist.webp",
    width: 1050,
    height: 1400,
    title: "Rock in the mist",
    alt: "A huge streaked rock face disappears into the mist above a small road sign.",
  },
  {
    src: "/gallery/lone-tree.webp",
    width: 1051,
    height: 1400,
    title: "Lone tree",
    alt: "A single tree on a grassy slope, with nothing but mist behind it.",
  },
  {
    src: "/gallery/walking-into-the-mist.webp",
    width: 1049,
    height: 1400,
    title: "Walking into the mist",
    alt: "Three people seen from behind walk along a misty road, past a U-turn sign.",
  },
];

/** Visitors only find the gallery once photos hang in it. It is always open while developing. */
export const galleryOpen = photos.length > 0 || process.env.NODE_ENV !== "production";
