import * as THREE from "three";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { watchPixels } from "@/components/pixels";
import type { Photo, Tone } from "@/data/gallery";
import { raw } from "./bucket";
import { buildRoom, placeholder, type Picture, type Room } from "./build";
import { download } from "./downloads";
import { BUCKETS, LOOKS } from "./look";
import { drawPlayer, type View } from "./player";
import { EYE_LEVEL, STEP_BACK, clear, collide, plan, split, type Plan, type Point } from "./room";
import { screenVertex, washFragment } from "./shaders";

const REST_AFTER = 20;
const RADIUS = 0.34;
const WALK = 3.1;
const RUN = 5.2;
/** Character canvas units to metres. */
const UNIT = 0.0057;
const CARD = { w: 300, h: 420, feet: 398 };
/** Sizes the character's drawing comes in, in pixels per unit. It is redrawn larger when the camera comes closer. */
const SHEETS = [1.5, 2, 2.7, 3.6];
/** How near the bucket is within reach. */
const ARM = 2.1;
/** Seconds the paint takes to cover the screen, and to run off it. */
const SPLASH = 0.85;
const RUNOFF = 1.5;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export interface Options {
  canvas: HTMLCanvasElement;
  /** Null hangs a blank frame. A collection without anything has no rooms. */
  photos: Record<Tone, (Photo | null)[]>;
  /** Pixels at the bottom of the canvas that the caption covers. */
  covered(): number;
  still: boolean;
  signal: AbortSignal;
  /** The picture within reach, the bucket, or null. Pictures are counted through all rooms, colour last. */
  near(what: number | "bucket" | null): void;
  /** The picture being looked at up close, or null. */
  look(index: number | null): void;
  /** The visitor is now among these photos. */
  among(tone: Tone): void;
  moved(): void;
  leave(): void;
  fail(): void;
  /** The first room is drawn and every photo hangs in it. */
  loaded(): void;
  /** The photos of all other rooms have arrived too. */
  complete(): void;
}

export interface World {
  /** The visitor can see the room from now on. */
  open(): void;
  /** Something else covers the room, so keys and time do nothing in it. */
  pause(on: boolean): void;
  /** Joystick, each axis from -1 to 1, y pointing down. */
  stick(x: number, y: number): void;
  look(index: number | null): void;
  step(by: number): void;
  /** Through the bucket, to the other collection. */
  dip(): void;
}

/** One room of a collection. It is built when somebody is about to walk in. */
interface Place {
  tone: Tone;
  plan: Plan;
  photos: (Photo | null)[];
  first: number;
  signs?: [string, string];
  /** The rooms its two holes lead to. A single room leads to itself. */
  ways: [number, number];
  room?: Room;
}

/** Splits both collections into rooms. */
function layOut(all: Options["photos"]) {
  const places: Place[] = [];
  let first = 0;
  for (const tone of ["bw", "color"] as const) {
    if (!all[tone].length) continue;
    const sizes = split(all[tone].length);
    const start = places.length;
    const rooms = sizes.length;
    let taken = 0;
    sizes.forEach((size, i) => {
      const [before, after] = [(i + rooms - 1) % rooms, (i + 1) % rooms];
      places.push({
        tone,
        plan: plan(size),
        photos: all[tone].slice(taken, taken + size),
        first: first + taken,
        signs: rooms > 1 ? [`Room ${before + 1}`, `Room ${after + 1}`] : undefined,
        ways: [start + before, start + after],
      });
      taken += size;
    });
    first += taken;
  }
  return places;
}

export function startWorld(options: Options): World {
  const { canvas, still, signal } = options;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 60);
  const style = getComputedStyle(canvas);
  const fonts = { text: style.fontFamily, display: style.getPropertyValue("--font-display") || style.fontFamily };
  const clock = { value: 0 };

  // ---- Rooms
  const places = layOut(options.photos);
  let here = places[0];
  /** The room just left keeps its photos too, for whoever turns round. */
  let before = here;
  const { start } = here.plan;
  const shadow = { value: new THREE.Vector3(start.x, start.z, 1) };
  /** Where each collection was left through the bucket. */
  const left: Partial<Record<Tone, Place>> = {};
  for (const place of places) left[place.tone] ??= place;
  const across = () => left[here.tone === "bw" ? "color" : "bw"];

  const build = (place: Place) => {
    if (place.room) return place.room;
    place.room = buildRoom({ ...place, bucket: !!left.bw && !!left.color, still, clock, shadow, fonts });
    place.room.group.visible = false;
    scene.add(place.room.group);
    return place.room;
  };

  /** Photos ready to be hung. One goes up per frame, so walking stays smooth. */
  const waiting: (() => void)[] = [];
  const hang = ({ paper }: Picture, image: HTMLImageElement | HTMLCanvasElement) => {
    const texture = new THREE.Texture(image);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    // Sent to the graphics card now, so nothing stutters when you first walk past it.
    renderer.initTexture(texture);
    paper.map = texture;
    paper.color.set(0xffffff);
    paper.needsUpdate = true;
  };
  /** Gets a room ready for somebody who arrives at `at`, the nearest pictures first. */
  const prepare = (place: Place, at: Point) => {
    const far = ({ spot }: Picture) => Math.hypot(spot.x - at.x, spot.z - at.z);
    const pictures = [...build(place).pictures].sort((a, b) => far(a) - far(b));
    return Promise.all(
      pictures.map((picture) => {
        const { photo, index } = picture;
        const mine = (picture.hung ??= Promise.resolve(photo && download(photo.src).image).then(
          (image) =>
            new Promise<void>((done) => {
              waiting.push(() => {
                // Taken down again before it was up.
                if (picture.hung === mine) hang(picture, image ?? placeholder(index - place.first, place.tone, fonts.text));
                done();
              });
              wake();
            }),
          (error) => {
            console.error(error);
            picture.hung = undefined;
          },
        ));
        return mine;
      }),
    );
  };
  const enter = (place: Place) => {
    if (place !== here) {
      before = here;
      here.room!.group.visible = false;
    }
    here = place;
    left[place.tone] = place;
    build(place).group.visible = true;
    renderer.setClearColor(LOOKS[place.tone].ink);
    options.among(place.tone);
    // Many rooms full of photos are too much for a phone's memory.
    for (const other of places) {
      if (other === here || other === before) continue;
      for (const picture of other.room?.pictures ?? []) {
        picture.hung = undefined;
        if (!picture.paper.map) continue;
        picture.paper.map.dispose();
        picture.paper.map = null;
        picture.paper.color.set(LOOKS[other.tone].empty);
        picture.paper.needsUpdate = true;
      }
    }
  };
  const pictureAt = (index: number) => {
    const place = places.findLast(({ first }) => first <= index)!;
    return { place, picture: build(place).pictures[index - place.first] };
  };

  // ---- The splash of paint between the two collections
  const splash = new THREE.ShaderMaterial({
    vertexShader: screenVertex,
    fragmentShader: washFragment,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { uTime: clock, uCover: { value: 0 }, uDrain: { value: 0 }, uAspect: { value: 1 }, uFrom: { value: new THREE.Vector2() }, uPaint: { value: BUCKETS.bw.map(raw) } },
  });
  const wash = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), splash);
  wash.frustumCulled = false;
  wash.renderOrder = 10;
  wash.visible = false;
  scene.add(wash);

  // ---- Visitor
  const card = document.createElement("canvas");
  const pen = card.getContext("2d")!;
  const skin = new THREE.CanvasTexture(card);
  skin.colorSpace = THREE.SRGBColorSpace;
  // Always drawn at about the size it is seen, so no smaller copies are needed. They would only blur it.
  skin.generateMipmaps = false;
  skin.minFilter = THREE.LinearFilter;
  const visitor = new THREE.Mesh(
    new THREE.PlaneGeometry(CARD.w * UNIT, CARD.h * UNIT).translate(0, (CARD.h / 2 - (CARD.h - CARD.feet)) * UNIT, 0),
    new THREE.MeshBasicMaterial({ map: skin, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide }),
  );
  visitor.renderOrder = 2;
  scene.add(visitor);

  const at = { ...start };
  const speed = { x: 0, z: 0 };
  let heading = Math.PI;
  let step = 0;
  let stride = 0;
  let flip = 1;
  let view: View = "front";
  let drawn = "";
  let sheet = 0;
  /** Until then the visitor waves. */
  let greeted = Infinity;

  const sketch = (time: number) => {
    // Redrawn twelve times a second, like animation on paper.
    const frame = Math.floor(time * 12);
    const blink = time % 3.7 > 3.55;
    const size = (UNIT * canvas.height) / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.hypot(eye.x - at.x, eye.y - 1.2, eye.z - at.z));
    const fits = SHEETS.find((s) => s >= size) ?? SHEETS[SHEETS.length - 1];
    const next = fits > sheet || fits * 1.5 < sheet ? fits : sheet;
    const key = `${view}${frame}${blink}${here.tone}${next}`;
    if (key === drawn) return;
    drawn = key;
    if (next !== sheet) {
      sheet = next;
      card.width = CARD.w * sheet;
      card.height = CARD.h * sheet;
      // The graphics card keeps a texture at one size, so it needs a new one.
      skin.dispose();
    }
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, card.width, card.height);
    pen.setTransform(sheet, 0, 0, sheet, (CARD.w / 2) * sheet, CARD.feet * sheet);
    drawPlayer(pen, { view, step, stride, blink, dress: LOOKS[here.tone].visitor, time: frame / 12, wave: Math.max(0, Math.min(1, (greeted - time) * 3)) });
    skin.needsUpdate = true;
  };

  // ---- Input
  const held = new Set<string>();
  const stick = { x: 0, y: 0 };
  const keys: Record<string, [number, number]> = {
    KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  };
  let yaw = 0;
  let pitch = 0.17;
  let steered = -10;
  let looking = -1;
  let near: number | "bucket" | null = null;
  let hasMoved = false;
  let inHole = false;
  let paused = false;
  /** Through a hole: to a point in another room, or out of the gallery. */
  let warp: { t: number; to: Place | null; out: Point; done: boolean } | null = null;
  /** Through the bucket. */
  let dive: { t: number; to: Place; at: Point; done: boolean } | null = null;

  const reach = (what: typeof near) => {
    if (what === near) return;
    near = what;
    options.near(near);
  };

  /** Puts the camera where it belongs without a flight there. */
  const cut = () => {
    place();
    eye.copy(wantEye);
    aim.copy(wantAim);
  };

  const setLook = (index: number | null) => {
    const next = index ?? -1;
    if (next === looking || warp || dive) return;
    if (next < 0) yaw = pictureAt(looking).picture.spot.turn;
    looking = next;
    if (looking >= 0) {
      const { place: there, picture } = pictureAt(looking);
      const { spot } = picture;
      const nx = Math.sin(spot.turn);
      const nz = Math.cos(spot.turn);
      // Stand in front of it, ready for stepping back.
      at.x = spot.x + nx * STEP_BACK;
      at.z = spot.z + nz * STEP_BACK;
      collide(there.plan, at, RADIUS);
      heading = spot.turn;
      speed.x = speed.z = 0;
      if (there !== here) {
        // The next picture hangs in another room: start a step away from it instead of flying through walls.
        enter(there);
        prepare(there, at);
        cut();
        eye.x += nx * 0.8;
        eye.z += nz * 0.8;
      }
    }
    options.look(looking < 0 ? null : looking);
    wake();
  };

  /** Walks the pictures of this collection in a circle. */
  const stepOn = (by: number) => {
    const first = places.find(({ tone }) => tone === here.tone)!.first;
    const count = options.photos[here.tone].length;
    setLook(first + ((Math.max(looking, first) - first + by + count) % count));
  };

  const dip = () => {
    const to = across();
    if (!to || warp || dive || looking >= 0) return;
    // You come out as far from the other bucket as you were from this one, so it stays where it is on the screen.
    const { plinth } = here.plan;
    const away = { x: at.x - plinth.x, z: at.z - plinth.z };
    const close = Math.hypot(away.x, away.z) < ARM + 0.3;
    if (!close) {
      away.x = 0;
      away.z = 1.7;
    }
    const out = { x: to.plan.plinth.x + away.x, z: to.plan.plinth.z + away.z };
    collide(to.plan, out, RADIUS);
    dive = { t: 0, to, at: out, done: false };
    const from = new THREE.Vector3(plinth.x, plinth.h + 0.7, plinth.z).project(camera);
    const { uFrom, uPaint } = splash.uniforms;
    uFrom.value.set(from.z < 1 ? THREE.MathUtils.clamp(from.x, -1, 1) * camera.aspect : 0, from.z < 1 ? THREE.MathUtils.clamp(from.y, -1, 1) : 0);
    uPaint.value = BUCKETS[here.tone].map(raw);
    prepare(to, out);
    reach(null);
    if (!close) heading = yaw = 0;
    wake();
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || greeted === Infinity || paused) return;
    if (looking >= 0) {
      if (event.code === "ArrowRight" || event.code === "ArrowLeft") {
        event.preventDefault();
        stepOn(event.code === "ArrowRight" ? 1 : -1);
        return;
      }
      if (event.code === "Escape" || event.code === "KeyE" || keys[event.code]) {
        event.preventDefault();
        setLook(null);
      }
      return;
    }
    if (keys[event.code] || event.code.startsWith("Shift")) {
      if (keys[event.code]) event.preventDefault();
      held.add(event.code);
      wake();
    } else if (event.code === "KeyE" && !event.repeat && near !== null) {
      if (near === "bucket") dip();
      else setLook(near);
    }
  };
  const onKeyUp = (event: KeyboardEvent) => held.delete(event.code);
  const letGo = () => held.clear();

  let drag: { id: number; x: number; y: number; far: number } | null = null;
  const ray = new THREE.Raycaster();
  const onDown = (event: PointerEvent) => {
    if (drag || greeted === Infinity) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, far: 0 };
    canvas.setPointerCapture(event.pointerId);
    wake();
  };
  const onMove = (event: PointerEvent) => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.far += Math.hypot(dx, dy);
    if (looking >= 0 || drag.far < 5) return;
    const turn = event.pointerType === "mouse" ? 0.0042 : 0.0065;
    yaw -= dx * turn;
    pitch = Math.min(0.75, Math.max(-0.08, pitch + dy * turn * 0.7));
    steered = clock.value;
    wake();
  };
  const onUp = (event: PointerEvent) => {
    if (!drag || drag.id !== event.pointerId) return;
    const tap = drag.far < 6 && event.type === "pointerup";
    drag = null;
    if (!tap || looking >= 0) return;
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), camera);
    const [hit] = ray.intersectObject(here.room!.group, true).filter((h) => !(h.object instanceof LineSegments2));
    if (hit?.object.userData.index !== undefined) setLook(hit.object.userData.index);
    else for (let o = hit?.object; o; o = o.parent!) if (o === here.room!.floater.object) dip();
  };

  // ---- Camera
  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const wantEye = new THREE.Vector3();
  const wantAim = new THREE.Vector3();
  const place = () => {
    const tall = camera.aspect < 0.8;
    if (looking >= 0) {
      const { spot, w, h } = pictureAt(looking).picture;
      const spread = Math.tan((camera.fov * Math.PI) / 360);
      // The picture gets the height between the buttons and the caption, however long its story is.
      const above = (tall ? 54 : 24) / canvas.clientHeight;
      const below = options.covered() / canvas.clientHeight + 0.015;
      const far = Math.max((h + 0.4) / 2 / spread / Math.min(0.74, 1 - above - below), (w + 0.4) / 2 / (spread * camera.aspect) / 0.94);
      const nx = Math.sin(spot.turn);
      const nz = Math.cos(spot.turn);
      const from = { x: spot.x + nx * 0.4, z: spot.z + nz * 0.4 };
      const t = clear(here.plan, from.x, from.z, spot.x + nx * far, spot.z + nz * far, 0.12);
      const d = 0.4 + (far - 0.4) * t;
      // Lifted a little in the view, so the caption has room below.
      const drop = d * spread * Math.max(0.14, below - above);
      wantEye.set(spot.x + nx * d, EYE_LEVEL - drop, spot.z + nz * d);
      wantAim.set(spot.x, EYE_LEVEL - drop, spot.z);
      return;
    }
    const height = 1.3;
    const long = tall ? 5 : 4.3;
    const reach = Math.cos(pitch) * long;
    const ex = at.x + Math.sin(yaw) * reach;
    const ez = at.z + Math.cos(yaw) * reach;
    const t = Math.max(0.24, clear(here.plan, at.x, at.z, ex, ez));
    wantEye.set(at.x + (ex - at.x) * t, Math.max(0.35, height + Math.sin(pitch) * long * t + 0.12), at.z + (ez - at.z) * t);
    wantAim.set(at.x, height, at.z);
  };

  // ---- Every frame
  const update = (dt: number) => {
    const time = clock.value;
    let ix = stick.x;
    let iy = -stick.y;
    for (const code of held) {
      ix += keys[code]?.[0] ?? 0;
      iy += keys[code]?.[1] ?? 0;
    }
    const push = Math.hypot(ix, iy);
    if (push > 1) {
      ix /= push;
      iy /= push;
    }
    const free = !warp && !dive && looking < 0;
    const pace = held.has("ShiftLeft") || held.has("ShiftRight") ? RUN : WALK;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const goX = free ? (cos * ix - sin * iy) * pace : 0;
    const goZ = free ? (-sin * ix - cos * iy) * pace : 0;
    speed.x += (goX - speed.x) * damp(11, dt);
    speed.z += (goZ - speed.z) * damp(11, dt);
    if (free) {
      at.x += speed.x * dt;
      at.z += speed.z * dt;
      collide(here.plan, at, RADIUS);
    }
    const going = Math.hypot(speed.x, speed.z);
    if (free && push > 0.1) {
      lastInput = performance.now();
      if (!hasMoved) {
        hasMoved = true;
        options.moved();
      }
      heading = Math.atan2(-speed.x, -speed.z);
      // The camera drifts in behind, unless it was just turned by hand.
      const off = wrap(heading - yaw);
      if (time - steered > 1.2 && Math.abs(off) < 2.4) yaw += off * damp(1.15, dt);
    }
    step += going * dt * 3.5;
    stride += (Math.min(1, going / 2.2) - stride) * damp(12, dt);

    // Which side of the sketch to show.
    const facing = wrap(heading - Math.atan2(eye.x - at.x, eye.z - at.z));
    view = Math.abs(facing) < 0.62 ? "back" : Math.abs(facing) > 2.35 ? "front" : "side";
    const wantFlip = view === "side" && facing > 0 ? -1 : 1;
    flip += (wantFlip - flip) * damp(16, dt);

    // What is within reach.
    let found: typeof near = null;
    let best = 3.3;
    for (const { spot, w, index } of here.room!.pictures) {
      const dx = at.x - spot.x;
      const dz = at.z - spot.z;
      const ahead = dx * Math.sin(spot.turn) + dz * Math.cos(spot.turn);
      const aside = Math.abs(dx * Math.cos(spot.turn) - dz * Math.sin(spot.turn));
      if (ahead > 0.1 && ahead < best && aside < w / 2 + 0.6) {
        best = ahead;
        found = index;
      }
    }
    const { plinth, holes, exit } = here.plan;
    if (across() && Math.hypot(at.x - plinth.x, at.z - plinth.z) < Math.min(ARM, best)) found = "bucket";
    if (!dive) reach(found);

    // Holes.
    const over = holes.findIndex((h) => Math.hypot(at.x - h.x, at.z - h.z) < 0.55);
    if (over < 0) inHole = false;
    if (free && over >= 0 && !inHole) {
      inHole = true;
      const to = places[here.ways[over]];
      const out = to.plan.holes[1 - over];
      warp = { t: 0, to, out, done: false };
      prepare(to, out);
    }
    // Only when walking straight at it, so nobody leaves by accident.
    if (free && push > 0.1 && at.z > exit.z - 0.62 && Math.abs(at.x - exit.x) < 0.8 && Math.abs(wrap(heading - Math.PI)) < 0.7) warp = { t: 0, to: null, out: exit, done: false };
    let size = 1;
    if (warp) {
      warp.t += dt / (still ? 0.02 : 0.32);
      if (warp.t >= 1 && !warp.done) {
        warp.done = true;
        if (warp.to) {
          enter(warp.to);
          at.x = warp.out.x;
          at.z = warp.out.z;
          // Face the middle of the room on the way out.
          heading = Math.atan2(at.x, at.z);
          yaw = heading;
          cut();
        } else options.leave();
      }
      size = warp.done ? (warp.to ? Math.min(1, warp.t - 1) : 0) : 1 - warp.t;
      if (warp.done && warp.to && warp.t >= 2) warp = null;
    } else if (!still) size = Math.min(1, Math.max(0, (time - 0.35) * 3.2));

    if (dive) {
      // The paint stays until every photo that is here already hangs behind it.
      if (!dive.done || !waiting.length) dive.t += dt / (still ? 0.02 : dive.done ? RUNOFF : SPLASH);
      if (dive.t >= 1 && !dive.done) {
        dive.done = true;
        dive.t = 1;
        enter(dive.to);
        at.x = dive.at.x;
        at.z = dive.at.z;
        cut();
      }
    }
    const { uCover, uDrain, uAspect } = splash.uniforms;
    const cover = dive && !dive.done ? dive.t : 0;
    wash.visible = !!dive && !still;
    uCover.value = dive?.done ? 1 : cover * cover * (1.6 - 0.6 * cover);
    uDrain.value = dive?.done ? Math.pow(dive.t - 1, 1.5) : 0;
    uAspect.value = camera.aspect;
    if (dive?.done && dive.t >= 2) dive = null;

    place();
    const k = still ? 1 : damp(looking >= 0 || time - lookedAt < 0.9 ? 5.5 : 13, dt);
    if (looking >= 0) lookedAt = time;
    eye.lerp(wantEye, k);
    aim.lerp(wantAim, k);
    camera.position.copy(eye);
    camera.lookAt(aim);

    visitor.visible = looking < 0 && size > 0.01;
    visitor.position.set(at.x, 0, at.z);
    visitor.rotation.y = Math.atan2(eye.x - at.x, eye.z - at.z);
    const squash = size < 1 ? 1 + Math.sin(size * Math.PI) * 0.25 : 1;
    visitor.scale.set(flip * size, size * squash, 1);
    shadow.value.set(at.x, at.z, looking < 0 ? size : 0);
    const { floater } = here.room!;
    floater.move(time, eye, Math.min(1, cover * 2));
    // It ducks out of the way when the camera backs into it.
    const room = THREE.MathUtils.smoothstep(Math.hypot(eye.x - plinth.x, eye.z - plinth.z), 0.8, 1.9);
    floater.object.scale.setScalar(Math.max(0.001, room));
    sketch(time);
  };

  // ---- Loop
  let request = 0;
  let last = 0;
  let lastInput = performance.now();
  let lookedAt = -10;
  const frame = (now: number) => {
    request = 0;
    const dt = Math.min(last ? (now - last) / 1000 : 1 / 60, 1 / 25);
    if (last) keepUp(now - last);
    last = now;
    clock.value += dt;
    if (!dive || dive.done) waiting.shift()?.();
    update(dt);
    renderer.render(scene, camera);
    if (waiting.length || (!paused && (now - lastInput) / 1000 < REST_AFTER)) request = requestAnimationFrame(frame);
    else last = 0;
  };
  function wake() {
    lastInput = performance.now();
    if (!request && !signal.aborted) request = requestAnimationFrame(frame);
  }

  /** Screen pixels per CSS pixel at most. */
  let finest = 3;
  const pixels = watchPixels(canvas, () => resize());
  const resize = () => {
    const { across, down } = pixels.count(canvas.clientWidth || 1, canvas.clientHeight || 1, finest);
    renderer.setDrawingBufferSize(across, down, 1);
    camera.aspect = across / down;
    camera.fov = camera.aspect < 0.8 ? 62 : 50;
    camera.updateProjectionMatrix();
    wake();
  };
  enter(here);
  resize();
  cut();
  /** Phones that can't keep up with every pixel of their screen get fewer, step by step. */
  let counted = 0;
  let late = 0;
  const keepUp = (ms: number) => {
    if (finest <= 2 || window.devicePixelRatio <= 2 || greeted === Infinity || ms > 250) return;
    counted++;
    if (ms > 22) late++;
    if (counted < 90) return;
    if (late > 45) {
      finest -= 0.5;
      resize();
    }
    counted = late = 0;
  };

  const listen = { signal };
  window.addEventListener("keydown", onKey, listen);
  window.addEventListener("keyup", onKeyUp, listen);
  window.addEventListener("blur", letGo, listen);
  canvas.addEventListener("pointerdown", onDown, listen);
  canvas.addEventListener("pointermove", onMove, listen);
  canvas.addEventListener("pointerup", onUp, listen);
  canvas.addEventListener("pointercancel", onUp, listen);
  canvas.addEventListener("webglcontextlost", () => options.fail(), listen);
  document.addEventListener("visibilitychange", () => (document.hidden ? letGo() : wake()), listen);
  signal.addEventListener("abort", () => {
    cancelAnimationFrame(request);
    pixels.stop();
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as THREE.MeshBasicMaterial[]) {
        m.map?.dispose();
        m.dispose();
      }
    });
    renderer.dispose();
  });

  const rehearse = async (other: Place) => {
    const { group } = build(other);
    await Promise.all([group, wash].map((part) => renderer.compileAsync(part, camera, scene)));
    if (signal.aborted || greeted !== Infinity || here === other) return;
    // Drawn once while the loading glass still hides it. Only that finishes the work, and the first
    // splash of paint runs as smoothly as the next.
    group.visible = wash.visible = true;
    splash.uniforms.uCover.value = 0.5;
    renderer.render(scene, camera);
    group.visible = wash.visible = false;
    wake();
  };
  const other = across();
  if (other) rehearse(other).catch(console.error);

  prepare(here, at).then(async () => {
    if (signal.aborted) return;
    options.loaded();
    // One room after the other, so a slow connection fills the nearest one first.
    for (const { photos } of places) {
      await Promise.all(photos.map((photo) => photo && !signal.aborted && download(photo.src).image.catch(console.error)));
      if (signal.aborted) return;
    }
    options.complete();
  });

  return {
    open() {
      greeted = clock.value + 2.6;
      wake();
    },
    stick(x, y) {
      stick.x = x;
      stick.y = y;
      if (looking >= 0 && Math.hypot(x, y) > 0.4) setLook(null);
      wake();
    },
    pause(on) {
      paused = on;
      letGo();
      wake();
    },
    look: setLook,
    step: stepOn,
    dip,
  };
}
