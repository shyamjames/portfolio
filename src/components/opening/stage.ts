import * as THREE from "three";
import { watchPixels } from "@/components/pixels";
import { Fluid, type Circle, type Stroke, type Tide } from "./fluid";
import { paintInside } from "./inside";
import { arrange, type Home } from "./layout";
import { Objects, type Grip } from "./objects";
import { Thread } from "./thread";
import type { Travel } from "./travel";

export interface StageElements {
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  /** The page itself. Ink shows the same words in white. */
  paper: HTMLElement;
  /** Hidden markup for what the ink says once it covers everything. */
  side: HTMLElement;
  /** The letter the first drop of ink runs over. */
  letter: HTMLElement;
  /** The button the big pour starts from. */
  tap: HTMLElement;
  /** Moves the name aside as the page scrolls. */
  travel: Travel;
  /** Aborted when the page goes away before the ink is ready. */
  signal: AbortSignal;
}

export interface Stage {
  /** Covers the whole screen in ink, or drains it back to its pools. */
  pour(full: boolean): void;
  dispose(): void;
}

/**
 * `finest`: screen pixels drawn per CSS pixel at most. Laptops with a slightly scaled display always get
 * all of theirs, because the small words in the ink blur with even a few less. `texel`: CSS pixels per
 * cell of the liquid.
 */
const LEVELS = [
  { finest: 3, texel: 1.8 },
  { finest: 2, texel: 1.8 },
  { finest: 1.5, texel: 3 },
];
/** Seconds without input before the ink slows down and the page stops drawing. */
const REST_AFTER = 14;
/** The wave along the bottom keeps rolling for longer, with half the frames. */
const WAVE_RESTS_AFTER = 120;

export async function startStage(elements: StageElements): Promise<Stage | null> {
  const { stage, canvas, paper, side, letter, tap, travel, signal } = elements;
  const fontOf = (e: HTMLElement) => {
    const s = getComputedStyle(e);
    return `${s.fontStyle} ${s.fontWeight} 40px ${s.fontFamily}`;
  };
  // The generated fallback face needs a local Arial, which Linux and Android don't have, so one may fail.
  const printed = [...stage.querySelectorAll<HTMLElement>("[data-print]")];
  await Promise.allSettled([...new Set(printed.map(fontOf))].map((font) => document.fonts.load(font)));
  if (signal.aborted) return null;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  const gl = renderer.getContext();
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) {
    renderer.dispose();
    return null;
  }
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 0);

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const fluid = new Fluid(renderer);
  const objects = new Objects(getComputedStyle(side).fontFamily);
  const thread = new Thread();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1000, 1000);
  const prints = [paper, side].map((source) => {
    const canvas = document.createElement("canvas");
    return { source, canvas, texture: new THREE.CanvasTexture(canvas) };
  });

  let width = 0;
  let height = 0;
  let ratio = 1;
  let level = 0;
  let homes: Home[] = [];
  let tide: ReturnType<typeof arrange>["tide"] = null;
  let full = false;
  let flood: (Circle & { t: number }) | null = null;
  let drain: (Circle & { t: number }) | null = null;
  /** 0: the ink shows the page. 1: it shows its own message. */
  let turned = 0;
  /** Centre of the button, whose label changes, and the dots beside the jobs, before the first scroll. */
  let turnFrom = { x: 0, y: 0 };
  let dots = { x: 0, stops: [] as number[], radius: 0 };
  let burst: { x: number; y: number; t: number; seed: number } | null = null;

  let frame = 0;
  let last = 0;
  let time = 0;
  let calm = 1;
  /** Seconds since the start; the pools swell up during the first one. */
  let age = 0;
  let lastInput = performance.now();
  let onScreen = true;
  let slow = 0;
  let warmup = 40;
  let gone = false;
  let ticking = false;

  const pointer = { x: 0, y: 0, lastX: 0, lastY: 0, vx: 0, vy: 0, inside: false, pouring: false };
  let touchStart: { x: number; y: number } | null = null;
  let downAt = { x: 0, y: 0 };
  let grip: Grip | null = null;
  /** A tap has no stroke of its own, so it leaves one drop on the next frame. */
  let dropAt: { x: number; y: number } | null = null;
  /** Shows the trick once, unless the visitor gets there first. */
  let demo: { t: number; x: number; y: number } | null = { t: -1.5, x: 0, y: 0 };

  const brush = () => Math.min(46, Math.max(26, width * 0.03));
  const diagonal = () => Math.hypot(width, height);

  function swollen() {
    const t = still.matches ? 1 : Math.min(1, age / 1.1);
    return 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
  }

  function movingTide(): Tide {
    const grown = Math.max(0, swollen());
    return { left: (tide?.left ?? 0) * grown, right: (tide?.right ?? 0) * grown, waves: (tide?.waves ?? 0) * grown, time };
  }

  /** Where the pools are at this point of the scroll. */
  function pools(): Circle[] {
    const t = travel.eased;
    return homes.map(({ x, y, radius, before }) => (before ? { x: before.x + (x - before.x) * t, y: before.y + (y - before.y) * t, radius } : { x, y, radius }));
  }

  /** The spot the pool on the left has moved away from, unless ink covers everything anyway. */
  function leftBehind(): Circle | null {
    const mover = homes.find((h) => h.before);
    return mover?.before && travel.eased > 0 && !full && !flood ? { ...mover.before, radius: mover.radius } : null;
  }

  function movingHomes(): Circle[] {
    const grown = swollen();
    return pools().map((h, i) => ({
      x: h.x + Math.sin(time * 0.45 + i * 2.1) * h.radius * 0.13,
      y: h.y + Math.cos(time * 0.37 + i * 1.3) * h.radius * 0.13,
      radius: h.radius * grown * (1 + Math.sin(time * 0.6 + i * 1.9) * 0.06),
    }));
  }

  /** Runs the line past the dots beside the jobs and down into the ink. */
  function hangThread(afresh: boolean) {
    const { stops, radius } = dots;
    if (!stops.length) return;
    const x = dots.x + travel.moveOf("jobs").x;
    // The wave starts to rise here. This is the same ramp as in the shader.
    const ramp = Math.min(1, Math.max(0, (x / width - 0.1) / 0.16));
    const level = (tide?.left ?? 0) * ramp * ramp * (3 - 2 * ramp);
    const wet = pools();
    const inked = (y: number) =>
      wet.reduce((sum, h) => sum + (h.radius * h.radius) / ((x - h.x) ** 2 + (y - h.y) ** 2 + 1), (level / Math.max(1, height - y)) ** 4) >= 1;
    let surface = height;
    while (surface > 0 && inked(surface)) surface -= 2;
    const room = surface - stops[stops.length - 1];
    const neck = Math.min(150, room * 0.7);
    if (afresh) thread.place(x, stops, radius, surface, surface - neck * 0.6);
    else thread.move(x, surface, surface - neck * 0.6);
    fluid.setNeck(x, surface, neck, Math.min(14, room * 0.12));
    if (still.matches) thread.settle();
    else thread.update(0, time, age, pointer);
    fluid.growNeck(thread.risen);
  }

  /** The page has scrolled the name along: everything drawn here goes with it. */
  function followTravel() {
    hangThread(false);
    objects.travel(travel.eased);
    lastInput = performance.now();
    if (still.matches) {
      settleObjects();
      fluid.settle(movingHomes(), movingTide(), full);
    }
    if (frame || ticking) return;
    draw();
    wake();
  }

  function settleObjects() {
    for (let i = 0; i < 120; i++) objects.update(1 / 60, 0, 0, pointer);
  }

  function resize() {
    const box = stage.getBoundingClientRect();
    if (!box.width || !box.height) return;
    width = box.width;
    height = box.height;
    const size = pixels.count(width, height, LEVELS[level].finest);
    ratio = size.across / width;
    renderer.setDrawingBufferSize(size.across, size.down, 1);
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.updateProjectionMatrix();

    // Everything is measured where it is before the first scroll.
    travel.measure();
    const marks = [...paper.querySelectorAll("[data-dot]")].map((dot) => dot.getBoundingClientRect());
    dots = {
      x: marks.length ? marks[0].left + marks[0].width / 2 - box.left : width * 0.3,
      stops: marks.map((mark) => mark.top + mark.height / 2 - box.top),
      radius: marks.length ? marks[0].width / 2 : 0,
    };
    const intro = paper.querySelector<HTMLElement>("[data-intro]")?.offsetWidth ?? 0;
    const { x: rowX, width: rowWidth } = travel.start.controls;
    const tail = rowX + rowWidth;
    const plan = arrange(width, height, intro > 0, dots.x, tail, box.bottom - tap.getBoundingClientRect().bottom);
    homes = plan.homes;
    tide = plan.tide;
    objects.place(plan.layout, travel.eased);
    pointer.x = pointer.lastX = width / 2;
    pointer.y = pointer.lastY = height / 2;
    fluid.resize(width, height, LEVELS[level].texel);
    hangThread(true);
    if (full || still.matches || time > 0) fluid.settle(movingHomes(), movingTide(), full);

    for (const print of prints) {
      paintInside(print.canvas, stage, print.source, size, travel.resting());
      print.texture.dispose();
      print.texture = new THREE.CanvasTexture(print.canvas);
      print.texture.generateMipmaps = false;
      print.texture.minFilter = print.texture.magFilter = THREE.LinearFilter;
    }
    const mark = tap.getBoundingClientRect();
    turnFrom = { x: mark.left + mark.width / 2 - box.left, y: mark.top + mark.height / 2 - box.top };
    travel.show();
    if (still.matches) settleObjects();
    draw();
    wake();
  }

  function draw() {
    objects.sync(width, height, ratio);
    renderer.setRenderTarget(null);
    renderer.clear();
    const radius = turned > 0 ? diagonal() * Math.pow(turned, 1.8) : -10;
    const row = travel.moveOf("controls");
    fluid.compose(prints[0].texture, prints[1].texture, { x: turnFrom.x + row.x, y: turnFrom.y + row.y, radius }, thread, travel, ratio);
    renderer.clearDepth();
    renderer.render(objects.scene, camera);
  }

  function runDemo(dt: number): Stroke | null {
    if (!demo) return null;
    const before = demo.t;
    demo.t += dt;
    if (demo.t < 0) return null;
    const box = letter.getBoundingClientRect();
    const bounds = stage.getBoundingClientRect();
    const reach = box.width * 0.25;
    const at = (t: number) => {
      const p = Math.min(1, t / 0.95);
      const e = p * p * (3 - 2 * p);
      return {
        x: box.left - bounds.left - reach + e * (box.width + reach * 1.6),
        y: box.top - bounds.top + box.height * (0.47 + 0.08 * Math.sin(e * 6.5)),
      };
    };
    const from = at(Math.max(0, before));
    const to = at(demo.t);
    if (demo.t > 0.95) demo = null;
    const vx = (to.x - from.x) / dt;
    const vy = (to.y - from.y) / dt;
    objects.drag(to.x, to.y, vx, vy, 120, dt);
    return {
      x0: from.x, y0: from.y, x1: to.x, y1: to.y, vx: vx * 0.7, vy: vy * 0.7,
      grip: 0.25, radius: box.height * 0.4, pour: box.height * 0.42, wet: 0.75,
    };
  }

  function runPointer(dt: number): Stroke | null {
    if (dropAt) {
      const { x, y } = dropAt;
      dropAt = null;
      return { x0: x, y0: y, x1: x, y1: y, vx: 0, vy: 0, grip: 0, radius: 1, pour: brush(), wet: 1 };
    }
    const dx = pointer.x - pointer.lastX;
    const dy = pointer.y - pointer.lastY;
    const from = { x: pointer.lastX, y: pointer.lastY };
    pointer.lastX = pointer.x;
    pointer.lastY = pointer.y;
    const limit = 3200;
    const speed = Math.hypot(dx, dy) / dt;
    const k = speed > limit ? limit / speed : 1;
    pointer.vx += ((dx / dt) * k - pointer.vx) * 0.6;
    pointer.vy += ((dy / dt) * k - pointer.vy) * 0.6;
    if (!pointer.inside && !pointer.pouring) return null;
    const moving = Math.hypot(pointer.vx, pointer.vy) > 4;
    if (!moving && !pointer.pouring) return null;
    if (!grip) objects.drag(pointer.x, pointer.y, pointer.vx, pointer.vy, pointer.pouring ? 110 : 60, dt * (pointer.pouring ? 1 : 0.45));
    return {
      x0: from.x, y0: from.y, x1: pointer.x, y1: pointer.y, vx: pointer.vx, vy: pointer.vy,
      grip: pointer.pouring ? 0.9 : 0.4, radius: pointer.pouring ? brush() * 1.9 : 58,
      pour: pointer.pouring ? brush() : 0, wet: 1,
    };
  }

  function tick(now: number) {
    frame = 0;
    if (gone || !onScreen || document.hidden || still.matches) return;
    // First of all, so the words in the ink are never a frame behind the page.
    ticking = true;
    travel.step(now);
    ticking = false;
    const idle = (now - lastInput) / 1000;
    const busy = flood || drain || burst || demo || pointer.pouring || grip || thread.moving;
    const restAfter = tide && !full ? WAVE_RESTS_AFTER : REST_AFTER;
    const sparing = idle > REST_AFTER && !busy;
    if (sparing && last && now - last < 25) {
      frame = requestAnimationFrame(tick);
      return;
    }
    const elapsed = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    if (!sparing) watchSpeed(elapsed);
    const dt = Math.min(elapsed, 1 / 30);
    const target = idle > restAfter && !busy ? 0 : 1;
    calm += (target - calm) * Math.min(1, dt * 0.9);
    time += dt * calm;
    age += dt;

    grip?.pull(dt);
    const stroke = runPointer(dt) ?? runDemo(dt);

    let source: (Circle & { strength: number; seed: number }) | null = null;
    if (burst) {
      burst.t += dt;
      source = { x: burst.x, y: burst.y, radius: brush() * 1.15, strength: 42 * Math.max(0, 1 - burst.t / 0.2), seed: burst.seed };
      if (burst.t > 0.2) burst = null;
    }
    if (flood) {
      flood.t += dt / 1.15;
      flood.radius = diagonal() * 1.12 * Math.pow(Math.min(1, flood.t), 1.7);
    }
    if (drain) {
      drain.t += dt / 1.25;
      drain.radius = diagonal() * 1.12 * Math.pow(Math.max(0, 1 - drain.t), 1.5);
    }
    fluid.growNeck(thread.risen);
    fluid.step(dt, { stroke, burst: source, homes: movingHomes(), tide: movingTide(), left: leftBehind(), flood, drain, full });
    if (flood && flood.t >= 1) flood = null;
    if (drain && drain.t >= 1) drain = null;
    // The label only changes once the whole screen is covered, and changes back before it drains.
    turned = full && !flood ? Math.min(1, turned + dt / 0.7) : Math.max(0, turned - dt / 0.3);

    objects.update(dt, time, calm, pointer);
    thread.update(dt, time, age, pointer);
    draw();

    // Nothing left to see: stop until the next input.
    if (calm < 0.004 && idle > restAfter + 6 && !busy) {
      last = 0;
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  function wake() {
    if (frame || gone || still.matches) return;
    last = 0;
    frame = requestAnimationFrame(tick);
  }

  /** Steps the quality down when the device can't keep up. */
  function watchSpeed(elapsed: number) {
    if (warmup > 0) {
      warmup--;
      return;
    }
    slow = elapsed > 0.024 && elapsed < 0.25 ? slow + 1 : Math.max(0, slow - 1.5);
    if (slow < 40 || level === LEVELS.length - 1) return;
    level++;
    // Fewer pixels than the screen doesn't have anyway would change nothing.
    while (LEVELS[level].texel === LEVELS[level - 1].texel && LEVELS[level].finest >= window.devicePixelRatio) level++;
    slow = 0;
    warmup = 40;
    resize();
  }

  function touched() {
    lastInput = performance.now();
    wake();
  }

  function splash(x: number, y: number) {
    burst = { x, y, t: 0, seed: Math.random() * 6.28 };
    objects.burst(x, y, 620, 260);
    pointer.lastX = pointer.x = x;
    pointer.lastY = pointer.y = y;
  }

  const spot = (e: PointerEvent) => {
    const box = stage.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const onControl = (e: Event) => (e.target as Element | null)?.closest?.("a, button") !== null;

  function onDown(e: PointerEvent) {
    if (e.button !== 0 || onControl(e) || still.matches) return;
    const { x, y } = spot(e);
    touched();
    demo = null;
    pointer.inside = true;
    pointer.x = pointer.lastX = x;
    pointer.y = pointer.lastY = y;
    pointer.vx = pointer.vy = 0;
    downAt = { x, y };
    grip = objects.grab(x, y);
    if (grip) {
      stage.dataset.cursor = "holding";
    } else if (e.pointerType === "touch") {
      // Could still turn out to be a scroll.
      touchStart = { x, y };
    } else {
      pointer.pouring = true;
      splash(x, y);
    }
    stage.setPointerCapture(e.pointerId);
  }

  function onMove(e: PointerEvent) {
    if (still.matches) return;
    const { x, y } = spot(e);
    if (!pointer.inside) {
      pointer.lastX = x;
      pointer.lastY = y;
      pointer.inside = true;
    }
    pointer.x = x;
    pointer.y = y;
    touched();
    grip?.move(x, y);
    if (touchStart && Math.hypot(x - touchStart.x, y - touchStart.y) > 7) {
      touchStart = null;
      pointer.pouring = true;
    }
    if (e.pointerType === "mouse" && !grip && !pointer.pouring) {
      stage.dataset.cursor = !onControl(e) && objects.over(x, y) ? "object" : "";
    }
  }

  function onUp(e: PointerEvent) {
    const { x, y } = spot(e);
    const tapped = Math.hypot(x - downAt.x, y - downAt.y) < 7;
    if (e.type === "pointerup" && tapped && (touchStart || grip)) {
      splash(x, y);
      dropAt = { x, y };
    }
    grip?.release();
    grip = null;
    touchStart = null;
    pointer.pouring = false;
    if (e.pointerType === "touch" || e.type === "pointerleave") pointer.inside = false;
    stage.dataset.cursor = "";
    touched();
  }

  function onLeave() {
    if (!pointer.pouring && !grip) pointer.inside = false;
  }

  const pixels = watchPixels(canvas, () => {
    const box = stage.getBoundingClientRect();
    const { across, down } = pixels.count(box.width, box.height, LEVELS[level].finest);
    if (Math.abs(box.width - width) > 0.5 || Math.abs(box.height - height) > 0.5 || across !== canvas.width || down !== canvas.height) resize();
  });
  const watcher = new IntersectionObserver((entries) => {
    const entry = entries[entries.length - 1];
    onScreen = entry.isIntersecting;
    if (onScreen) wake();
  });
  const onVisible = () => !document.hidden && wake();
  const onMotionChange = () => {
    turned = full ? 1 : 0;
    fluid.settle(movingHomes(), movingTide(), full);
    if (still.matches) thread.settle();
    fluid.growNeck(thread.risen);
    draw();
    wake();
  };

  resize();
  travel.onMove = followTravel;
  watcher.observe(stage);
  document.addEventListener("visibilitychange", onVisible);
  still.addEventListener("change", onMotionChange);
  stage.addEventListener("pointerdown", onDown);
  stage.addEventListener("pointermove", onMove);
  stage.addEventListener("pointerup", onUp);
  stage.addEventListener("pointercancel", onUp);
  stage.addEventListener("pointerleave", onLeave);

  return {
    pour(next) {
      full = next;
      demo = null;
      const box = tap.getBoundingClientRect();
      const bounds = stage.getBoundingClientRect();
      const x = box.left + box.width / 2 - bounds.left;
      const y = box.top + box.height / 2 - bounds.top;
      if (still.matches) {
        turned = full ? 1 : 0;
        fluid.settle(movingHomes(), movingTide(), full);
        draw();
        return;
      }
      flood = next ? { x, y, radius: 0, t: 0 } : null;
      drain = next ? null : { x: homes[0].x, y: homes[0].y, radius: diagonal() * 1.12, t: 0 };
      if (next) objects.burst(x, y, 900, diagonal());
      touched();
    },
    dispose() {
      gone = true;
      travel.onMove = null;
      cancelAnimationFrame(frame);
      pixels.stop();
      watcher.disconnect();
      document.removeEventListener("visibilitychange", onVisible);
      still.removeEventListener("change", onMotionChange);
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerup", onUp);
      stage.removeEventListener("pointercancel", onUp);
      stage.removeEventListener("pointerleave", onLeave);
      prints.forEach((print) => print.texture.dispose());
      fluid.dispose();
      objects.dispose();
      renderer.dispose();
    },
  };
}
