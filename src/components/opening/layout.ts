import type { Circle, Tide } from "./fluid";
import type { Layout } from "./objects";

/** A pool of ink. `before` is where it waits before the first scroll, if somewhere else. */
export interface Home extends Circle {
  before?: { x: number; y: number };
}

interface Plan {
  homes: Home[];
  /** Null where the pools already fill the bottom. */
  tide: Omit<Tide, "time"> | null;
  layout: Layout;
}

/**
 * Where the ink rests and where each object floats, for wide and tall screens. `intro` tells if
 * there are words beside the name, `line` is where the line beside the jobs comes down, `tail` is
 * where the row with the button ends, and `free` is the height left under it.
 */
export function arrange(width: number, height: number, intro: boolean, line: number, tail: number, free: number): Plan {
  if (width / height <= 0.8) {
    const u = Math.min(width / 390, 1.9);
    return {
      homes: [
        { x: width * 0.02, y: height * 0.99, radius: 120 * u },
        { x: width * 0.42, y: height * 1.06, radius: 96 * u },
        { x: width * 1.02, y: height * 0.92, radius: 74 * u },
        { x: width * 1.03, y: height * 0.13, radius: 62 * u },
      ],
      tide: null,
      layout: {
        places: {
          monitor: { x: width * 0.66, y: height * 0.76, scale: 0.66 * u },
          ctrl: { x: width * 0.245, y: height * 0.7, scale: 0.6 * u },
          c: { x: width * 0.31, y: height * 0.83, scale: 0.58 * u },
          cursor: { x: width * 0.87, y: height * 0.56, scale: 0.46 * u },
          chip: { x: width * 0.52, y: height * 0.59, scale: 0.5 * u },
        },
        cable: null,
      },
    };
  }
  const u = Math.min(width / 1440, height / 860);
  // Phones on their side: keep the text clear.
  const short = height < 480;
  // High enough to fill the bottom, low enough to stay off the button.
  const tide = Math.min(height * 0.12, free * 0.6);
  // In narrow windows the row with the button reaches the chip until the name moves aside.
  const roomy = intro && !short;
  const crowded = intro && tail > width * 0.705 - 64 * u;
  return {
    homes: [
      { x: 0, y: height, radius: 190 * u },
      // Low enough to leave the button dry.
      ...(intro
        ? [{ x: width * 0.15, y: height * 1.1, radius: 112 * u }]
        : [
            { x: width * 0.15, y: height * 1.06, radius: 130 * u },
            { x: line - 30 * u, y: height * 1.06, radius: 80 * u },
          ]),
      { x: width * 0.945, y: height * 0.17, radius: 112 * u },
      { x: width * 1.01, y: height * 0.02, radius: 120 * u },
      { x: width * 1.01, y: height * 0.8, radius: 128 * u },
      { x: width * 0.9, y: height * 1.07, radius: 118 * u },
      // Fills the left side until the name needs it.
      ...(roomy ? [{ x: -290 * u, y: height * 0.33, radius: 104 * u, before: { x: -6 * u, y: height * 0.33 } }] : []),
    ],
    tide: intro ? { left: tide, right: tide * 1.5, waves: tide * 0.24 } : null,
    layout: {
      places: {
        monitor: short ? { x: width * 0.925, y: height * 0.8, scale: 0.8 * u } : { x: width * 0.85, y: height * (intro ? 0.715 : 0.785), scale: 1.02 * u },
        ctrl: { x: width * 0.075, y: height * 0.8, scale: 1.05 * u },
        c: { x: width * (intro ? 0.145 : 0.165), y: height * (intro ? 0.93 : 0.9), scale: 1.0 * u },
        cursor: intro ? { x: width * 0.63, y: height * 0.68, scale: 0.9 * u, before: { x: width * 0.8, y: height * 0.47 } } : { x: width * 0.052, y: height * 0.5, scale: 0.9 * u },
        ...(roomy && { camera: { x: -170 * u, y: height * 0.42, scale: 0.92 * u, before: { x: width * 0.125, y: height * 0.42 } } }),
        ...(short ? {} : { chip: { x: width * 0.705, y: height * (intro ? 0.8 : 0.93), scale: 0.72 * u, ...(crowded && { before: { x: width * 0.715, y: height * 0.8 + 46 * u } }) } }),
      },
      cable: { x: width * 0.955, length: height * 0.3, scale: 1.0 * u },
    },
  };
}
