// Paints what you see inside the ink. Text comes from the page's own markup, so CSS decides
// the position and both sides always line up. It is all grey, so each colour channel holds a layer
// of its own: red what stands still, green what moves with the scroll, blue the words about me.

import type { Pixels } from "@/components/pixels";
import type { Box } from "./travel";

type Layer = 0 | 1 | 2;
const DARK = 0x06;
const LIGHT = 0xf1;

/** A grey, as light in its layer: 0 is ink, 1 is paper. */
const shade = (layer: Layer, amount: number) => `rgb(${[0, 1, 2].map((i) => (i === layer ? Math.round(amount * 255) : 0)).join(" ")})`;

/** How light a hex colour is between ink and paper. */
const lightness = (hex: string) => (parseInt(hex.slice(1, 3), 16) - DARK) / (LIGHT - DARK);

function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Circuit traces: straight runs that turn at 45 degrees and end in a pad. */
function drawTraces(ctx: CanvasRenderingContext2D, width: number, height: number, quiet: Box[]) {
  const pitch = 22;
  const next = random(74);
  const columns = Math.ceil(width / pitch);
  const rows = Math.ceil(height / pitch);
  const taken = new Set<string>();
  for (const zone of quiet) {
    for (let x = Math.floor(zone.x / pitch); x <= Math.ceil((zone.x + zone.width) / pitch); x++) {
      for (let y = Math.floor(zone.y / pitch); y <= Math.ceil((zone.y + zone.height) / pitch); y++) taken.add(`${x},${y}`);
    }
  }
  const directions = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const count = Math.round((columns * rows) / 34);

  ctx.lineWidth = 1.5;
  ctx.lineJoin = "round";
  for (let n = 0; n < count; n++) {
    let x = Math.floor(next() * columns);
    let y = Math.floor(next() * rows);
    let heading = Math.floor(next() * 4) * 2;
    if (taken.has(`${x},${y}`)) continue;
    const points = [[x, y]];
    const legs = 2 + Math.floor(next() * 4);
    walk: for (let leg = 0; leg < legs; leg++) {
      const steps = 2 + Math.floor(next() * (heading % 2 ? 3 : 9));
      for (let s = 0; s < steps; s++) {
        const nx = x + directions[heading][0];
        const ny = y + directions[heading][1];
        if (taken.has(`${nx},${ny}`)) break walk;
        taken.add(`${x},${y}`);
        x = nx;
        y = ny;
        points.push([x, y]);
      }
      heading = (heading + (next() < 0.5 ? 1 : 7)) % 8;
    }
    if (points.length < 4) continue;
    taken.add(`${x},${y}`);
    const bright = next() < 0.12;
    ctx.strokeStyle = shade(0, lightness(bright ? "#8a8886" : "#3b3939"));
    ctx.beginPath();
    points.forEach(([px, py], i) => (i ? ctx.lineTo(px * pitch, py * pitch) : ctx.moveTo(px * pitch, py * pitch)));
    ctx.stroke();
    for (const [px, py] of [points[0], points[points.length - 1]]) {
      ctx.beginPath();
      ctx.arc(px * pitch, py * pitch, bright ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#000";
      ctx.fill();
      ctx.stroke();
    }
  }
}

/** Splits an element's text into the lines the browser laid out. */
function linesOf(element: HTMLElement) {
  const lines: { text: string; x: number; top: number; right: number }[] = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? "";
    for (const word of text.matchAll(/\S+\s*/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].trimEnd().length);
      const box = range.getBoundingClientRect();
      if (!box.width) continue;
      const line = lines[lines.length - 1];
      if (line && Math.abs(line.top - box.top) < 2) {
        // The space between two elements belongs to neither of them.
        if (box.left - line.right > 1 && !/\s$/.test(line.text)) line.text += " ";
        line.text += word[0];
        line.right = box.right;
      } else {
        lines.push({ text: word[0], x: box.left, top: box.top, right: box.right });
      }
    }
  }
  return lines;
}

/**
 * Prints every `data-print` element of one side in white, or in the colour its `--inked` names.
 * With `data-print="box"` the shape is white and the words in it black. `data-always` elements
 * are printed for both sides. Everything is painted where it is before the first scroll; `rest`
 * is where text comes to rest later, which the background leaves free.
 */
export function paintInside(canvas: HTMLCanvasElement, stage: HTMLElement, side: HTMLElement, { across, down }: Pixels, rest: Box[]) {
  const bounds = stage.getBoundingClientRect();
  canvas.width = across;
  canvas.height = down;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(across / bounds.width, 0, 0, down / bounds.height, 0, 0);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, bounds.width, bounds.height);
  const quiet = [...stage.querySelectorAll("[data-quiet]")].map((e) => {
    const box = e.getBoundingClientRect();
    return new DOMRect(box.x - bounds.x, box.y - bounds.y, box.width, box.height);
  });
  drawTraces(ctx, bounds.width, bounds.height, [...quiet, ...rest]);

  for (const element of stage.querySelectorAll<HTMLElement>("[data-print]")) {
    if (!side.contains(element) && element.dataset.always === undefined) continue;
    const style = getComputedStyle(element);
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ctx.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    ctx.textBaseline = "alphabetic";
    const boxed = element.dataset.print === "box";
    const layer = element.closest("[data-intro]") ? 2 : element.closest('[data-part="top"]') ? 0 : 1;
    ctx.globalCompositeOperation = "lighter";
    if (boxed) {
      const box = element.getBoundingClientRect();
      ctx.fillStyle = shade(layer, 1);
      ctx.beginPath();
      ctx.roundRect(box.left - bounds.left, box.top - bounds.top, box.width, box.height, box.height / 2);
      ctx.fill();
      // Black words: take the light away again, in this layer only.
      ctx.globalCompositeOperation = "multiply";
    }
    for (const line of linesOf(element)) {
      const text = line.text.trimEnd();
      const metrics = ctx.measureText(text);
      const x = line.x - bounds.left;
      const y = line.top - bounds.top;
      const inked = style.getPropertyValue("--inked").trim();
      ctx.fillStyle = boxed ? "#f0f" : shade(layer, inked ? lightness(inked) : 1);
      ctx.fillText(text, x, y + metrics.fontBoundingBoxAscent);
    }
  }
}
