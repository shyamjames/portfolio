import * as THREE from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import type { Photo, Tone } from "@/data/gallery";
import { disc, hatch, rounded, shape } from "../projects/pen";
import { makeBucket, makePointer, raw, type Floater } from "./bucket";
import { BUCKETS, LOOKS, type Look } from "./look";
import { EYE_LEVEL, HEIGHT, type Block, type Plan, type Spot } from "./room";
import { floorFragment, holeFragment, roomVertex, thingFragment, wallFragment } from "./shaders";

/** The most things that stand in a room, so every floor can share one shader. */
const BLOCKS = 5;

export interface Picture {
  /** Counted through all rooms. */
  index: number;
  photo: Photo | null;
  spot: Spot;
  w: number;
  h: number;
  paper: THREE.MeshBasicMaterial;
  /** Set once somebody asked for the photo to hang here. */
  hung?: Promise<void>;
}

export interface Room {
  group: THREE.Group;
  pictures: Picture[];
  floater: Floater;
}

export interface Order {
  tone: Tone;
  plan: Plan;
  photos: (Photo | null)[];
  /** Number of the first picture. */
  first: number;
  /** Painted on the floor by the holes, when they lead to other rooms. */
  signs?: [string, string];
  /** Whether there is another collection for the bucket to lead to. */
  bucket: boolean;
  still: boolean;
  clock: THREE.IUniform<number>;
  shadow: THREE.IUniform<THREE.Vector3>;
  fonts: { text: string; display: string };
}

/**
 * Keeps photos crisp when they are shown smaller than they are. The graphics card would take its half-sized
 * copy; this reads the next sharper one at four places in every pixel instead, so nothing flickers either.
 */
function crisp(material: THREE.MeshBasicMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      /* glsl */ `
#ifdef USE_MAP
  vec2 across = dFdx(vMapUv);
  vec2 down = dFdy(vMapUv);
  vec2 texels = vec2(textureSize(map, 0));
  // Shown at full size or larger, one place is enough.
  float spread = clamp(max(length(across * texels), length(down * texels)) - 1.0, 0.0, 1.0);
  across *= spread;
  down *= spread;
  diffuseColor *= 0.25 * (
    texture2D(map, vMapUv + across * 0.125 + down * 0.375, -1.0) +
    texture2D(map, vMapUv - across * 0.125 - down * 0.375, -1.0) +
    texture2D(map, vMapUv + across * 0.375 - down * 0.125, -1.0) +
    texture2D(map, vMapUv - across * 0.375 + down * 0.125, -1.0));
#endif`,
    );
  };
  return material;
}

/** What hangs in a frame until there is a photo for it. */
export function placeholder(index: number, tone: Tone, font: string) {
  const { ink, paints } = LOOKS[tone];
  const color = tone === "color";
  const wide = isWide(index);
  const canvas = document.createElement("canvas");
  canvas.width = wide ? 900 : 600;
  canvas.height = wide ? 600 : 780;
  const ctx = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  const pick = (i: number) => (color ? paints[(index + i) % paints.length] : "#f8f6f4");
  const ground = h * 0.7;
  if (color) {
    const sky = ctx.createLinearGradient(0, 0, 0, ground);
    sky.addColorStop(0, `${pick(3)}99`);
    sky.addColorStop(1, `${pick(1)}33`);
    ctx.fillStyle = "#fbf6ee";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = sky;
  } else ctx.fillStyle = "#e9e6e3";
  ctx.fillRect(0, 0, w, h);
  shape(ctx, disc(w * 0.72, h * 0.27, h * 0.09), pick(0), 5, ink);
  const hill = new Path2D(`M0 ${ground} L${w * 0.24} ${h * 0.32} L${w * 0.42} ${h * 0.56} L${w * 0.58} ${h * 0.4} L${w} ${ground} Z`);
  shape(ctx, hill, pick(2), 5, ink);
  hatch(ctx, hill, { x: w * 0.24, y: h * 0.32, w: w * 0.24, h: h * 0.4 }, 16, 4, ink);
  shape(ctx, rounded(-10, ground, w + 20, h, 0), color ? "#fbf6ee" : "#f8f6f4", 5, ink);
  ctx.fillStyle = ink;
  ctx.font = `650 ${h * 0.062}px ${font}`;
  ctx.textAlign = "center";
  ctx.fillText("Photo coming soon", w / 2, h * 0.87);
  return canvas;
}
const isWide = (index: number) => index % 3 !== 1;

export function buildRoom({ tone, plan, photos, first, signs, bucket, still, clock, shadow, fonts }: Order): Room {
  const look: Look = LOOKS[tone];
  const { half, partitions, benches, plinth, solid, spots, holes, exit } = plan;
  const group = new THREE.Group();
  const size = { value: new THREE.Vector2(half.x, half.z) };
  const colors = { uPaper: { value: raw(look.paper) }, uInk: { value: raw(look.ink) }, uShade: { value: raw(look.shade) }, uDark: { value: raw(look.dark) } };
  const painted = tone === "color";

  const surface = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines = {}) =>
    new THREE.ShaderMaterial({ vertexShader: roomVertex, fragmentShader, uniforms: { ...colors, ...uniforms }, defines, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const drips = (top: number, long: number) =>
    surface(wallFragment, { uTime: clock, uTop: { value: top }, uDrips: { value: long }, uHalf: size, uPaint: { value: look.paints.map(raw) } }, painted ? { PAINTED: 1 } : {});
  const wallMaterial = drips(HEIGHT, 1);
  const partitionMaterial = drips(HEIGHT - 1, 0);
  const blocks = Array.from({ length: BLOCKS }, (_, i) => {
    const b = solid[i];
    return b ? new THREE.Vector4(b.x, b.z, b.w, b.d) : new THREE.Vector4(999, 999, 0, 0);
  });
  const floorMaterial = surface(
    floorFragment,
    { uHalf: size, uPlayer: shadow, uBlocks: { value: blocks }, uFloor: { value: raw(look.floor) }, uSeam: { value: raw(look.seam) }, uGrain: { value: look.grain } },
    { BLOCKS },
  );
  const thing = (tint: string, light: number) => surface(thingFragment, { uTint: { value: raw(tint) }, uTone: { value: light } });
  const seat = thing(look.seat, 1);
  const legs = thing(look.legs, 0.78);
  const stand = thing(look.plinth, 1);
  const black = thing(look.paper, 0.04);
  const line = new LineMaterial({ color: look.ink, linewidth: 2.2 });

  const outline = (geometry: THREE.BufferGeometry, parent: THREE.Object3D) => {
    const edges = new THREE.EdgesGeometry(geometry, 20);
    parent.add(new LineSegments2(new LineSegmentsGeometry().fromEdgesGeometry(edges), line));
    edges.dispose();
  };
  /** Geometry sits at its real place in the room, so the pen strokes line up everywhere. */
  const block = (b: Block, material: THREE.Material, base = 0) => {
    const geometry = new THREE.BoxGeometry(b.w * 2, b.h, b.d * 2).translate(b.x, base + b.h / 2, b.z);
    const mesh = new THREE.Mesh(geometry, material);
    group.add(mesh);
    outline(geometry, mesh);
  };

  // ---- Walls, floor and furniture. Paint comes from further up than you can see.
  const high = HEIGHT + (painted ? 1.6 : 0);
  const wall = (length: number, turn: number, x: number, z: number) => {
    const geometry = new THREE.PlaneGeometry(length, high).translate(0, high / 2, 0).rotateY(turn).translate(x, 0, z);
    const mesh = new THREE.Mesh(geometry, wallMaterial);
    group.add(mesh);
    outline(geometry, mesh);
  };
  wall(half.x * 2, 0, 0, -half.z);
  wall(half.x * 2, Math.PI, 0, half.z);
  wall(half.z * 2, -Math.PI / 2, half.x, 0);
  wall(half.z * 2, Math.PI / 2, -half.x, 0);
  group.add(new THREE.Mesh(new THREE.PlaneGeometry(half.x * 2, half.z * 2).rotateX(-Math.PI / 2), floorMaterial));
  for (const b of partitions) block(b, partitionMaterial);
  for (const b of benches) {
    block({ ...b, h: 0.13 }, seat, b.h - 0.13);
    const across = b.w > b.d;
    for (const s of [-1, 1]) {
      const leg = across ? { x: b.x + s * (b.w - 0.16), z: b.z, w: 0.05, d: b.d - 0.06 } : { x: b.x, z: b.z + s * (b.d - 0.16), w: b.w - 0.06, d: 0.05 };
      block({ ...leg, h: b.h - 0.13 }, legs);
    }
  }
  block(plinth, stand);
  const floater = bucket ? makeBucket({ ...colors, uTime: clock, uTint: { value: raw(LOOKS.bw.paper) } }, look.ink, BUCKETS[tone], still) : makePointer(stand, outline, still);
  floater.object.position.set(plinth.x, plinth.h, plinth.z);
  group.add(floater.object);

  // ---- Frames. The photos arrive later.
  const pictures = photos.map((photo, i): Picture => {
    const spot = spots[i];
    const index = first + i;
    const ratio = photo ? photo.width / photo.height : isWide(i) ? 900 / 600 : 600 / 780;
    const w = Math.min(spot.w, spot.h * ratio);
    const h = w / ratio;
    const holder = new THREE.Group();
    const frame = new THREE.BoxGeometry(w + 0.34, h + 0.34, 0.07).translate(0, 0, 0.035);
    holder.add(new THREE.Mesh(frame, black));
    outline(frame, holder);
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.22, h + 0.22), new THREE.MeshBasicMaterial({ color: 0xf8f6f4 }));
    mat.position.z = 0.073;
    const paper = crisp(new THREE.MeshBasicMaterial({ color: look.empty }));
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), paper);
    mesh.position.z = 0.078;
    mesh.userData.index = index;
    holder.add(mat, mesh);
    holder.position.set(spot.x, EYE_LEVEL, spot.z);
    holder.rotation.y = spot.turn;
    group.add(holder);
    return { index, photo, spot, w, h, paper };
  });

  // ---- Ink holes
  const hole = (width: number, seed: number) => {
    const material = new THREE.ShaderMaterial({ vertexShader: roomVertex, fragmentShader: holeFragment, transparent: true, uniforms: { ...colors, uTime: clock, uSeed: { value: seed } } });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width), material);
    group.add(mesh);
    return mesh;
  };
  holes.forEach((h, i) => {
    const mesh = hole(1.9, i * 5);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(h.x, 0.012, h.z);
    if (signs) group.add(sign(signs[i], look.ink, fonts.display, h.x, h.z + 1.3));
  });
  const way = hole(2.9, 3);
  way.rotation.y = Math.PI;
  way.position.set(exit.x, 1.28, exit.z - 0.02);

  return { group, pictures, floater };
}

/** Words painted on the floor, to be read on the way in. */
function sign(words: string, ink: string, font: string, x: number, z: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = ink;
  ctx.font = `184px ${font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(words, 512, 136);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  mesh.position.set(x, 0.01, z);
  return mesh;
}
