// Small drawing kit for the 2D scenes: flat shapes, a pen outline and hatched shade,
// matching the engraved objects in the opening.

export const PAPER = "#F1EFED";
export const INK = "#060506";
export const SCREEN = "#1b191a";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Draws one scene. `p` is scroll progress from 0 to 1, `box` the space left free by the text. */
export type Draw = (ctx: CanvasRenderingContext2D, box: Box, p: number, time: number, size: { w: number; h: number }) => void;

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** How far `p` has got between `a` and `b`. */
export const part = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const out = (t: number) => 1 - Math.pow(1 - t, 3);
/** Overshoots a little, like something popping into place. */
export const pop = (t: number) => (t <= 0 ? 0 : 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2));

export function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function rounded(x: number, y: number, w: number, h: number, r: number) {
  const path = new Path2D();
  path.roundRect(x, y, w, h, r);
  return path;
}

export function disc(x: number, y: number, r: number) {
  const path = new Path2D();
  path.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  return path;
}

export function shape(ctx: CanvasRenderingContext2D, path: Path2D, fill: string, line = 3, stroke = INK) {
  ctx.fillStyle = fill;
  ctx.fill(path);
  if (!line) return;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = line;
  ctx.lineJoin = "round";
  ctx.stroke(path);
}

export function hatch(ctx: CanvasRenderingContext2D, path: Path2D, area: Box, gap = 7, weight = 2.2, color = INK) {
  ctx.save();
  ctx.clip(path);
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.beginPath();
  for (let d = -area.h; d < area.w; d += Math.max(gap, 1)) {
    ctx.moveTo(area.x + d, area.y + area.h);
    ctx.lineTo(area.x + d + area.h, area.y);
  }
  ctx.stroke();
  ctx.restore();
}

export interface Drop {
  x: number;
  y: number;
  r: number;
}

let field = new Float32Array(0);

/** Fills the outline of drops that flow into each other when they are close. `cell` is the detail in px. */
export function liquid(ctx: CanvasRenderingContext2D, all: Drop[], cell = 6) {
  const drops = all.filter((d) => d.r > 0.4);
  if (!drops.length) return;
  const reach = Math.max(...drops.map((d) => d.r)) * 0.6 + cell;
  const left = Math.min(...drops.map((d) => d.x - d.r)) - reach;
  const top = Math.min(...drops.map((d) => d.y - d.r)) - reach;
  const cols = Math.ceil((Math.max(...drops.map((d) => d.x + d.r)) + reach - left) / cell);
  const rows = Math.ceil((Math.max(...drops.map((d) => d.y + d.r)) + reach - top) / cell);
  const wide = cols + 1;
  if (field.length < wide * (rows + 1)) field = new Float32Array(wide * (rows + 1));

  // Below 1 is inside. For a single drop this is exactly distance / radius.
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      let sum = 0;
      for (const d of drops) {
        const dx = left + i * cell - d.x;
        const dy = top + j * cell - d.y;
        const near = (d.r * d.r) / (dx * dx + dy * dy + 0.001);
        sum += near * near;
      }
      field[j * wide + i] = 1 / Math.sqrt(Math.sqrt(sum));
    }
  }

  // Walk the grid and note where the outline enters and leaves each square, by grid edge.
  const next = new Map<number, number>();
  const where = new Map<number, [number, number]>();
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const at = j * wide + i;
      const v = [field[at], field[at + 1], field[at + wide + 1], field[at + wide]];
      const inside = v.map((n) => n < 1);
      if (inside.every(Boolean) || !inside.some(Boolean)) continue;
      const x = left + i * cell;
      const y = top + j * cell;
      const corners = [[x, y], [x + cell, y], [x + cell, y + cell], [x, y + cell]];
      const edges = [at * 2, (at + 1) * 2 + 1, (at + wide) * 2, at * 2 + 1];
      let leaving = -1;
      for (let step = 0; step < 8; step++) {
        const k = step % 4;
        const n = (k + 1) % 4;
        if (inside[k] === inside[n]) continue;
        if (inside[k]) {
          leaving = edges[k];
          const t = (1 - v[k]) / (v[n] - v[k]);
          where.set(leaving, [lerp(corners[k][0], corners[n][0], t), lerp(corners[k][1], corners[n][1], t)]);
        } else if (leaving >= 0) next.set(leaving, edges[k]);
      }
    }
  }

  ctx.beginPath();
  while (next.size) {
    const loop: [number, number][] = [];
    let edge: number | undefined = next.keys().next().value;
    while (edge !== undefined && next.has(edge)) {
      loop.push(where.get(edge)!);
      const to: number = next.get(edge)!;
      next.delete(edge);
      edge = to;
    }
    const count = loop.length;
    const middle = (i: number) => [(loop[i % count][0] + loop[(i + 1) % count][0]) / 2, (loop[i % count][1] + loop[(i + 1) % count][1]) / 2] as const;
    ctx.moveTo(...middle(0));
    for (let i = 1; i <= count; i++) ctx.quadraticCurveTo(...loop[i % count], ...middle(i));
    ctx.closePath();
  }
  ctx.fill();
}

/** One drop whose rim keeps moving: a body with two smaller drops circling inside it. */
export function lively(x: number, y: number, r: number, time: number, seed = 0): Drop[] {
  const inner = (speed: number, turn: number, size: number) => ({
    x: x + Math.cos(time * speed + turn) * r * 0.5,
    y: y + Math.sin(time * speed + turn) * r * 0.5,
    r: r * size,
  });
  return [{ x, y, r: r * 0.93 }, inner(0.7, seed, 0.44), inner(-0.5, seed * 1.7 + 2.4, 0.4)];
}

/** The classic arrow. Its tip is at x, y. */
export function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, fill: string, line: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const path = new Path2D("M0 0 L0 34 L8 26.6 L13.4 39.2 L19 36.8 L13.6 24.6 L24.6 24 Z");
  shape(ctx, path, fill, 3, line);
  ctx.restore();
}

/** The monitor from the opening, in 2D. Local units: about 290 wide and 230 tall around its middle. */
export function monitor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  options: { eyes?: number; look?: { x: number; y: number }; lid?: number; screen?: (ctx: CanvasRenderingContext2D) => void },
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const neck = rounded(-34, 74, 68, 30, 6);
  shape(ctx, neck, "#b7b4b1");
  hatch(ctx, neck, { x: -34, y: 74, w: 68, h: 30 }, 6, 2);
  shape(ctx, rounded(-82, 98, 164, 20, 9), PAPER);
  const back = rounded(-88, -106, 248, 176, 30);
  shape(ctx, back, "#d2cfcc");
  hatch(ctx, back, { x: 100, y: -110, w: 70, h: 190 }, 7, 2.6);
  shape(ctx, rounded(-130, -114, 258, 196, 22), "#f8f6f4");
  shape(ctx, rounded(-106, -94, 210, 142, 18), "#8f8c8a", 2);
  const glass = rounded(-98, -86, 194, 126, 14);
  shape(ctx, glass, SCREEN, 0);
  for (let i = 0; i < 3; i++) shape(ctx, rounded(62 + i * 18, 59, 12, 8, 4), "#a9a6a3", 2);

  ctx.save();
  ctx.clip(glass);
  ctx.translate(-1, -23);
  options.screen?.(ctx);
  const eyes = options.eyes ?? 1;
  if (eyes > 0) {
    const look = options.look ?? { x: 0, y: 0 };
    const tall = 34 * (options.lid ?? 1) * eyes;
    ctx.fillStyle = PAPER;
    for (const side of [-1, 1]) ctx.fill(rounded(side * 25 - 8.5 + look.x * 34, -tall / 2 + look.y * 24, 17, Math.max(tall, 3), 6));
  }
  ctx.restore();
  ctx.restore();
}
