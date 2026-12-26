// The floor plans, in metres. A plan follows from the number of pictures alone, so a new photo never
// needs a change here. x runs left to right, z from the far wall (minus) to the entrance (plus).

/** With more pictures than this, another room opens. */
export const ROOM_LIMIT = 14;
export const HEIGHT = 4.4;
export const EYE_LEVEL = 1.78;
/** How far the visitor stands from a picture after looking at it. */
export const STEP_BACK = 1.9;

export interface Point {
  x: number;
  z: number;
}

export interface Block extends Point {
  /** Half sizes. */
  w: number;
  d: number;
  h: number;
}

export interface Spot extends Point {
  /** Direction the picture faces, as a turn around the vertical axis. 0 faces the entrance. */
  turn: number;
  /** Largest width and height. */
  w: number;
  h: number;
}

export interface Plan {
  /** Half the size of the room. */
  half: Point;
  /** Walls standing free in the room. */
  partitions: Block[];
  /** Benches shaped like space bars. */
  benches: Block[];
  /** Holds the bucket of paint. */
  plinth: Block;
  /** Everything to walk around. */
  solid: Block[];
  /** In walking order: straight ahead first, then round the room to the right. */
  spots: Spot[];
  /** Ink holes in the floor: the way to the room before this one, and to the one after it. */
  holes: [Point, Point];
  /** The hole in the entrance wall leads back to the site. */
  exit: Point;
  start: Point;
}

/** How many pictures hang in each room. 15 make 8 and 7, so no room is left almost empty. */
export function split(count: number) {
  const rooms = Math.max(1, Math.ceil(count / ROOM_LIMIT));
  return Array.from({ length: rooms }, (_, i) => Math.floor(count / rooms) + (i < count % rooms ? 1 : 0));
}

/** The ones to load before anything else. */
export const firstRoom = <T>(pictures: T[]) => pictures.slice(0, split(pictures.length)[0]);

const E = Math.PI / 2;
const PICTURE = { w: 2.4, h: 2.3 };

/** The room for this many pictures, 1 to ROOM_LIMIT. */
export function plan(count: number): Plan {
  // Two free walls with a picture on each side, once there is enough to hang.
  const divided = count >= 9;
  const walls = count - (divided ? 4 : 0);
  // The far wall takes one or three, the sides one or two each, and the entrance wall the rest.
  const far = walls >= 5 ? 3 : 1;
  const sides = walls - far >= 5 ? 2 : 1;
  const right = Math.min(sides, walls - far);
  const left = Math.min(sides, walls - far - right);
  const front = walls - far - right - left;

  const x = divided ? (front > 2 ? 13 : 12) : far > 1 ? 8.5 : 6.5;
  const z = divided ? (sides > 1 ? 8 : 6.6) : sides > 1 ? 7.5 : 6;
  // Distances of the full-sized room, in proportion to this one.
  const sx = x / 12;
  const sz = z / 8;

  const partitions = divided ? [-1, 1].map((s) => ({ x: s * 4.2 * sx, z: -1.5 * sz, w: 0.16, d: 3 * sz, h: HEIGHT - 1 })) : [];
  const benches = [{ x: divided ? -8.2 * sx : 3.2 - x, z: divided ? 0.4 : 0, w: 0.34, d: 1.05, h: 0.46 }];
  // The smallest room has no space for a second one.
  if (far > 1) benches.unshift({ x: divided ? -2 * sx : -1.7, z: divided ? 1.7 * sz : -0.2, w: 1.15, d: 0.34, h: 0.46 });
  // Small rooms have it nearer to the middle, out of the way of every picture.
  const plinth = { x: divided ? 8.2 * sx : 3, z: divided ? 0.4 : 1.3, w: 0.46, d: 0.46, h: 0.95 };

  const side = (s: number, n: number): Spot[] => {
    const at = n > 1 ? [-3.4 * sz, 2.6 * sz] : [divided ? -1.2 : 0];
    // The tour runs away from the entrance on the left and towards it on the right.
    return (s > 0 ? at : at.reverse()).slice(0, n).map((along) => ({ x: s * x, z: along, turn: -s * E, ...PICTURE }));
  };
  const wing = (s: number): Spot[] => (far > 1 ? [{ x: s * (divided ? 8 * sx : 5.5), z: -z, turn: 0, w: 2.5, h: 2.3 }] : []);
  const across = divided ? (front > 2 ? [9.7, 4.9, -7.2] : [7, -7]) : far > 1 ? [5.2, -5.2] : [4, -4];
  const hung = (s: number, face: number): Spot[] =>
    divided ? [{ x: s * (4.2 * sx - face * 0.16), z: -1.5 * sz, turn: -s * face * E, ...PICTURE }] : [];

  return {
    half: { x, z },
    partitions,
    benches,
    plinth,
    solid: [...partitions, ...benches, plinth],
    spots: [
      { x: 0, z: -z, turn: 0, w: 3.5, h: 2.7 },
      ...hung(1, 1),
      ...wing(1),
      ...hung(1, -1),
      ...side(1, right),
      ...across.slice(0, front).map((along) => ({ x: along, z, turn: Math.PI, ...PICTURE })),
      ...side(-1, left),
      ...hung(-1, -1),
      ...wing(-1),
      ...hung(-1, 1),
    ],
    holes: divided
      ? [{ x: -9.2 * sx, z: 5 * sz }, { x: 9.2 * sx, z: (sides > 1 ? -5 : -4.4) * sz }]
      : [{ x: 1.7 - x, z: 0.52 * z }, { x: x - 1.6, z: (sides > 1 ? -0.62 : -0.55) * z }],
    exit: { x: 0, z },
    start: { x: 0, z: z - 4.4 },
  };
}

/** Keeps a round body out of the walls and furniture. */
export function collide({ half, solid }: Plan, p: Point, r: number) {
  for (const b of solid) {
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
  p.x = Math.min(half.x - r, Math.max(r - half.x, p.x));
  p.z = Math.min(half.z - r, Math.max(r - half.z, p.z));
}

/** How far along the line from a to b the view stays clear, 0 to 1. */
export function clear({ half, partitions }: Plan, ax: number, az: number, bx: number, bz: number, pad = 0.3) {
  let t = 1;
  const dx = bx - ax;
  const dz = bz - az;
  const limit = (a: number, d: number, edge: number) => {
    if (d > 0) t = Math.min(t, (edge - pad - a) / d);
    if (d < 0) t = Math.min(t, (pad - edge - a) / d);
  };
  limit(ax, dx, half.x);
  limit(az, dz, half.z);
  for (const b of partitions) {
    let near = 0;
    let far = 1;
    for (const [a, d, c, edge] of [[ax, dx, b.x, b.w + pad], [az, dz, b.z, b.d + pad]]) {
      if (Math.abs(d) < 1e-6) {
        if (Math.abs(a - c) > edge) far = -1;
        continue;
      }
      const one = (c - edge - a) / d;
      const two = (c + edge - a) / d;
      near = Math.max(near, Math.min(one, two));
      far = Math.min(far, Math.max(one, two));
    }
    if (near < far && near > 0) t = Math.min(t, near);
  }
  return Math.max(0, t);
}
