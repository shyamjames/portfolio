import { INK, PAPER, clamp, hatch, disc, lerp, monitor, out, part, random, rounded, smooth, type Draw } from "../pen";

// Paper script, scanned into pixels, into the computer, checked. The script is made up.

const COLS = 20;
const ROWS = 27;
const CELL = 10;
const WIDTH = COLS * CELL;
const HEIGHT = ROWS * CELL;
/** Size of one pixel once it is on the monitor's screen. */
const SCREEN_CELL = 4.2;

interface Script {
  image: HTMLCanvasElement;
  /** Brightness of each pixel, 0 to 1. */
  tones: number[];
  offsets: number[];
}

let script: Script | null = null;

/** Handwriting nobody can read. */
function scribble(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, next: () => number) {
  let at = x;
  ctx.beginPath();
  while (at < x + width - 8) {
    const word = 12 + next() * 26;
    const end = Math.min(at + word, x + width);
    ctx.moveTo(at, y);
    for (let px = at; px < end; px += 3.4) {
      const tall = next() < 0.18 ? 8 : 3.4;
      ctx.quadraticCurveTo(px + 1, y - tall - next() * 2, px + 3.4, y - next() * 1.6);
    }
    at = end + 6;
  }
  ctx.stroke();
}

function makeScript(font: string): Script {
  const image = document.createElement("canvas");
  image.width = WIDTH * 3;
  image.height = HEIGHT * 3;
  const ctx = image.getContext("2d", { willReadFrequently: true })!;
  ctx.scale(3, 3);
  ctx.fillStyle = "#fbfaf9";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.strokeStyle = "#d5d2cf";
  ctx.lineWidth = 0.8;
  for (let y = 52; y < HEIGHT; y += 15) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WIDTH, y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.lineTo(30, HEIGHT);
  ctx.stroke();

  ctx.fillStyle = INK;
  ctx.font = `700 15px ${font}`;
  ctx.fillText("Answer script", 38, 27);
  ctx.font = `700 12px ${font}`;
  ctx.fillText("1", 14, 62);
  ctx.fillText("2", 14, 167);

  const next = random(11);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.lineCap = "round";
  for (let i = 0; i < 6; i++) scribble(ctx, 38, 64 + i * 15, i === 5 ? 80 : 118 + next() * 34, next);
  for (let i = 0; i < 2; i++) scribble(ctx, 38, 169 + i * 15, 130 + next() * 22, next);
  // A small graph.
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, 200);
  ctx.lineTo(48, 252);
  ctx.lineTo(118, 252);
  ctx.moveTo(48, 248);
  ctx.bezierCurveTo(70, 246, 78, 208, 114, 206);
  ctx.stroke();

  const data = ctx.getImageData(0, 0, image.width, image.height).data;
  const next2 = random(5);
  const tones: number[] = [];
  const offsets: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      let sum = 0;
      for (let y = 0; y < CELL * 3; y += 3) {
        for (let x = 0; x < CELL * 3; x += 3) sum += data[((r * CELL * 3 + y) * image.width + c * CELL * 3 + x) * 4];
      }
      tones.push(sum / 100 / 255);
      offsets.push(next2());
    }
  }
  return { image, tones, offsets };
}

const SCAN_FROM = 0.2;
const SCAN_TO = 0.56;
const FLIGHT = 0.15;

export const raise: Draw = (ctx, box, p, time, size) => {
  script ??= makeScript(getComputedStyle(ctx.canvas).fontFamily);
  const wide = box.w > box.h * 1.05;
  const u = wide ? Math.min(box.w / 800, box.h / 560) : Math.min(box.w / 420, box.h / 470);

  const rest = wide ? { x: box.x + box.w * 0.2, y: box.y + box.h * 0.46 } : { x: box.x + box.w * 0.25, y: box.y + box.h * 0.3 };
  const paperScale = (wide ? 1.35 : 0.82) * u;
  const enter = out(part(p, 0, 0.16));
  // From above, or from the side where the text is above.
  const start = wide ? { x: rest.x - size.w * 0.12, y: -HEIGHT * paperScale } : { x: -WIDTH * paperScale, y: rest.y };
  const sheet = {
    x: lerp(start.x, rest.x, enter),
    y: lerp(start.y, rest.y, enter) + Math.sin(time * 1.1) * 4 * u,
    angle: lerp(0.9, -0.1, enter) + Math.sin(time * 0.8) * 0.012,
  };

  const hop = -Math.sin(Math.PI * part(p, 0.88, 0.97)) * 18 * u;
  const centre = smooth(part(p, 0.68, 0.84));
  const screenScale = (wide ? lerp(1.22, 1.5, centre) : lerp(0.82, 0.98, centre)) * u;
  const pc = {
    x: box.x + box.w * lerp(wide ? 0.74 : 0.64, wide ? 0.52 : 0.48, centre),
    y: box.y + box.h * lerp(wide ? 0.52 : 0.72, wide ? 0.51 : 0.56, centre) + hop,
  };

  // Shadow on the ground.
  const ground = pc.y - hop + 116 * screenScale;
  const flat = new Path2D();
  flat.addPath(disc(0, 0, (150 + hop / u) * screenScale), new DOMMatrix([1, 0, 0, 0.13, pc.x + 12 * screenScale, ground]));
  hatch(ctx, flat, { x: pc.x - 160 * screenScale, y: ground - 24 * screenScale, w: 350 * screenScale, h: 48 * screenScale }, 7 * u, 2 * u);

  const scan = part(p, SCAN_FROM, SCAN_TO);
  const arrived = part(p, SCAN_FROM + FLIGHT * 0.7, SCAN_FROM + FLIGHT * 1.3);
  const check = part(p, 0.79, 0.88);

  // What is left of the sheet.
  const cos = Math.cos(sheet.angle);
  const sin = Math.sin(sheet.angle);
  if (scan < 1) {
    ctx.save();
    ctx.translate(sheet.x, sheet.y);
    ctx.rotate(sheet.angle);
    ctx.scale(paperScale, paperScale);
    const top = scan * HEIGHT;
    const left = HEIGHT - top;
    const under = rounded(-WIDTH / 2 + 7, -HEIGHT / 2 + top + 7, WIDTH, left, 3);
    hatch(ctx, under, { x: -WIDTH / 2, y: -HEIGHT / 2 + top, w: WIDTH + 10, h: left + 10 }, 6, 1.8);
    ctx.drawImage(script.image, 0, top * 3, WIDTH * 3, left * 3, -WIDTH / 2, -HEIGHT / 2 + top, WIDTH, left);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(-WIDTH / 2, -HEIGHT / 2 + top, WIDTH, left);
    if (scan > 0) {
      ctx.fillStyle = INK;
      ctx.fill(rounded(-WIDTH / 2 - 20, -HEIGHT / 2 + top - 4, WIDTH + 40, 8, 4));
    }
    ctx.restore();
  }

  const look = { x: clamp((sheet.x - pc.x) / 500, -1, 1) * (1 - arrived), y: clamp((sheet.y + (scan - 0.5) * 200 - pc.y) / 500, -1, 1) };
  const blink = time % 3.6 > 3.45 ? 0.12 : 1;
  const landed: number[] = [];
  const flying: { i: number; f: number }[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      const start = lerp(SCAN_FROM, SCAN_TO, (r + 0.5) / ROWS) + script.offsets[i] * 0.05;
      const f = part(p, start, start + FLIGHT);
      if (f >= 1) landed.push(i);
      else if (p >= lerp(SCAN_FROM, SCAN_TO, (r + 0.5) / ROWS)) flying.push({ i, f });
    }
  }

  const onScreen = (i: number) => ({
    x: ((i % COLS) - COLS / 2) * SCREEN_CELL,
    y: (Math.floor(i / COLS) - ROWS / 2) * SCREEN_CELL,
  });
  const tone = (i: number, f: number) => {
    const g = script!.tones[i];
    const from = lerp(6, 226, Math.pow(g, 2));
    const to = lerp(250, 58, Math.pow(g, 3));
    const v = Math.round(lerp(from, to, f));
    return `rgb(${v},${v - 1},${v - 2})`;
  };

  monitor(ctx, pc.x, pc.y, screenScale, {
    eyes: 1 - arrived,
    look,
    lid: blink,
    screen(c) {
      c.globalAlpha = 1 - check * 0.85;
      for (const i of landed) {
        const { x, y } = onScreen(i);
        c.fillStyle = tone(i, 1);
        c.fillRect(x, y, SCREEN_CELL - 0.6, SCREEN_CELL - 0.6);
      }
      c.globalAlpha = 1;
      if (check > 0) {
        const path = new Path2D("M-44 2 L-14 32 L46 -34");
        const length = 132;
        c.strokeStyle = PAPER;
        c.lineWidth = 20;
        c.lineCap = "round";
        c.lineJoin = "round";
        c.setLineDash([length, length]);
        c.lineDashOffset = length * (1 - smooth(check));
        c.stroke(path);
        c.setLineDash([]);
      }
    },
  });

  // Pixels on their way.
  for (const { i, f } of flying) {
    const c = i % COLS;
    const r = Math.floor(i / COLS);
    const lx = ((c + 0.5) * CELL - WIDTH / 2) * paperScale;
    const ly = ((r + 0.5) * CELL - HEIGHT / 2) * paperScale;
    const x0 = sheet.x + lx * cos - ly * sin;
    const y0 = sheet.y + lx * sin + ly * cos;
    const s = onScreen(i);
    const x1 = pc.x + (s.x - 1 + SCREEN_CELL / 2) * screenScale;
    const y1 = pc.y + (s.y - 23 + SCREEN_CELL / 2) * screenScale;
    const e = smooth(f);
    const swing = (script.offsets[i] - 0.5) * 150 * u;
    const mx = (x0 + x1) / 2 + swing * 0.4;
    const my = Math.min(y0, y1) - (wide ? 150 : 70) * u + swing;
    const k = 1 - e;
    const x = k * k * x0 + 2 * k * e * mx + e * e * x1;
    const y = k * k * y0 + 2 * k * e * my + e * e * y1;
    const side = lerp(CELL * paperScale, SCREEN_CELL * screenScale, e) * 0.92;
    const angle = sheet.angle * (1 - e) + Math.sin(Math.PI * e) * (script.offsets[i] - 0.5) * 3;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = tone(i, e);
    ctx.fillRect(-side / 2, -side / 2, side, side);
    ctx.restore();
  }

  // Little cheer marks.
  const cheer = part(p, 0.88, 0.96);
  if (cheer > 0) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5 * u;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * (0.14 + (i / 6) * 0.72);
      const near = (178 + 14 * smooth(cheer)) * screenScale;
      const far = near + 34 * Math.sin(Math.PI * Math.min(cheer, 0.6)) * screenScale;
      ctx.moveTo(pc.x + Math.cos(a) * near * 1.06, pc.y + Math.sin(a) * near * 0.9);
      ctx.lineTo(pc.x + Math.cos(a) * far * 1.06, pc.y + Math.sin(a) * far * 0.9);
    }
    ctx.stroke();
  }
};
