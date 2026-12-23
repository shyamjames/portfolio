// The line beside the jobs. It is ink as well: it climbs out of the pool below, a drop runs back
// down it now and then, and it swings like a string when the pointer crosses it.

export interface Pointer {
  x: number;
  y: number;
  inside: boolean;
  pouring: boolean;
}

const HALF = 1.6;
/** How far the string follows the pointer before it slips off. */
const REACH = 30;
const DROP_EVERY = 5.5;
const DROP_FALL = 1.35;

/** Swells past its size and settles. */
const pop = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2));

/** Positions are CSS pixels with y pointing down. */
export class Thread {
  x = 0;
  /** The upper end. */
  tip = 0;
  half = 0;
  /** 0 to 1: how far it has climbed. */
  risen = 0;
  /** One per job, and last the drop that runs down. */
  beads: { y: number; radius: number }[] = [];
  /** Held still at `from` and `to`, pulled sideways by `amount` at `at`. */
  pluck = { from: 0, to: 1, at: 0.5, amount: 0 };

  private stops: number[] = [];
  private radius = 0;
  private surface = 0;
  private foot = 0;
  private speed = 0;
  private held = false;
  private rested = 0;
  private lastY = 0;
  private lastAway = 0;
  private lastSide: number | null = null;

  /**
   * `stops` are the heights of the dots, top first; `surface` is where the pool begins, and `foot`
   * where the line has widened too much to swing.
   */
  place(x: number, stops: number[], radius: number, surface: number, foot: number) {
    this.x = x;
    this.stops = stops;
    this.radius = radius;
    this.surface = surface;
    this.foot = foot;
    this.half = stops.length ? HALF : 0;
    this.pluck.amount = this.speed = 0;
    this.held = false;
    this.lastSide = null;
    this.beads = [...stops, 0].map((y) => ({ y, radius: 0 }));
  }

  /** Takes the line along while the page scrolls, without starting over. */
  move(x: number, surface: number, foot: number) {
    this.x = x;
    this.surface = surface;
    this.foot = foot;
  }

  /** The finished drawing, for people who prefer no motion. */
  settle() {
    this.risen = 1;
    this.pluck.amount = this.speed = 0;
    this.tip = this.stops[0] ?? 0;
    this.stops.forEach((_, i) => (this.beads[i].radius = this.radius));
  }

  /** `age` runs in seconds since the start; `time` slows down when the page rests. */
  update(dt: number, time: number, age: number, pointer: Pointer) {
    if (!this.stops.length) return;
    const top = this.stops[0];
    const rise = Math.min(1, Math.max(0, (age - 0.5) / 1.3));
    const eased = rise * rise * (3 - 2 * rise);
    this.risen = eased;
    // It sets off from under the pool, so nothing shows before the ink is there.
    const start = this.surface + 160;
    this.tip = start + (top - start) * eased;
    this.stops.forEach((y, i) => {
      // Each dot opens as the line gets there.
      const reached = (start - y) / (start - top);
      const at = 0.5 + 1.3 * (0.5 - Math.sin(Math.asin(1 - 2 * reached) / 3));
      this.beads[i].radius = this.radius * pop((age - at) / 0.45);
    });

    const drop = this.beads[this.beads.length - 1];
    const fall = ((time - 3.2) % DROP_EVERY) / DROP_FALL;
    drop.radius = time > 3.2 && fall < 1 ? this.radius * 0.72 : 0;
    drop.y = top + (this.surface + this.radius * 2 - top) * Math.pow(Math.max(0, fall), 1.9);

    this.swing(dt, pointer, rise === 1);
  }

  private swing(dt: number, pointer: Pointer, ready: boolean) {
    const { pluck } = this;
    const away = pointer.x - this.x;
    const present = ready && (pointer.inside || pointer.pouring);
    const side = Math.sign(away) || 1;

    if (present && !this.held && this.lastSide !== null && side !== this.lastSide) {
      const ends = [...this.stops, this.foot];
      const i = ends.findIndex((y, n) => pointer.y > y && pointer.y < (ends[n + 1] ?? -1));
      if (i >= 0) {
        pluck.from = ends[i];
        pluck.to = ends[i + 1];
        this.held = true;
        this.rested = 0;
      }
    }
    this.lastSide = present ? side : null;

    if (this.held) {
      const length = pluck.to - pluck.from;
      const reach = Math.min(REACH, length * 0.28);
      pluck.at = Math.min(pluck.to - length * 0.2, Math.max(pluck.from + length * 0.2, pointer.y));
      pluck.amount = Math.max(-reach, Math.min(reach, away));
      this.speed = 0;
      // It also slips off a pointer that stops moving.
      this.rested = Math.abs(pointer.y - this.lastY) + Math.abs(away - this.lastAway) < 0.5 ? this.rested + dt : 0;
      this.lastY = pointer.y;
      this.lastAway = away;
      if (!present || Math.abs(away) >= reach || this.rested > 0.35) this.held = false;
      return;
    }
    // Small steps keep the spring steady when a frame takes long.
    for (let i = 0; i < 4; i++) {
      this.speed += (-1500 * pluck.amount - 7 * this.speed) * (dt / 4);
      pluck.amount += this.speed * (dt / 4);
    }
    if (Math.abs(pluck.amount) < 0.05 && Math.abs(this.speed) < 1) pluck.amount = this.speed = 0;
  }

  /** Still swinging, so the page should keep drawing. */
  get moving() {
    return this.held || this.pluck.amount !== 0;
  }
}
