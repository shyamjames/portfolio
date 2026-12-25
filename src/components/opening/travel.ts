// Scrolling the home screen moves the name out of the way of a few words about its owner. On wide
// screens it slides from the middle to the left, on phones it leaves under the links, which stay
// where they are. The page and the ink both read their positions from here, so they never drift apart.

/** Everything that can move. */
export const PARTS = ["name", "jobs", "controls"] as const;
export type Part = (typeof PARTS)[number];

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How far a part has moved. */
export interface Move {
  x: number;
  y: number;
}

const HERE: Move = { x: 0, y: 0 };
/** The wide layout moves during this much scrolling, in screens, but at most this share of it all. */
const MOVING = { screens: 0.75, share: 0.8 };

const boxOf = (element: Element, bounds: DOMRect): Box => {
  const r = element.getBoundingClientRect();
  return { x: r.left - bounds.left, y: r.top - bounds.top, width: r.width, height: r.height };
};

const around = (boxes: Box[]): Box => {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) - x, height: Math.max(...boxes.map((b) => b.y + b.height)) - y };
};

export class Travel {
  /** `side`: the name moves to the left. `up`: it leaves under the links. `none`: there is no room for the words. */
  kind: "side" | "up" | "none" = "none";
  /** Where everything is before the first scroll. */
  readonly start = Object.fromEntries(PARTS.map((part) => [part, { x: 0, y: 0, width: 0, height: 0 }])) as Record<Part, Box>;
  /** The same with everything a part contains, for example the dates beside the jobs. */
  readonly reach = { ...this.start };
  /** Called whenever something has moved. */
  onMove: (() => void) | null = null;

  /** On phones the name fades out below `at`, over `soft` pixels, so it never runs through the links. */
  roof = { at: -1e4, soft: 1 };

  private end = Object.fromEntries(PARTS.map((part) => [part, HERE])) as Record<Part, Move>;
  private words: Box = this.start.name;
  private length = 1;
  private progress = -1;
  private target = 0;
  private stamp = 0;
  private still = window.matchMedia("(prefers-reduced-motion: reduce)");

  constructor(private home: HTMLElement, private stage: HTMLElement) {}

  /** 0 before the first scroll, 1 once the name has made room. */
  get eased() {
    const p = Math.max(0, this.progress);
    return this.kind === "side" ? p * p * (3 - 2 * p) : p;
  }

  get settled() {
    return this.progress === this.target;
  }

  /** Reads both layouts from the CSS. Leaves the page as it is before the first scroll; `show` puts it back. */
  measure() {
    const { home, stage } = this;
    this.write(0);
    const read = () => {
      const bounds = stage.getBoundingClientRect();
      return PARTS.map((part) => boxOf(stage.querySelector(`[data-part="${part}"]`)!, bounds));
    };
    const bounds = stage.getBoundingClientRect();
    read().forEach((box, i) => {
      this.start[PARTS[i]] = box;
      this.reach[PARTS[i]] = around([box, ...[...stage.querySelectorAll(`[data-part="${PARTS[i]}"] *`)].map((e) => boxOf(e, bounds)).filter((b) => b.width)]);
      this.end[PARTS[i]] = HERE;
    });
    const words = stage.querySelector<HTMLElement>("[data-intro]")!;
    this.words = boxOf(words, bounds);
    this.kind = !words.offsetWidth ? "none" : bounds.width / bounds.height <= 0.8 ? "up" : "side";
    this.roof = { at: -1e4, soft: 1 };

    if (this.kind === "side") {
      home.dataset.at = "end";
      read().forEach((box, i) => {
        const from = this.start[PARTS[i]];
        this.end[PARTS[i]] = { x: Math.round(box.x - from.x), y: Math.round(box.y - from.y) };
      });
      delete home.dataset.at;
      // The rest of the scroll holds the page still, so a fast scroll doesn't run past the words.
      this.length = Math.min(stage.offsetHeight * MOVING.screens, (home.offsetHeight - stage.offsetHeight) * MOVING.share);
    } else if (this.kind === "up") {
      const { name } = this.start;
      const links = boxOf(stage.querySelector('[data-part="top"]')!, bounds);
      const at = links.y + links.height + 2;
      // Before the first scroll the greeting is still clear of it.
      this.roof = { at, soft: Math.min(18, Math.max(4, this.reach.name.y - at)) };
      // Far enough for the first of the words to show completely.
      const lift = Math.round(name.y + name.height + 48 - at);
      this.end.name = { x: 0, y: -lift };
      // One pixel of scroll is one pixel of movement, like the page itself.
      this.length = lift;
    }
    this.length = Math.max(1, this.length);
    const { at, soft } = this.roof;
    if (this.kind === "up") stage.style.setProperty("--roof", `linear-gradient(transparent ${at.toFixed(1)}px, #000 ${(at + soft).toFixed(1)}px)`);
    else stage.style.removeProperty("--roof");
  }

  show() {
    this.write(this.eased);
  }

  /** Follows the scroll. Safe to call twice in a frame. */
  step(now: number) {
    if (now === this.stamp) return;
    const dt = Math.min(1 / 30, Math.max(0, (now - this.stamp) / 1000));
    this.stamp = now;
    const before = this.progress;
    const raw = this.kind === "none" ? 0 : Math.min(1, Math.max(0, -this.home.getBoundingClientRect().top / this.length));
    this.target = this.still.matches ? Math.round(raw) : raw;
    if (before < 0 || this.kind !== "side" || this.still.matches) {
      this.progress = this.target;
    } else {
      // A little weight, so the steps of a mouse wheel look smooth. The end hurries, before the page moves on.
      const next = before + (this.target - before) * (1 - Math.exp(-dt * (this.target >= 1 ? 25 : 10)));
      this.progress = Math.abs(next - this.target) < 0.0008 ? this.target : next;
    }
    if (this.progress === before) return;
    this.show();
    this.onMove?.();
  }

  moveOf(part: Part, t = this.eased): Move {
    const to = this.end[part];
    return { x: to.x * t, y: to.y * t };
  }

  /** Where the parts rest at the end, so nothing is drawn behind their text. */
  resting(): Box[] {
    return (["jobs", "controls"] as const).map((part) => {
      const { x, y } = this.end[part];
      const box = this.reach[part];
      return { ...box, x: box.x + x, y: box.y + y };
    });
  }

  /** The name lies over the words like a lid: they show from `at` on, softly over `soft` pixels. */
  uncover(t = this.eased) {
    const { name } = this.start;
    const move = this.moveOf("name", t);
    if (this.kind === "up") return { down: true, at: name.y + move.y + name.height + 8, soft: 40, shown: Math.min(1, t * 5) };
    const right = (m: Move) => name.x + m.x + name.width + 16;
    const soft = Math.min(90, Math.max(8, this.words.x - right(this.end.name)));
    return { down: false, at: right(move), soft, shown: Math.min(1, t * 4) };
  }

  /** Scrolls to the state in which a focused link beside the name can be seen. */
  reveal(target: Element) {
    if (this.kind === "none" || this.eased >= 1 || !target.matches(":focus-visible") || !target.closest("[data-intro]")) return;
    window.scrollTo({ top: this.home.getBoundingClientRect().top + window.scrollY + this.length });
  }

  private write(t: number) {
    const { style } = this.stage;
    for (const part of PARTS) {
      const { x, y } = this.moveOf(part, t);
      if (x || y) style.setProperty(`--${part}-move`, `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`);
      else style.removeProperty(`--${part}-move`);
    }
    const { down, at, soft, shown } = this.uncover(t);
    const from = at - (down ? this.words.y : this.words.x);
    style.setProperty("--uncover", t >= 1 ? "none" : `linear-gradient(to ${down ? "bottom" : "right"}, transparent ${from.toFixed(1)}px, #000 ${(from + soft).toFixed(1)}px)`);
    style.setProperty("--shown", this.kind === "none" ? "0" : shown.toFixed(3));
    this.stage.toggleAttribute("data-told", t > 0.7);
  }
}
