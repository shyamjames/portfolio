import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

// One unit is one CSS pixel. The camera is orthographic, so objects keep their drawn size.

const vertexShader = /* glsl */ `
uniform float uGrow;
varying vec3 vNormalView;
varying vec2 vUv;
void main() {
  vUv = uv;
  vNormalView = normalize(normalMatrix * normal);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  p.xyz += vNormalView * uGrow;
  gl_Position = projectionMatrix * p;
}`;

/** Grey tone plus pen lines that get thicker and then cross as the surface turns from the light. */
const engravedFragment = /* glsl */ `
uniform vec2 uCenter;
uniform float uRatio, uTone;
varying vec3 vNormalView;
float lines(vec2 p, float angle, float gap, float weight) {
  float d = abs(fract((p.x * sin(angle) + p.y * cos(angle)) / gap) - 0.5) * gap;
  // Edges one screen pixel soft.
  return clamp((weight * 0.5 - d) * uRatio + 0.5, 0.0, 1.0) * step(0.05, weight);
}
void main() {
  vec3 n = normalize(vNormalView);
  float light = clamp(dot(n, normalize(vec3(-0.45, 0.75, 0.62))) * 0.62 + 0.42, 0.0, 1.0);
  float shine = pow(clamp(dot(n, normalize(vec3(-0.25, 0.42, 0.9))), 0.0, 1.0), 40.0);
  float tone = light * uTone + shine * 0.25 * (1.0 - uTone);
  vec2 p = (gl_FragCoord.xy - uCenter) / uRatio;
  vec3 color = mix(vec3(0.13, 0.12, 0.125), vec3(0.945, 0.937, 0.929), smoothstep(0.02, 0.86, tone));
  float shade = 1.0 - light;
  float pen = lines(p, 0.75, 4.2, smoothstep(0.30, 0.85, shade) * 3.0);
  pen = max(pen, lines(p, -0.62, 4.8, smoothstep(0.58, 1.0, shade) * 2.6));
  gl_FragColor = vec4(mix(color, vec3(0.024, 0.02, 0.024), pen * 0.92), 1.0);
}`;

const flatFragment = /* glsl */ `
uniform vec3 uColor;
void main() { gl_FragColor = vec4(uColor, 1.0); }`;

const legendFragment = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv;
void main() {
  float a = texture2D(uMap, vUv).a;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vec3(0.024, 0.02, 0.024), a);
}`;

const OUTLINE = 1.7;

interface Shared {
  uCenter: { value: THREE.Vector2 };
  uRatio: { value: number };
}

export interface Body {
  name: string;
  group: THREE.Group;
  shared: Shared;
  /** Position, speed and resting place in CSS pixels, y pointing down. */
  x: number; y: number;
  vx: number; vy: number;
  homeX: number; homeY: number;
  /** Tilt away from the resting pose, and its speed. */
  tilt: THREE.Vector3;
  spin: THREE.Vector3;
  pose: THREE.Euler;
  radius: number;
  scale: number;
  phase: number;
  held: boolean;
  press: number;
}

export interface Place {
  x: number;
  y: number;
  scale: number;
  /** Where it waits before the first scroll, if somewhere else. */
  before?: { x: number; y: number };
}

export interface Layout {
  places: Record<string, Place>;
  cable: { x: number; length: number; scale: number } | null;
}

function smooth(geometry: THREE.BufferGeometry) {
  geometry.deleteAttribute("uv");
  geometry.deleteAttribute("normal");
  const merged = mergeVertices(geometry, 0.01);
  merged.computeVertexNormals();
  merged.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(merged.attributes.position.count * 2), 2));
  geometry.dispose();
  return merged;
}

const box = (w: number, h: number, d: number, r: number) => smooth(new RoundedBoxGeometry(w, h, d, 4, r));

/** A round part with soft edges, standing upright. */
function drum(radius: number, height: number, soft = 3) {
  const h = height / 2;
  const rim = [0, 0.3, 0.7, 1].map((t) => [radius - soft + soft * Math.sin((t * Math.PI) / 2), h - soft + soft * Math.cos((t * Math.PI) / 2)]);
  // Extra rings beside the edges keep the flat sides flat.
  const top = [[0, h], [radius - soft - 1, h], ...rim, [radius, h - soft - 1]];
  const points = [...top, ...top.map(([x, y]) => [x, -y]).reverse()].map(([x, y]) => new THREE.Vector2(x, y));
  return smooth(new THREE.LatheGeometry(points.reverse(), 40));
}

function keycap(width: number) {
  const height = 52;
  const depth = 96;
  const geometry = new RoundedBoxGeometry(width, height, depth, 4, 13);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / height + 0.5;
    p.setX(i, p.getX(i) - (p.getX(i) / (width / 2)) * 15 * t);
    p.setZ(i, p.getZ(i) - (p.getZ(i) / (depth / 2)) * 13 * t - 3 * t);
  }
  return smooth(geometry);
}

export class Objects {
  readonly scene = new THREE.Scene();
  readonly bodies: Body[] = [];
  private garbage: { dispose(): void }[] = [];
  private cable!: Cable;
  private places: Layout["places"] = {};
  private eyes: THREE.Object3D[] = [];
  private gaze = new THREE.Vector2();
  private blink = 0;
  private nextBlink = 2.5;

  constructor(private legendFont: string) {
    this.monitor();
    this.key("ctrl", "Ctrl", 138, new THREE.Euler(0.86, -0.34, 0.2));
    this.key("c", "C", 98, new THREE.Euler(0.8, -0.16, -0.2));
    this.cursor();
    this.chip();
    this.photoCamera();
    this.cable = new Cable(this);
  }

  track<T extends { dispose(): void }>(item: T) {
    this.garbage.push(item);
    return item;
  }

  body(name: string, pose: THREE.Euler, radius: number): Body {
    const body: Body = {
      name, group: new THREE.Group(),
      shared: { uCenter: { value: new THREE.Vector2() }, uRatio: { value: 1 } },
      x: 0, y: 0, vx: 0, vy: 0, homeX: 0, homeY: 0,
      tilt: new THREE.Vector3(), spin: new THREE.Vector3(), pose,
      radius, scale: 1, phase: this.bodies.length * 1.7, held: false, press: 0,
    };
    this.scene.add(body.group);
    this.bodies.push(body);
    return body;
  }

  /** Adds a shaded part and its pen outline. */
  part(parent: THREE.Object3D, shared: Shared, geometry: THREE.BufferGeometry, tone: number, outline = OUTLINE) {
    this.track(geometry);
    const material = this.track(new THREE.ShaderMaterial({
      vertexShader, fragmentShader: engravedFragment,
      uniforms: { ...shared, uTone: { value: tone }, uGrow: { value: 0 } },
    }));
    const line = this.track(new THREE.ShaderMaterial({
      vertexShader, fragmentShader: flatFragment, side: THREE.BackSide,
      uniforms: { uGrow: { value: outline }, uColor: { value: new THREE.Color().setRGB(0.024, 0.02, 0.024) } },
    }));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.add(new THREE.Mesh(geometry, line));
    parent.add(mesh);
    return mesh;
  }

  private monitor() {
    const body = this.body("monitor", new THREE.Euler(0.2, -0.46, 0.05), 135);
    const { group, shared } = body;
    this.part(group, shared, box(212, 176, 56, 16), 1).position.set(0, 14, 20);
    this.part(group, shared, box(176, 140, 84, 26), 0.82).position.set(0, 12, -42);
    this.part(group, shared, box(170, 122, 12, 14), 0.55).position.set(0, 24, 46);
    this.part(group, shared, box(154, 106, 12, 18), 0.05).position.set(0, 24, 50);
    this.part(group, shared, box(70, 26, 60, 8), 0.7).position.set(0, -84, -6);
    this.part(group, shared, box(148, 16, 104, 7), 0.95).position.set(0, -101, 0);
    for (let i = 0; i < 3; i++) this.part(group, shared, box(11, 7, 8, 3), 0.4).position.set(62 + i * 15, -58, 48);

    const white = this.track(new THREE.ShaderMaterial({
      vertexShader, fragmentShader: flatFragment,
      uniforms: { uGrow: { value: 0 }, uColor: { value: new THREE.Color().setRGB(0.945, 0.937, 0.929) } },
    }));
    const eye = this.track(box(17, 36, 4, 7));
    for (const x of [-27, 27]) {
      const mesh = new THREE.Mesh(eye, white);
      mesh.position.set(x, 26, 59);
      mesh.userData.x = x;
      group.add(mesh);
      this.eyes.push(mesh);
    }
  }

  private key(name: string, label: string, width: number, pose: THREE.Euler) {
    const body = this.body(name, pose, width * 0.56);
    this.part(body.group, body.shared, keycap(width), 1);
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 160;
    const ctx = canvas.getContext("2d")!;
    ctx.font = `700 ${label.length > 1 ? 92 : 120}px ${this.legendFont}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 128, 86);
    const texture = this.track(new THREE.CanvasTexture(canvas));
    texture.anisotropy = 8;
    const material = this.track(new THREE.ShaderMaterial({
      vertexShader, fragmentShader: legendFragment, transparent: true,
      uniforms: { uGrow: { value: 0 }, uMap: { value: texture } },
    }));
    const plane = new THREE.Mesh(this.track(new THREE.PlaneGeometry(84, 52.5)), material);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(0, 26.6, -3);
    body.group.add(plane);
  }

  private cursor() {
    const body = this.body("cursor", new THREE.Euler(0.2, -0.46, 0.04), 74);
    const shape = new THREE.Shape(
      [[0, 0], [0, -17], [4, -13.3], [6.7, -19.6], [9.5, -18.4], [6.8, -12.3], [12.3, -12]].map(([x, y]) => new THREE.Vector2(x * 7.6, y * 7.6)),
    );
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 26, bevelEnabled: true, bevelSize: 6, bevelThickness: 7, bevelSegments: 4, curveSegments: 1 });
    geometry.center();
    this.part(body.group, body.shared, smooth(geometry), 1);
  }

  private chip() {
    const body = this.body("chip", new THREE.Euler(0.78, 0.3, 0.3), 86);
    const { group, shared } = body;
    const pins: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 7; i++) {
      const at = (i - 3) * 17;
      for (const side of [-1, 1]) {
        pins.push(box(20, 6, 8, 2).translate(side * 74, -5, at), box(8, 6, 20, 2).translate(at, -5, side * 74));
      }
    }
    const merged = mergeGeometries(pins);
    pins.forEach((g) => g.dispose());
    this.part(group, shared, merged, 0.95, 1.3);
    this.part(group, shared, box(132, 22, 132, 8), 0.24);
    this.part(group, shared, box(74, 6, 74, 3), 0.9).position.set(0, 12, 0);
    this.part(group, shared, box(13, 4, 13, 2), 0.95).position.set(-50, 11, -50);
  }

  private photoCamera() {
    const body = this.body("camera", new THREE.Euler(0.26, 0.5, -0.12), 92);
    const { group, shared } = body;
    this.part(group, shared, box(164, 104, 50, 13), 1);
    this.part(group, shared, box(167, 56, 54, 8), 0.22).position.set(0, -8, 0);
    this.part(group, shared, box(56, 26, 40, 8), 0.95).position.set(0, 58, 0);
    this.part(group, shared, box(34, 13, 8, 4), 0.08).position.set(0, 59, 19);
    this.part(group, shared, drum(15, 13), 0.55).position.set(56, 56, 0);
    this.part(group, shared, drum(10, 15), 0.9).position.set(-58, 57, 0);
    this.part(group, shared, box(24, 14, 8, 4), 0.95).position.set(61, 34, 24);
    const lens = new THREE.Group();
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, -6, 0);
    group.add(lens);
    this.part(lens, shared, drum(43, 28, 4), 0.95).position.set(0, 36, 0);
    this.part(lens, shared, drum(37, 26, 4), 0.42).position.set(0, 56, 0);
    this.part(lens, shared, drum(28, 6), 0.95).position.set(0, 69, 0);
    this.part(lens, shared, drum(23, 6), 0.04).position.set(0, 72, 0);
    const glint = new THREE.Mesh(this.track(new THREE.CircleGeometry(5.5, 20)), this.track(new THREE.ShaderMaterial({
      vertexShader, fragmentShader: flatFragment,
      uniforms: { uGrow: { value: 0 }, uColor: { value: new THREE.Color().setRGB(0.945, 0.937, 0.929) } },
    })));
    glint.position.set(-8, 3, 76.5);
    group.add(glint);
  }

  /** `t` runs from 0 before the first scroll to 1 after it. */
  place(layout: Layout, t: number) {
    this.places = layout.places;
    this.travel(t);
    for (const body of this.bodies) {
      const place = layout.places[body.name];
      body.group.visible = !!place;
      if (!place) continue;
      body.scale = place.scale;
      body.x = body.homeX;
      body.y = body.homeY;
      body.vx = body.vy = 0;
      body.tilt.set(0, 0, 0);
      body.spin.set(0, 0, 0);
    }
    this.cable.place(layout.cable);
  }

  /** Sends everything to where it belongs at this point of the scroll. */
  travel(t: number) {
    for (const body of this.bodies) {
      const place = this.places[body.name];
      if (!place) continue;
      const { x, y } = place.before ?? place;
      body.homeX = x + (place.x - x) * t;
      body.homeY = y + (place.y - y) * t;
    }
  }

  /** The moving liquid carries anything close to it. */
  drag(x: number, y: number, vx: number, vy: number, reach: number, dt: number) {
    for (const body of this.bodies) {
      if (body.held || !body.group.visible) continue;
      const dx = x - body.x, dy = y - body.y;
      const range = reach + body.radius * body.scale;
      const near = 1 - Math.hypot(dx, dy) / range;
      if (near <= 0) continue;
      const pull = near * near * Math.min(1, dt * 9);
      body.vx += (vx * 0.8 - body.vx) * pull;
      body.vy += (vy * 0.8 - body.vy) * pull;
      body.spin.y += vx * 0.011 * pull;
      body.spin.x += vy * 0.011 * pull;
      body.spin.z += ((dy * vx - dx * vy) / (range * range)) * 1.6 * pull;
    }
    this.cable.drag(x, y, vx, vy, reach, dt);
  }

  /** A splash throws things outward. */
  burst(x: number, y: number, speed: number, reach: number) {
    for (const body of this.bodies) {
      if (body.held || !body.group.visible) continue;
      const dx = body.x - x, dy = body.y - y;
      const distance = Math.hypot(dx, dy) || 1;
      const near = 1 - distance / (reach + body.radius * body.scale);
      if (near <= 0) continue;
      const push = speed * near;
      body.vx += (dx / distance) * push;
      body.vy += (dy / distance) * push;
      body.spin.y += (dx / distance) * push * 0.011;
      body.spin.x += (dy / distance) * push * 0.011;
      body.spin.z += (dx > 0 ? -1 : 1) * push * 0.004;
    }
    this.cable.burst(x, y, speed, reach);
  }

  private find(x: number, y: number) {
    let best: Body | null = null;
    for (const body of this.bodies) {
      if (!body.group.visible) continue;
      if (Math.hypot(x - body.x, y - body.y) < body.radius * body.scale * 0.82) best = body;
    }
    return best;
  }

  over(x: number, y: number) {
    return this.cable.over(x, y) || !!this.find(x, y);
  }

  grab(x: number, y: number): Grip | null {
    if (this.cable.over(x, y)) {
      this.cable.move(x, y);
      return this.cable;
    }
    const best = this.find(x, y);
    if (!best) return null;
    const body = best;
    body.held = true;
    body.press = 1;
    let toX = x, toY = y;
    const offsetX = body.x - x, offsetY = body.y - y;
    return {
      move: (nx, ny) => { toX = nx; toY = ny; },
      pull: (dt) => {
        const follow = Math.min(1, dt * 16);
        const nx = body.x + (toX + offsetX - body.x) * follow;
        const ny = body.y + (toY + offsetY - body.y) * follow;
        body.vx = (nx - body.x) / dt;
        body.vy = (ny - body.y) / dt;
        body.x = nx;
        body.y = ny;
        body.spin.y += body.vx * 0.02 * dt;
        body.spin.x += body.vy * 0.02 * dt;
      },
      release: () => { body.held = false; },
    };
  }

  update(dt: number, time: number, calm: number, pointer: { x: number; y: number }) {
    for (const body of this.bodies) {
      if (!body.group.visible) continue;
      if (!body.held) {
        const bob = Math.sin(time * 0.9 + body.phase) * 7 * calm * body.scale;
        const sway = Math.cos(time * 0.6 + body.phase * 1.3) * 5 * calm * body.scale;
        body.vx += ((body.homeX + sway - body.x) * 11 - body.vx * 2.6) * dt;
        body.vy += ((body.homeY + bob - body.y) * 11 - body.vy * 2.6) * dt;
        body.x += body.vx * dt;
        body.y += body.vy * dt;
        body.press = Math.max(0, body.press - dt * 5);
      }
      for (const axis of ["x", "y", "z"] as const) {
        body.spin[axis] = THREE.MathUtils.clamp(body.spin[axis] + (-body.tilt[axis] * 15 - body.spin[axis] * 2.4) * dt, -11, 11);
        body.tilt[axis] += body.spin[axis] * dt;
      }
    }

    const monitor = this.bodies[0];
    const look = new THREE.Vector2(pointer.x - monitor.x, monitor.y - pointer.y);
    look.multiplyScalar(1 / Math.max(260, look.length()));
    this.gaze.lerp(look, Math.min(1, dt * 7));
    this.nextBlink -= dt * calm;
    if (this.nextBlink < 0) {
      this.nextBlink = 2.2 + ((time * 7.3) % 3.4);
      this.blink = 1;
    }
    this.blink = Math.max(0, this.blink - dt * 6);
    this.cable.update(dt, time, calm);
  }

  /** Copies the physics into the scene. */
  sync(width: number, height: number, ratio: number) {
    for (const body of this.bodies) {
      const { group, pose, tilt } = body;
      const gx = body.x - width / 2;
      const gy = height / 2 - body.y;
      group.position.set(gx, gy, 0);
      group.rotation.set(pose.x + tilt.x, pose.y + tilt.y, pose.z + tilt.z);
      group.scale.setScalar(body.scale * (1 - 0.07 * body.press));
      body.shared.uCenter.value.set(body.x * ratio, (height - body.y) * ratio);
      body.shared.uRatio.value = ratio;
    }
    const lid = 1 - Math.sin(this.blink * Math.PI) * 0.88;
    for (const eye of this.eyes) {
      eye.position.x = eye.userData.x + this.gaze.x * 24;
      eye.position.y = 26 + this.gaze.y * 20;
      eye.scale.y = lid;
    }
    this.cable.sync(width, height, ratio);
  }

  dispose() {
    this.garbage.forEach((g) => g.dispose());
  }
}

export interface Grip {
  move(x: number, y: number): void;
  pull(dt: number): void;
  release(): void;
}

const LINKS = 20;
const SIDES = 9;

/** A loose cable hanging from the top edge, with a plug on the end. */
class Cable implements Grip {
  private points = Array.from({ length: LINKS }, () => ({ x: 0, y: 0, px: 0, py: 0 }));
  private geometry = new THREE.BufferGeometry();
  private shared: Shared = { uCenter: { value: new THREE.Vector2() }, uRatio: { value: 1 } };
  private plug = new THREE.Group();
  private tube: THREE.Mesh;
  private shown = true;
  private link = 10;
  private anchor = 0;
  private scale = 1;
  private held: { x: number; y: number } | null = null;

  constructor(objects: Objects) {
    const count = LINKS * SIDES;
    const index: number[] = [];
    for (let i = 0; i < LINKS - 1; i++) {
      for (let s = 0; s < SIDES; s++) {
        const a = i * SIDES + s, b = i * SIDES + ((s + 1) % SIDES);
        index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
      }
    }
    this.geometry.setIndex(index);
    this.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    const tube = this.tube = objects.part(objects.scene, this.shared, this.geometry, 0.6);
    tube.frustumCulled = false;
    tube.children[0].frustumCulled = false;

    // The plug points along its own -y axis.
    objects.part(this.plug, this.shared, box(19, 26, 19, 7), 0.5).position.set(0, -8, 0);
    objects.part(this.plug, this.shared, box(46, 62, 24, 9), 1).position.set(0, -46, 0);
    objects.part(this.plug, this.shared, box(31, 34, 13, 2), 0.72).position.set(0, -90, 0);
    for (const x of [-7.5, 7.5]) objects.part(this.plug, this.shared, box(7, 8, 3, 1), 0.02, 0).position.set(x, -94, 7);
    objects.scene.add(this.plug);
  }

  place(plan: Layout["cable"]) {
    this.shown = !!plan;
    this.tube.visible = this.plug.visible = this.shown;
    if (!plan) return;
    const { x, length, scale } = plan;
    this.anchor = x;
    this.scale = scale;
    this.link = length / (LINKS - 1);
    this.points.forEach((p, i) => {
      p.x = p.px = x + Math.sin(i * 0.35) * 10;
      p.y = p.py = -30 + i * this.link;
    });
  }

  private push(p: { px: number; py: number }, vx: number, vy: number) {
    p.px -= vx;
    p.py -= vy;
  }

  drag(x: number, y: number, vx: number, vy: number, reach: number, dt: number) {
    if (this.held) return;
    for (const p of this.points) {
      const near = 1 - Math.hypot(x - p.x, y - p.y) / reach;
      if (near > 0) this.push(p, vx * near * dt * 0.16, vy * near * dt * 0.16);
    }
  }

  burst(x: number, y: number, speed: number, reach: number) {
    for (const p of this.points) {
      const dx = p.x - x, dy = p.y - y;
      const distance = Math.hypot(dx, dy) || 1;
      const near = 1 - distance / reach;
      if (near > 0) this.push(p, (dx / distance) * speed * near * 0.014, (dy / distance) * speed * near * 0.014);
    }
  }

  over(x: number, y: number) {
    if (!this.shown) return false;
    const end = this.points[LINKS - 1];
    const before = this.points[LINKS - 3];
    const length = Math.hypot(end.x - before.x, end.y - before.y) || 1;
    const cx = end.x + ((end.x - before.x) / length) * 55 * this.scale;
    const cy = end.y + ((end.y - before.y) / length) * 55 * this.scale;
    return Math.hypot(x - cx, y - cy) < 58 * this.scale;
  }

  move(x: number, y: number) {
    this.held = { x, y };
  }
  pull() {}
  release() {
    this.held = null;
  }

  update(dt: number, time: number, calm: number) {
    if (!this.shown) return;
    const step = Math.min(dt, 1 / 50);
    this.points.forEach((p, i) => {
      const vx = (p.x - p.px) * 0.988;
      const vy = (p.y - p.py) * 0.988;
      p.px = p.x;
      p.py = p.y;
      p.x += vx + Math.sin(time * 0.8 + i * 0.12) * 14 * calm * step * step;
      p.y += vy + 900 * step * step;
    });
    const end = this.points[LINKS - 1];
    for (let round = 0; round < 14; round++) {
      this.points[0].x = this.anchor;
      this.points[0].y = -30;
      if (this.held) {
        end.x = this.held.x;
        end.y = this.held.y - 40 * this.scale;
      }
      for (let i = 1; i < LINKS; i++) {
        const a = this.points[i - 1], b = this.points[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const off = ((d - this.link) / d) * 0.5;
        a.x += dx * off;
        a.y += dy * off;
        b.x -= dx * off;
        b.y -= dy * off;
      }
    }
    this.points[0].x = this.anchor;
    this.points[0].y = -30;
  }

  sync(width: number, height: number, ratio: number) {
    if (!this.shown) return;
    const position = this.geometry.attributes.position as THREE.BufferAttribute;
    const normal = this.geometry.attributes.normal as THREE.BufferAttribute;
    const radius = 7.5 * this.scale;
    let tx = 0, ty = -1;
    for (let i = 0; i < LINKS; i++) {
      const a = this.points[Math.max(0, i - 1)], b = this.points[Math.min(LINKS - 1, i + 1)];
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      tx = (b.x - a.x) / length;
      ty = -(b.y - a.y) / length;
      const x = this.points[i].x - width / 2;
      const y = height / 2 - this.points[i].y;
      for (let s = 0; s < SIDES; s++) {
        const angle = (s / SIDES) * Math.PI * 2;
        const across = Math.cos(angle), toward = Math.sin(angle);
        normal.setXYZ(i * SIDES + s, -ty * across, tx * across, toward);
        position.setXYZ(i * SIDES + s, x - ty * across * radius, y + tx * across * radius, toward * radius);
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;

    const end = this.points[LINKS - 1];
    this.plug.position.set(end.x - width / 2, height / 2 - end.y, 0);
    this.plug.rotation.set(0, 0.5, Math.atan2(ty, tx) + Math.PI / 2, "ZYX");
    this.plug.scale.setScalar(this.scale);
    this.shared.uCenter.value.set(end.x * ratio, (height - end.y) * ratio);
    this.shared.uRatio.value = ratio;
  }
}
