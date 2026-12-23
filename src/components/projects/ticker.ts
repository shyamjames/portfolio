// One animation loop for everything below the opening. It only runs while something is on
// screen, and it stops a while after the last scroll or pointer move.

type Frame = (dt: number, time: number) => void;

const REST_AFTER = 12;
const active = new Set<Frame>();
let request = 0;
let last = 0;
let time = 0;
let lastInput = 0;
let listening = false;

function tick(now: number) {
  request = 0;
  const dt = Math.min(last ? (now - last) / 1000 : 1 / 60, 1 / 30);
  last = now;
  time += dt;
  active.forEach((frame) => frame(dt, time));
  if (active.size && (now - lastInput) / 1000 < REST_AFTER) request = requestAnimationFrame(tick);
  else last = 0;
}

function wake() {
  lastInput = performance.now();
  if (!request && active.size) request = requestAnimationFrame(tick);
}

/** Calls `frame` on every animation frame while `element` is near the screen. */
export function animate(element: Element, frame: Frame) {
  if (!listening) {
    listening = true;
    window.addEventListener("scroll", wake, { passive: true });
    window.addEventListener("pointermove", wake, { passive: true });
    window.addEventListener("resize", wake);
  }
  const watcher = new IntersectionObserver(
    (entries) => {
      // Several updates can arrive together; only the newest is still true.
      if (entries[entries.length - 1].isIntersecting) active.add(frame);
      else active.delete(frame);
      wake();
    },
    { rootMargin: "20% 0px" },
  );
  watcher.observe(element);
  return () => {
    watcher.disconnect();
    active.delete(frame);
  };
}

/** One step from `shown` towards `target`, with a little weight. Hurries at the end, before the page moves on. */
export const follow = (shown: number, target: number, dt: number, rate: number) =>
  shown + (target - shown) * (1 - Math.exp(-dt * (target >= 1 ? rate * 2.5 : rate)));

export const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)");
