import { INK, PAPER, SCREEN, disc, hatch, rounded, shape } from "../projects/pen";

// The visitor: a flat pen sketch with a small computer for a head and a camera around its neck.
// Drawn around its feet at 0, 0. About 275 units tall.

export type View = "front" | "back" | "side";

export interface Pose {
  view: View;
  /** Walk cycle in radians, and how much of it to show from 0 to 1. */
  step: number;
  stride: number;
  blink?: boolean;
  /** Raises one arm to say hello, 0 to 1. */
  wave?: number;
  /** Fill colours. Black and white unless told otherwise. */
  dress?: { top: string; sleeve: string; legs: string };
  time?: number;
}

type Point = readonly [number, number];

function limb(ctx: CanvasRenderingContext2D, points: Point[], width: number, fill: string) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [color, w] of [[INK, width], [fill, width - 6]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
}

function shoe(ctx: CanvasRenderingContext2D, x: number, y: number, long: number) {
  shape(ctx, rounded(x - 12, y - 13, 24 + long, 15, 7), INK, 0);
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 3);
  ctx.lineTo(x + 8 + long, y - 3);
  ctx.stroke();
}

function camera(ctx: CanvasRenderingContext2D, x: number, y: number, wide: number) {
  shape(ctx, rounded(x - 8, y - 22, 16, 10, 3), "#a9a6a3", 2.5);
  shape(ctx, rounded(x - wide / 2, y - 15, wide, 31, 6), SCREEN, 2.5);
  shape(ctx, disc(x + wide * 0.04, y + 1, 11), "#d2cfcc", 2.5);
  shape(ctx, disc(x + wide * 0.04, y + 1, 5.5), INK, 0);
}

function head(ctx: CanvasRenderingContext2D, view: View, blink: boolean) {
  if (view === "back") {
    const shell = rounded(-60, -50, 120, 98, 20);
    shape(ctx, shell, "#e6e3e0");
    hatch(ctx, shell, { x: 26, y: -50, w: 40, h: 100 }, 7, 2.2);
    shape(ctx, rounded(-42, -34, 84, 62, 14), "#f8f6f4", 2.5);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      ctx.moveTo(-24, -20 + i * 11);
      ctx.lineTo(24, -20 + i * 11);
    }
    ctx.stroke();
    return;
  }
  const side = view === "side";
  const back = side ? rounded(-62, -40, 80, 80, 20) : rounded(-46, -46, 122, 88, 20);
  shape(ctx, back, "#d2cfcc");
  hatch(ctx, back, side ? { x: -62, y: -40, w: 40, h: 80 } : { x: 54, y: -46, w: 26, h: 90 }, 7, 2.4);
  const left = side ? -28 : -64;
  const width = side ? 84 : 126;
  shape(ctx, rounded(left, -50, width, 98, 14), "#f8f6f4");
  const glass = rounded(left + 10, -40, width - 20, 68, 11);
  shape(ctx, glass, SCREEN, 2);
  ctx.fillStyle = PAPER;
  const tall = blink ? 3 : 25;
  const middle = side ? 24 : -1;
  const apart = side ? 12 : 18;
  for (const s of [-1, 1]) ctx.fill(rounded(middle + s * apart - 5.5, -6 - tall / 2, 11, tall, 4.5));
  for (let i = 0; i < 2; i++) shape(ctx, disc(left + width - 16 - i * 12, 38, 3), INK, 0);
}

export function drawPlayer(ctx: CanvasRenderingContext2D, pose: Pose) {
  const { view, step, stride, time = 0 } = pose;
  const { top: shirt, sleeve, legs } = pose.dress ?? { top: "#f8f6f4", sleeve: "#d2cfcc", legs: "#5a5858" };
  const swing = Math.sin(step) * stride;
  const rise = Math.abs(Math.cos(step)) * 7 * stride + Math.sin(time * 2.2) * 1.4 * (1 - stride);
  const side = view === "side";

  // Legs. From the side they swing; from the front they lift in turn.
  for (const s of [-1, 1]) {
    const lift = Math.max(0, s * Math.cos(step)) * 13 * stride;
    const hip: Point = [side ? 0 : s * 15, -88 - rise];
    const foot: Point = side ? [s * swing * 34, -10 - lift] : [s * 17, -10 - Math.max(0, s * swing) * 18];
    const knee: Point = [(hip[0] + foot[0]) / 2 + (side ? 7 * stride : s * 2), (hip[1] + foot[1]) / 2];
    limb(ctx, [hip, knee, foot], 21, legs);
    shoe(ctx, foot[0] - (side ? 2 : 0), foot[1] + 8, side ? 11 : 0);
  }

  ctx.save();
  ctx.translate(0, -rise);
  if (side) limb(ctx, [[0, -152], [-swing * 22, -126], [-swing * 34 + 5, -100]], 18, sleeve);

  const top = new Path2D();
  const w = side ? 24 : 35;
  top.moveTo(-w + 6, -170);
  top.quadraticCurveTo(0, -178, w - 6, -170);
  top.quadraticCurveTo(w + 3, -164, w + 3, -148);
  top.lineTo(w + 4, -88);
  top.quadraticCurveTo(0, -78, -w - 4, -88);
  top.lineTo(-w - 3, -148);
  top.quadraticCurveTo(-w - 3, -164, -w + 6, -170);
  shape(ctx, top, shirt);
  hatch(ctx, top, view === "back" ? { x: -40, y: -176, w: 30, h: 96 } : { x: w - 16, y: -176, w: 26, h: 96 }, 7, 2.2);

  // Strap and camera.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  if (view === "back") {
    ctx.moveTo(-20, -168);
    ctx.quadraticCurveTo(0, -150, 20, -168);
  } else if (side) {
    ctx.moveTo(-4, -170);
    ctx.lineTo(24, -126);
  } else {
    ctx.moveTo(-22, -168);
    ctx.lineTo(-12, -128);
    ctx.moveTo(22, -168);
    ctx.lineTo(12, -128);
  }
  ctx.stroke();
  if (view === "front") camera(ctx, 0, -116, 48);
  if (side) camera(ctx, 28, -116, 30);

  if (side) limb(ctx, [[-2, -152], [swing * 22 - 3, -126], [swing * 34 + 4, -100]], 18, shirt);
  else {
    for (const s of [-1, 1]) {
      const wave = s > 0 ? (pose.wave ?? 0) : 0;
      const sway = Math.sin(time * 9) * 7 * wave;
      const hand: Point = [s * 50 + wave * 22 + sway, -100 + s * swing * 9 - wave * 92];
      limb(ctx, [[s * 34, -154], [s * (46 + wave * 14), -126 - wave * 6], hand], 18, shirt);
    }
  }

  ctx.translate(side ? 2 : 0, -222);
  ctx.rotate(swing * 0.035);
  head(ctx, view, Boolean(pose.blink));
  ctx.restore();
}
