import type { Tone } from "@/data/gallery";
import { INK, PAPER } from "../projects/pen";

/** Every colour of a room. The colour rooms are the black and white ones, dressed differently. */
export interface Look {
  paper: string;
  /** Lines, frames, holes and the dark above the walls. */
  ink: string;
  /** The pen strokes that shade corners. */
  shade: string;
  floor: string;
  seam: string;
  /** How much one floorboard differs from the next. */
  grain: number;
  /** The darkest a solid thing gets. */
  dark: string;
  seat: string;
  legs: string;
  plinth: string;
  /** Behind a picture that has not arrived. */
  empty: string;
  /** What runs down the walls. */
  paints: string[];
  /** What the visitor wears. */
  visitor: { top: string; sleeve: string; legs: string };
}

/** Soft, like gouache on paper: nothing is as bright as the photos should be. */
const PAINTS = ["#d98b73", "#e3bd78", "#8fb3a0", "#7597b3", "#a5849f"];

export const LOOKS: Record<Tone, Look> = {
  bw: {
    paper: PAPER,
    ink: INK,
    shade: INK,
    floor: PAPER,
    seam: "#999694",
    grain: 0,
    dark: "#181418",
    seat: PAPER,
    legs: PAPER,
    plinth: PAPER,
    empty: "#e9e6e3",
    paints: [INK, INK, INK, INK, INK],
    visitor: { top: "#f8f6f4", sleeve: "#d2cfcc", legs: "#5a5858" },
  },
  color: {
    paper: "#f7f0e6",
    ink: "#2a2d47",
    shade: "#6d6a8c",
    floor: "#ecd9bf",
    seam: "#b99a7c",
    grain: 0.07,
    dark: "#33365a",
    seat: "#e3bd78",
    legs: "#a5849f",
    plinth: "#f7f0e6",
    empty: "#efe6da",
    paints: PAINTS,
    visitor: { top: "#d98b73", sleeve: "#e8b3a0", legs: "#5f7f9c" },
  },
};

/** What the bucket in each room holds: the paint of the other one. */
export const BUCKETS: Record<Tone, string[]> = {
  bw: PAINTS,
  color: ["#17151a", "#f1efed", "#8e8b8a", "#2b282d", "#d9d6d3"],
};
