import * as THREE from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import type { Photo } from "@/data/gallery";
import { INK, hatch, disc, rounded, shape } from "../projects/pen";
import { download } from "./downloads";
import { drawPlayer, type View } from "./player";
import { BENCHES, EXIT, EYE_LEVEL, HALF_X, HALF_Z, HEIGHT, HOLES, PARTITIONS, PLINTH, SOLID, SPOTS, START, clear, collide, type Block, type Spot } from "./room";
import { floorFragment, holeFragment, roomVertex, thingFragment, wallFragment } from "./shaders";

const REST_AFTER = 20;
const RADIUS = 0.34;
const WALK = 3.1;
const RUN = 5.2;
/** Character canvas units to metres. */
const UNIT = 0.0057;
const CARD = { w: 300, h: 420, feet: 398 };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export interface Options {
  canvas: HTMLCanvasElement;
  photos: Photo[];
  /** Pixels at the bottom of the canvas that the caption covers. */
  covered(): number;
  still: boolean;
  signal: AbortSignal;
  /** The picture within reach, or null. */
  near(index: number | null): void;
  /** The picture being looked at up close, or null. */
  look(index: number | null): void;
  moved(): void;
  leave(): void;
  fail(): void;
  /** The room is drawn and every photo hangs in it. */
  loaded(): void;
}

export interface World {
  /** The visitor can see the room from now on. */
  open(): void;
  /** Joystick, each axis from -1 to 1, y pointing down. */
  stick(x: number, y: number): void;
  look(index: number | null): void;
  step(by: number): void;
}

/** What hangs in a frame until there is a photo for it. */
function blank(index: number, font: string) {
  const wide = index % 3 !== 1;
  const canvas = document.createElement("canvas");
  canvas.width = wide ? 900 : 600;
  canvas.height = wide ? 600 : 780;
  const ctx = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  ctx.fillStyle = "#e9e6e3";
  ctx.fillRect(0, 0, w, h);
  const ground = h * 0.7;
  shape(ctx, disc(w * 0.72, h * 0.27, h * 0.09), "#f8f6f4", 5);
  const hill = new Path2D(`M0 ${ground} L${w * 0.24} ${h * 0.32} L${w * 0.42} ${h * 0.56} L${w * 0.58} ${h * 0.4} L${w} ${ground} Z`);
  shape(ctx, hill, "#f8f6f4", 5);
  hatch(ctx, hill, { x: w * 0.24, y: h * 0.32, w: w * 0.24, h: h * 0.4 }, 16, 4);
  shape(ctx, rounded(-10, ground, w + 20, h, 0), "#f8f6f4", 5);
  ctx.fillStyle = INK;
  ctx.font = `650 ${h * 0.062}px ${font}`;
  ctx.textAlign = "center";
  ctx.fillText("Photo coming soon", w / 2, h * 0.87);
  return canvas;
}

export function startWorld(options: Options): World {
  const { canvas, photos, still, signal } = options;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x060506);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 60);
  const font = getComputedStyle(canvas).fontFamily;
  const half = new THREE.Vector2(HALF_X, HALF_Z);
  const clock = { value: 0 };
  const shadow = { value: new THREE.Vector3(START.x, START.z, 1) };

  // ---- Materials
  const surface = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines = {}) =>
    new THREE.ShaderMaterial({ vertexShader: roomVertex, fragmentShader, uniforms, defines, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const wallMaterial = surface(wallFragment, { uTime: clock, uTop: { value: HEIGHT }, uDrips: { value: 1 }, uHalf: { value: half } });
  const partitionMaterial = surface(wallFragment, { uTime: clock, uTop: { value: HEIGHT - 1 }, uDrips: { value: 0 }, uHalf: { value: half } });
  const floorMaterial = surface(
    floorFragment,
    { uHalf: { value: half }, uPlayer: shadow, uBlocks: { value: SOLID.map((b) => new THREE.Vector4(b.x, b.z, b.w, b.d)) } },
    { BLOCKS: SOLID.length },
  );
  const thing = (tone: number) => surface(thingFragment, { uTone: { value: tone } });
  const white = thing(1);
  const grey = thing(0.78);
  const black = thing(0.04);
  const line = new LineMaterial({ color: 0x060506, linewidth: 2.2 });

  const outline = (geometry: THREE.BufferGeometry, parent: THREE.Object3D, sharp = 20) => {
    const edges = new THREE.EdgesGeometry(geometry, sharp);
    parent.add(new LineSegments2(new LineSegmentsGeometry().fromEdgesGeometry(edges), line));
    edges.dispose();
  };
  /** Geometry sits at its real place in the room, so the pen strokes line up everywhere. */
  const block = (b: Block, material: THREE.Material, base = 0) => {
    const geometry = new THREE.BoxGeometry(b.w * 2, b.h, b.d * 2).translate(b.x, base + b.h / 2, b.z);
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    outline(geometry, mesh);
    return mesh;
  };

  // ---- Room
  const wall = (length: number, turn: number, x: number, z: number) => {
    const geometry = new THREE.PlaneGeometry(length, HEIGHT).translate(0, HEIGHT / 2, 0).rotateY(turn).translate(x, 0, z);
    const mesh = new THREE.Mesh(geometry, wallMaterial);
    scene.add(mesh);
    outline(geometry, mesh);
  };
  wall(HALF_X * 2, 0, 0, -HALF_Z);
  wall(HALF_X * 2, Math.PI, 0, HALF_Z);
  wall(HALF_Z * 2, -Math.PI / 2, HALF_X, 0);
  wall(HALF_Z * 2, Math.PI / 2, -HALF_X, 0);
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2).rotateX(-Math.PI / 2), floorMaterial));
  for (const b of PARTITIONS) block(b, partitionMaterial);
  for (const b of BENCHES) {
    block({ ...b, h: 0.13 }, white, b.h - 0.13);
    const across = b.w > b.d;
    for (const s of [-1, 1]) {
      const leg = across ? { x: b.x + s * (b.w - 0.16), z: b.z, w: 0.05, d: b.d - 0.06 } : { x: b.x, z: b.z + s * (b.d - 0.16), w: b.w - 0.06, d: 0.05 };
      block({ ...leg, h: b.h - 0.13 }, grey);
    }
  }
  block(PLINTH, white);

  // The mouse pointer as a sculpture.
  const arrow = new THREE.Shape();
  [[0, 0], [0, -34], [8, -26.6], [13.4, -39.2], [19, -36.8], [13.6, -24.6], [24.6, -24]].forEach(([x, y], i) => (i ? arrow.lineTo(x, y) : arrow.moveTo(x, y)));
  const arrowGeometry = new THREE.ExtrudeGeometry(arrow, { depth: 7, bevelEnabled: false }).center().scale(0.027, 0.027, 0.027);
  const pointer = new THREE.Mesh(arrowGeometry, white);
  pointer.rotation.z = 0.18;
  outline(arrowGeometry, pointer);
  scene.add(pointer);

  // ---- Pictures
  const count = photos.length ? Math.min(photos.length, SPOTS.length) : SPOTS.length;
  const pictures: { spot: Spot; w: number; h: number; mesh: THREE.Mesh }[] = [];
  const arriving: Promise<void>[] = [];
  for (let i = 0; i < count; i++) {
    const spot = SPOTS[i];
    const photo = photos[i];
    const drawing = photo ? null : blank(i, font);
    const { width, height } = photo ?? drawing!;
    const ratio = width / height;
    const paper = new THREE.MeshBasicMaterial({ color: 0xe9e6e3 });
    const hang = (image: HTMLImageElement | HTMLCanvasElement) => {
      const texture = new THREE.Texture(image);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
      // Sent to the graphics card now, so nothing stutters when you first walk past it.
      renderer.initTexture(texture);
      paper.map = texture;
      paper.color.set(0xffffff);
      paper.needsUpdate = true;
      wake();
    };
    if (drawing) hang(drawing);
    else arriving.push(download(photo.src).image.then((image) => !signal.aborted && hang(image), console.error).then(() => {}));
    const w = Math.min(spot.w, spot.h * ratio);
    const h = w / ratio;
    const group = new THREE.Group();
    const frame = new THREE.BoxGeometry(w + 0.34, h + 0.34, 0.07).translate(0, 0, 0.035);
    group.add(new THREE.Mesh(frame, black));
    outline(frame, group);
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.22, h + 0.22), new THREE.MeshBasicMaterial({ color: 0xf8f6f4 }));
    mat.position.z = 0.073;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), paper);
    mesh.position.z = 0.078;
    mesh.userData.index = i;
    group.add(mat, mesh);
    group.position.set(spot.x, EYE_LEVEL, spot.z);
    group.rotation.y = spot.turn;
    scene.add(group);
    pictures.push({ spot, w, h, mesh });
  }

  // ---- Ink holes
  const hole = (size: number, seed: number) => {
    const material = new THREE.ShaderMaterial({ vertexShader: roomVertex, fragmentShader: holeFragment, transparent: true, uniforms: { uTime: clock, uSeed: { value: seed } } });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), material);
    scene.add(mesh);
    return mesh;
  };
  HOLES.forEach((h, i) => {
    const mesh = hole(1.9, i * 5);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(h.x, 0.012, h.z);
  });
  const exit = hole(2.9, 3);
  exit.rotation.y = Math.PI;
  exit.position.set(EXIT.x, 1.28, EXIT.z - 0.02);

  // ---- Visitor
  const card = document.createElement("canvas");
  const SHARP = 1.7;
  card.width = CARD.w * SHARP;
  card.height = CARD.h * SHARP;
  const pen = card.getContext("2d")!;
  const skin = new THREE.CanvasTexture(card);
  skin.colorSpace = THREE.SRGBColorSpace;
  skin.anisotropy = 4;
  const visitor = new THREE.Mesh(
    new THREE.PlaneGeometry(CARD.w * UNIT, CARD.h * UNIT).translate(0, (CARD.h / 2 - (CARD.h - CARD.feet)) * UNIT, 0),
    new THREE.MeshBasicMaterial({ map: skin, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }),
  );
  visitor.renderOrder = 2;
  scene.add(visitor);

  const at = { x: START.x, z: START.z };
  const speed = { x: 0, z: 0 };
  let heading = Math.PI;
  let step = 0;
  let stride = 0;
  let flip = 1;
  let view: View = "front";
  let drawn = "";
  /** Until then the visitor waves. */
  let greeted = Infinity;

  const sketch = (time: number) => {
    // Redrawn twelve times a second, like animation on paper.
    const frame = Math.floor(time * 12);
    const blink = time % 3.7 > 3.55;
    const key = `${view}${frame}${blink}`;
    if (key === drawn) return;
    drawn = key;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, card.width, card.height);
    pen.setTransform(SHARP, 0, 0, SHARP, (CARD.w / 2) * SHARP, CARD.feet * SHARP);
    drawPlayer(pen, { view, step, stride, blink, time: frame / 12, wave: Math.max(0, Math.min(1, (greeted - time) * 3)) });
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
  let near = -1;
  let hasMoved = false;
  let inHole = false;
  let warp: { t: number; to: { x: number; z: number } | null; done: boolean } | null = null;

  const setLook = (index: number | null) => {
    const next = index === null ? -1 : (index + count) % count;
    if (next === looking || warp) return;
    if (next < 0) yaw = pictures[looking].spot.turn;
    looking = next;
    if (looking >= 0) {
      // Stand in front of it, ready for stepping back.
      const { spot } = pictures[looking];
      at.x = spot.x + Math.sin(spot.turn) * 1.9;
      at.z = spot.z + Math.cos(spot.turn) * 1.9;
      collide(at, RADIUS);
      heading = spot.turn;
      speed.x = speed.z = 0;
    }
    options.look(looking < 0 ? null : looking);
    wake();
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || greeted === Infinity) return;
    if (looking >= 0) {
      if (event.code === "ArrowRight" || event.code === "ArrowLeft") {
        event.preventDefault();
        setLook(looking + (event.code === "ArrowRight" ? 1 : -1));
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
    } else if (event.code === "KeyE" && near >= 0) setLook(near);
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
    const [hit] = ray.intersectObjects(scene.children, true).filter((h) => h.object !== visitor && !(h.object instanceof LineSegments2));
    if (hit?.object.userData.index !== undefined) setLook(hit.object.userData.index);
  };

  // ---- Camera
  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const wantEye = new THREE.Vector3();
  const wantAim = new THREE.Vector3();
  const place = () => {
    const tall = camera.aspect < 0.8;
    if (looking >= 0) {
      const { spot, w, h } = pictures[looking];
      const spread = Math.tan((camera.fov * Math.PI) / 360);
      // The picture gets the height between the buttons and the caption, however long its story is.
      const above = (tall ? 54 : 24) / canvas.clientHeight;
      const below = options.covered() / canvas.clientHeight + 0.015;
      const far = Math.max((h + 0.4) / 2 / spread / Math.min(0.74, 1 - above - below), (w + 0.4) / 2 / (spread * camera.aspect) / 0.94);
      const nx = Math.sin(spot.turn);
      const nz = Math.cos(spot.turn);
      const from = { x: spot.x + nx * 0.4, z: spot.z + nz * 0.4 };
      const t = clear(from.x, from.z, spot.x + nx * far, spot.z + nz * far, 0.12);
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
    const t = Math.max(0.24, clear(at.x, at.z, ex, ez));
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
    const free = !warp && looking < 0;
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
      collide(at, RADIUS);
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

    // Pictures within reach.
    let found = -1;
    let best = 3.3;
    pictures.forEach(({ spot, w }, i) => {
      const dx = at.x - spot.x;
      const dz = at.z - spot.z;
      const ahead = dx * Math.sin(spot.turn) + dz * Math.cos(spot.turn);
      const aside = Math.abs(dx * Math.cos(spot.turn) - dz * Math.sin(spot.turn));
      if (ahead > 0.1 && ahead < best && aside < w / 2 + 0.6) {
        best = ahead;
        found = i;
      }
    });
    if (found !== near) {
      near = found;
      options.near(near < 0 ? null : near);
    }

    // Holes.
    const over = HOLES.findIndex((h) => Math.hypot(at.x - h.x, at.z - h.z) < 0.55);
    if (over < 0) inHole = false;
    if (free && over >= 0 && !inHole) {
      inHole = true;
      warp = { t: 0, to: HOLES[1 - over], done: false };
    }
    // Only when walking straight at it, so nobody leaves by accident.
    if (free && push > 0.1 && at.z > EXIT.z - 0.62 && Math.abs(at.x - EXIT.x) < 0.8 && Math.abs(wrap(heading - Math.PI)) < 0.7) warp = { t: 0, to: null, done: false };
    let size = 1;
    if (warp) {
      warp.t += dt / (still ? 0.02 : 0.32);
      if (warp.t >= 1 && !warp.done) {
        warp.done = true;
        if (warp.to) {
          at.x = warp.to.x;
          at.z = warp.to.z;
          // Face the middle of the room on the way out.
          heading = Math.atan2(at.x, at.z);
          yaw = heading;
          place();
          eye.copy(wantEye);
          aim.copy(wantAim);
        } else options.leave();
      }
      size = warp.done ? (warp.to ? Math.min(1, warp.t - 1) : 0) : 1 - warp.t;
      if (warp.done && warp.to && warp.t >= 2) warp = null;
    } else if (!still) size = Math.min(1, Math.max(0, (time - 0.35) * 3.2));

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
    pointer.position.set(PLINTH.x, PLINTH.h + 0.78 + (still ? 0 : Math.sin(time * 1.4) * 0.05), PLINTH.z);
    if (!still) pointer.rotation.y = time * 0.5;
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
    last = now;
    clock.value += dt;
    update(dt);
    renderer.render(scene, camera);
    if ((now - lastInput) / 1000 < REST_AFTER) request = requestAnimationFrame(frame);
    else last = 0;
  };
  function wake() {
    lastInput = performance.now();
    if (!request && !signal.aborted) request = requestAnimationFrame(frame);
  }

  const resize = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 62 : 50;
    camera.updateProjectionMatrix();
    wake();
  };
  resize();
  place();
  eye.copy(wantEye);
  aim.copy(wantAim);
  const resizer = new ResizeObserver(resize);
  resizer.observe(canvas);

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
    resizer.disconnect();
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

  Promise.all(arriving).then(() => !signal.aborted && options.loaded());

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
    look: setLook,
    step: (by) => setLook((looking < 0 ? 0 : looking) + by),
  };
}
