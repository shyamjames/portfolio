// The floor plan, in metres. x runs left to right, z from the far wall (minus) to the entrance (plus).

export const HALF_X = 12;
export const HALF_Z = 8;
export const HEIGHT = 4.4;

export interface Block {
  x: number;
  z: number;
  /** Half sizes. */
  w: number;
  d: number;
  h: number;
}

/** Two walls standing free in the room. */
export const PARTITIONS: Block[] = [
  { x: -4.2, z: -1.5, w: 0.16, d: 3, h: HEIGHT - 1 },
  { x: 4.2, z: -1.5, w: 0.16, d: 3, h: HEIGHT - 1 },
];

/** Benches shaped like space bars. */
export const BENCHES: Block[] = [
  { x: -2, z: 1.7, w: 1.15, d: 0.34, h: 0.46 },
  { x: -8.2, z: 0.4, w: 0.34, d: 1.05, h: 0.46 },
];

/** Holds the big pointer. */
export const PLINTH: Block = { x: 8.2, z: 0.4, w: 0.46, d: 0.46, h: 0.95 };

export const SOLID = [...PARTITIONS, ...BENCHES, PLINTH];

export interface Spot {
  x: number;
  z: number;
  /** Direction the picture faces, as a turn around the vertical axis. 0 faces the entrance. */
  turn: number;
  /** Largest width and height. */
  w: number;
  h: number;
}

const E = Math.PI / 2;

/** In walking order: straight ahead first, then round the room to the right. */
export const SPOTS: Spot[] = [
  { x: 0, z: -HALF_Z, turn: 0, w: 3.5, h: 2.35 },
  { x: 4.04, z: -1.5, turn: -E, w: 2.4, h: 1.8 },
  { x: 8, z: -HALF_Z, turn: 0, w: 2.5, h: 1.9 },
  { x: 4.36, z: -1.5, turn: E, w: 2.4, h: 1.8 },
  { x: HALF_X, z: -3.4, turn: -E, w: 2.4, h: 1.9 },
  { x: HALF_X, z: 2.6, turn: -E, w: 2.4, h: 1.9 },
  { x: 7, z: HALF_Z, turn: Math.PI, w: 2.4, h: 1.9 },
  { x: -7, z: HALF_Z, turn: Math.PI, w: 2.4, h: 1.9 },
  { x: -HALF_X, z: 2.6, turn: E, w: 2.4, h: 1.9 },
  { x: -HALF_X, z: -3.4, turn: E, w: 2.4, h: 1.9 },
  { x: -4.36, z: -1.5, turn: -E, w: 2.4, h: 1.8 },
  { x: -8, z: -HALF_Z, turn: 0, w: 2.5, h: 1.9 },
  { x: -4.04, z: -1.5, turn: E, w: 2.4, h: 1.8 },
];

export const EYE_LEVEL = 1.78;

/** Ink holes in the floor. Stepping into one brings you out of the other. */
export const HOLES = [
  { x: -9.2, z: 5 },
  { x: 9.2, z: -5 },
];

/** The hole in the entrance wall leads back to the site. */
export const EXIT = { x: 0, z: HALF_Z };
export const START = { x: 0, z: 3.6 };

/** Keeps a round body out of the walls and furniture. */
export function collide(p: { x: number; z: number }, r: number) {
  for (const b of SOLID) {
    const nx = Math.min(b.x + b.w, Math.max(b.x - b.w, p.x));
    const nz = Math.min(b.z + b.d, Math.max(b.z - b.d, p.z));
    const dx = p.x - nx;
    const dz = p.z - nz;
    const d = Math.hypot(dx, dz);
    if (d >= r) continue;
    if (d > 1e-4) {
      p.x = nx + (dx / d) * r;
      p.z = nz + (dz / d) * r;
    } else if (b.w - Math.abs(p.x - b.x) < b.d - Math.abs(p.z - b.z)) p.x = b.x + Math.sign(p.x - b.x || 1) * (b.w + r);
    else p.z = b.z + Math.sign(p.z - b.z || 1) * (b.d + r);
  }
  p.x = Math.min(HALF_X - r, Math.max(r - HALF_X, p.x));
  p.z = Math.min(HALF_Z - r, Math.max(r - HALF_Z, p.z));
}

/** How far along the line from a to b the view stays clear, 0 to 1. */
export function clear(ax: number, az: number, bx: number, bz: number, pad = 0.3) {
  let t = 1;
  const dx = bx - ax;
  const dz = bz - az;
  const limit = (a: number, d: number, half: number) => {
    if (d > 0) t = Math.min(t, (half - pad - a) / d);
    if (d < 0) t = Math.min(t, (pad - half - a) / d);
  };
  limit(ax, dx, HALF_X);
  limit(az, dz, HALF_Z);
  for (const b of PARTITIONS) {
    let near = 0;
    let far = 1;
    for (const [a, d, c, half] of [[ax, dx, b.x, b.w + pad], [az, dz, b.z, b.d + pad]]) {
      if (Math.abs(d) < 1e-6) {
        if (Math.abs(a - c) > half) far = -1;
        continue;
      }
      const one = (c - half - a) / d;
      const two = (c + half - a) / d;
      near = Math.max(near, Math.min(one, two));
      far = Math.min(far, Math.max(one, two));
    }
    if (near < far && near > 0) t = Math.min(t, near);
  }
  return Math.max(0, t);
}
