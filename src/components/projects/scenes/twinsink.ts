import { INK, PAPER, clamp, disc, hatch, lerp, liquid, lively, out, part, pop, rounded, shape, smooth, type Draw } from "../pen";

// One sound, two devices. Drawn on ink. Bluetooth runs late, so the speakers wait until both beats
// line up. Then only the speakers get quieter.

type Point = { x: number; y: number };

/** Points at even steps along a soft S-curve (sideways, or down) followed by a straight run. */
function route(from: Point, bend: Point, to: Point, step: number, down = false) {
  const points: { x: number; y: number; a: number }[] = [];
  const raw: Point[] = [];
  // Long handles keep both turns wide, so the bars across the line never cross.
  const one = down ? { x: from.x, y: lerp(from.y, bend.y, 0.58) } : { x: lerp(from.x, bend.x, 0.58), y: from.y };
  const two = down ? { x: bend.x, y: lerp(from.y, bend.y, 0.42) } : { x: lerp(from.x, bend.x, 0.42), y: bend.y };
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const k = 1 - t;
    raw.push({
      x: k * k * k * from.x + 3 * k * k * t * one.x + 3 * k * t * t * two.x + t * t * t * bend.x,
      y: k * k * k * from.y + 3 * k * k * t * one.y + 3 * k * t * t * two.y + t * t * t * bend.y,
    });
  }
  raw.push(to);
  let carry = 0;
  for (let i = 1; i < raw.length; i++) {
    const a = raw[i - 1];
    const b = raw[i];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    while (carry < d) {
      points.push({ x: a.x + ((b.x - a.x) * carry) / d, y: a.y + ((b.y - a.y) * carry) / d, a: angle });
      // Never less than a pixel, or this would go on forever at size zero.
      carry += Math.max(step, 1);
    }
    carry -= d;
  }
  return points;
}

/** Loudness of the sound at one moment: a beat, then a smaller one. */
function beat(phase: number) {
  const f = ((phase % 1) + 1) % 1;
  const bump = (at: number, wide: number) => Math.exp(-Math.pow((f - at) / wide, 2));
  return bump(0.5, 0.09) + 0.5 * bump(0.78, 0.06) + 0.3 * bump(0.24, 0.05);
}

function speaker(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, level: number) {
  if (s <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  const side = rounded(-46, -92, 122, 176, 14);
  shape(ctx, side, "#d2cfcc");
  hatch(ctx, side, { x: 50, y: -92, w: 30, h: 180 }, 7, 2.6);
  shape(ctx, rounded(-66, -86, 122, 176, 14), "#f8f6f4");
  for (const [cy, r] of [[-44, 23], [31, 41]] as const) {
    shape(ctx, disc(-5, cy, r), "#a9a6a3");
    shape(ctx, disc(-5, cy, r * (0.66 + 0.14 * level)), INK, 0);
    shape(ctx, disc(-5, cy, r * (0.24 + 0.1 * level)), PAPER, 0);
  }
  ctx.restore();
}

function headphones(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, level: number) {
  if (s <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineCap = "round";
  for (const [color, width] of [[INK, 25], ["#f8f6f4", 19]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, 74, Math.PI * 1.02, Math.PI * 1.98);
    ctx.stroke();
  }
  const puff = 1 + 0.12 * level;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 74, 34);
    ctx.scale(puff, puff);
    const cup = rounded(-24, -44, 48, 88, 20);
    shape(ctx, cup, side < 0 ? "#f8f6f4" : "#d2cfcc");
    if (side > 0) hatch(ctx, cup, { x: -24, y: -44, w: 48, h: 88 }, 7, 2.4);
    shape(ctx, rounded(side < 0 ? 12 : -30, -36, 18, 72, 9), "#5a5858", 2.5);
    ctx.restore();
  }
  ctx.restore();
}

function ripples(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, level: number, u: number) {
  if (level < 0.08) return;
  ctx.strokeStyle = PAPER;
  ctx.lineCap = "round";
  for (let i = 0; i < 2; i++) {
    ctx.lineWidth = (6 - i * 2) * u * clamp(level);
    ctx.beginPath();
    ctx.arc(x, y, r + (i * 24 + 16 * level) * u, -0.55, 0.55);
    ctx.stroke();
  }
}

export const twinsink: Draw = (ctx, box, p, time, size) => {
  const font = getComputedStyle(ctx.canvas).fontFamily;
  const wide = box.w > box.h * 1.6;
  const u = wide ? Math.min(box.w / 1150, box.h / 470) : Math.min(box.w / 390, box.h / 440) * 0.72;
  const hub = wide ? { x: box.x + box.w * 0.3, y: box.y + box.h * 0.5 } : { x: box.x + box.w * 0.5, y: box.y + box.h * 0.12 };
  const devices = wide
    ? [{ x: box.x + box.w * 0.86, y: box.y + box.h * 0.24 }, { x: box.x + box.w * 0.86, y: box.y + box.h * 0.77 }]
    : [{ x: box.x + box.w * 0.2, y: box.y + box.h * 0.66 }, { x: box.x + box.w * 0.78, y: box.y + box.h * 0.66 }];
  const step = 13 * u;

  const incoming = part(p, 0, 0.2);
  const split = smooth(part(p, 0.2, 0.42));
  const born = [pop(part(p, 0.34, 0.45)), pop(part(p, 0.39, 0.5))];
  const sync = smooth(part(p, 0.58, 0.72));
  const gain = [lerp(1, 0.35, smooth(part(p, 0.85, 0.95))), 1];

  const spacing = 330 * u;
  const travel = time * 0.62;
  const late = 0.34;
  const lag = [late * sync, late];

  const bars = (points: { x: number; y: number; a: number }[], shown: number, start: number, delay: number, open = 1, volume = 1) => {
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 6.4 * u;
    ctx.lineCap = "round";
    ctx.beginPath();
    const count = Math.floor(points.length * shown);
    for (let i = 0; i < count; i++) {
      const q = points[i];
      const loud = volume * beat((start + i * step) / spacing - travel + delay);
      // Quiet where it leaves the drop, so the two branches never tangle.
      const edge = Math.min(1, (count - i) / 5, Math.max(0, (i * step) / (130 * u) - open));
      const half = (2 + (wide ? 34 : 28) * loud) * u * edge;
      ctx.moveTo(q.x - Math.sin(q.a) * half, q.y + Math.cos(q.a) * half);
      ctx.lineTo(q.x + Math.sin(q.a) * half, q.y - Math.cos(q.a) * half);
    }
    ctx.stroke();
  };

  // From the edge of the screen, or from the edge of the text when that sits to the left.
  const from = box.x > size.w * 0.25 ? box.x : -10;
  const lead = route({ x: from, y: hub.y }, { x: lerp(from, hub.x, 0.5), y: hub.y }, hub, step);
  bars(lead, incoming, -lead.length * step, 0, -1);

  const levels = [0, 0];
  devices.forEach((device, i) => {
    const end = wide ? { x: device.x - 128 * u, y: device.y } : { x: device.x, y: device.y - 128 * u };
    const bend = wide ? { x: lerp(hub.x, end.x, 0.62), y: end.y } : { x: end.x, y: end.y };
    const path = route(hub, bend, end, step, !wide);
    bars(path, split, 0, lag[i], wide ? 0.35 : 0.7, gain[i]);
    levels[i] = split >= 1 ? gain[i] * clamp(beat((path.length * step) / spacing - travel + lag[i])) : 0;
  });

  // The hub is one drop.
  ctx.fillStyle = PAPER;
  liquid(ctx, lively(hub.x, hub.y, 48 * u * pop(part(p, 0.13, 0.24)) * (1 + 0.1 * beat(-travel)), time, 1), Math.max(2, 4 * u));

  speaker(ctx, devices[0].x, devices[0].y, 0.86 * u * born[0], levels[0]);
  headphones(ctx, devices[1].x, devices[1].y, 0.94 * u * born[1], levels[1]);
  if (wide) {
    ripples(ctx, devices[0].x, devices[0].y, 92 * u, levels[0] * born[0], u);
    ripples(ctx, devices[1].x, devices[1].y, 124 * u, levels[1] * born[1], u);
  }

  // One control at a time: the delay of the speakers, then their volume.
  const second = p > 0.785;
  const control = second ? pop(part(p, 0.785, 0.845)) : pop(part(p, 0.5, 0.58)) * (1 - smooth(part(p, 0.765, 0.785)));
  if (control > 0) {
    const length = (wide ? 250 : 190) * u;
    ctx.save();
    if (wide) ctx.translate(lerp(hub.x, devices[0].x, 0.56), hub.y);
    else ctx.translate(hub.x, devices[0].y + 172 * u);
    ctx.scale(control, control);
    ctx.translate(-length / 2, 0);
    ctx.fillStyle = PAPER;
    ctx.font = `650 ${Math.max(13, 21 * u)}px ${font}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(second ? "Speaker volume" : sync < 1 ? "Speaker delay" : "In sync", 0, -19 * u);
    ctx.lineWidth = 6 * u;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#5a5858";
    ctx.beginPath();
    ctx.moveTo(0, 14 * u);
    ctx.lineTo(length, 14 * u);
    ctx.stroke();
    const knob = (second ? lerp(0.94, 0.33, smooth(part(p, 0.85, 0.95))) : lerp(0.06, 0.62, sync)) * length;
    ctx.strokeStyle = PAPER;
    ctx.beginPath();
    ctx.moveTo(0, 14 * u);
    ctx.lineTo(knob, 14 * u);
    ctx.stroke();
    shape(ctx, disc(knob, 14 * u, 14 * u), INK, 5 * u, PAPER);
    ctx.restore();
  }

  // Names of the two devices.
  ctx.fillStyle = PAPER;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 ${Math.max(13, 19 * u)}px ${font}`;
  ["Speakers", "Headphones"].forEach((label, i) => {
    ctx.globalAlpha = out(clamp(born[i]));
    ctx.fillText(label, devices[i].x, Math.min(devices[i].y + 116 * u, size.h - 10));
  });
  ctx.globalAlpha = 1;
};
