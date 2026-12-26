import * as THREE from "three";
import type { Thread } from "./thread";
import { PARTS, type Travel } from "./travel";
import {
  MAX_BEADS,
  MAX_HOMES,
  MAX_PARTS,
  composeFragment,
  curlFragment,
  divergenceFragment,
  pourFragment,
  pressureFragment,
  projectFragment,
  quadVertex,
  stillFragment,
  swirlFragment,
  tensionFragment,
  velocityFragment,
} from "./shaders";

const PRESSURE_ROUNDS = 16;

export interface Stroke {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  vx: number;
  vy: number;
  /** 0 to 1: how firmly the pointer drags the liquid. */
  grip: number;
  radius: number;
  /** Radius of ink to add along the stroke; 0 only stirs. */
  pour: number;
  /** 0 to 1: how long the ink stays before it creeps back. */
  wet: number;
}

/** Ink along the bottom of the page: how high it stands on both sides, and its waves. */
export interface Tide {
  left: number;
  right: number;
  waves: number;
  time: number;
}

export interface Circle {
  x: number;
  y: number;
  radius: number;
}

export interface FluidInput {
  stroke: Stroke | null;
  burst: (Circle & { strength: number; seed: number }) | null;
  homes: Circle[];
  /** Where a pool was before it moved away. */
  left: Circle | null;
  tide: Tide;
  flood: Circle | null;
  drain: Circle | null;
  full: boolean;
}

class Swap {
  read: THREE.WebGLRenderTarget;
  write: THREE.WebGLRenderTarget;
  constructor(width: number, height: number) {
    this.read = target(width, height);
    this.write = target(width, height);
  }
  flip() {
    [this.read, this.write] = [this.write, this.read];
  }
  dispose() {
    this.read.dispose();
    this.write.dispose();
  }
}

function target(width: number, height: number) {
  return new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    format: THREE.RGFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    generateMipmaps: false,
  });
}

type Uniforms = Record<string, THREE.IUniform>;

/** A small real-time liquid. Coordinates coming in are CSS pixels with y pointing down. */
export class Fluid {
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private triangle: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
  private size = new THREE.Vector2(1, 1);
  private homes = Array.from({ length: MAX_HOMES }, () => new THREE.Vector3(-1e5, -1e5, 0));
  private tide = { value: new THREE.Vector4() };
  private neck = { value: new THREE.Vector4(-1e5, 0, 1, 0) };
  private neckWidth = 0;
  private velocity!: Swap;
  private pressure!: Swap;
  private ink!: Swap;
  private curl!: THREE.WebGLRenderTarget;
  private divergence!: THREE.WebGLRenderTarget;
  private grid = { value: new THREE.Vector2() };
  private cell = { value: 1 };
  private inkTexel = { value: new THREE.Vector2() };
  private inkSize = { value: new THREE.Vector2() };
  private soft = { value: 3 };
  private stroke = { value: new THREE.Vector4() };
  private lastStrength = 0;
  private passes: Record<string, THREE.RawShaderMaterial>;

  constructor(private renderer: THREE.WebGLRenderer) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));

    const pass = (fragmentShader: string, uniforms: Uniforms) =>
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: quadVertex,
        fragmentShader,
        uniforms: { uRes: { value: this.size }, ...uniforms },
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
      });
    const map = () => ({ value: null as THREE.Texture | null });
    const number = (value = 0) => ({ value });
    const homes = { value: this.homes };

    this.passes = {
      velocity: pass(velocityFragment, {
        uVelocity: map(), uDt: number(), uDrag: number(1.5), uStroke: this.stroke,
        uStrokeVelocity: { value: new THREE.Vector2() }, uStrokeRadius: number(1), uStrokeGrip: number(),
        uPush: { value: new THREE.Vector4(0, 0, 1, 0) }, uSeed: number(),
      }),
      curl: pass(curlFragment, { uVelocity: map(), uTexel: this.grid, uCell: this.cell }),
      swirl: pass(swirlFragment, {
        uVelocity: map(), uCurl: map(), uTexel: this.grid, uCell: this.cell, uDt: number(), uSwirl: number(9),
      }),
      divergence: pass(divergenceFragment, {
        uVelocity: map(), uTexel: this.grid, uCell: this.cell, uBurst: { value: new THREE.Vector4() },
      }),
      pressure: pass(pressureFragment, { uPressure: map(), uDivergence: map(), uTexel: this.grid, uCell: this.cell }),
      project: pass(projectFragment, { uPressure: map(), uVelocity: map(), uTexel: this.grid, uCell: this.cell }),
      pour: pass(pourFragment, {
        uInk: map(), uVelocity: map(), uDt: number(), uStroke: this.stroke, uPourRadius: number(), uPourWet: number(),
        uDrying: number(0.16), uLeft: { value: new THREE.Vector3(0, 0, -1) }, uSoft: this.soft, uHomes: homes, uNeck: this.neck, uTide: this.tide,
        uFlood: { value: new THREE.Vector3(0, 0, -1) }, uDrain: { value: new THREE.Vector3(0, 0, -1) },
      }),
      tension: pass(tensionFragment, { uInk: map(), uTexel: this.inkTexel, uStep: number(1), uFull: number(), uHomes: homes, uNeck: this.neck, uTide: this.tide }),
      still: pass(stillFragment, { uFull: number(), uHomes: homes, uNeck: this.neck, uTide: this.tide }),
      compose: pass(composeFragment, { uInk: map(), uPlain: map(), uTurned: map(), uInkSize: this.inkSize, uTurn: { value: new THREE.Vector3(0, 0, -10) },
        uPart: { value: Array.from({ length: MAX_PARTS }, () => new THREE.Vector4()) },
        uMove: { value: Array.from({ length: MAX_PARTS }, () => new THREE.Vector2()) },
        uRoof: { value: new THREE.Vector2(-1e4, 1) },
        uUncover: { value: new THREE.Vector4(0, 0, 1, 0) },
        uThread: { value: new THREE.Vector3() }, uPluck: { value: new THREE.Vector4(1, 0, 0.5, 0) },
        uBeads: { value: Array.from({ length: MAX_BEADS }, () => new THREE.Vector2()) },
      }),
    };
    this.triangle = new THREE.Mesh(geometry, this.passes.compose);
    this.triangle.frustumCulled = false;
    this.scene.add(this.triangle);
  }

  /** `texel` is the size of one ink cell in CSS pixels. Smaller is sharper and slower. */
  resize(width: number, height: number, texel: number) {
    this.releaseTargets();
    this.size.set(width, height);
    const inkWidth = Math.ceil(width / texel);
    const inkHeight = Math.ceil(height / texel);
    this.cell.value = Math.max(texel * 3.5, Math.max(width, height) / 220);
    const gridWidth = Math.ceil(width / this.cell.value);
    const gridHeight = Math.ceil(height / this.cell.value);
    this.grid.value.set(1 / gridWidth, 1 / gridHeight);
    this.inkSize.value.set(inkWidth, inkHeight);
    this.inkTexel.value.set(1 / inkWidth, 1 / inkHeight);
    this.soft.value = texel * 1.6;
    this.velocity = new Swap(gridWidth, gridHeight);
    this.pressure = new Swap(gridWidth, gridHeight);
    this.curl = target(gridWidth, gridHeight);
    this.divergence = target(gridWidth, gridHeight);
    this.ink = new Swap(inkWidth, inkHeight);
    const clear = [this.velocity.read, this.velocity.write, this.pressure.read, this.pressure.write, this.ink.read, this.ink.write];
    for (const t of clear) {
      this.renderer.setRenderTarget(t);
      this.renderer.clear(true, false, false);
    }
    this.renderer.setRenderTarget(null);
  }

  /** Where the line beside the jobs widens into the ink below it. `surface` is where that ink begins. */
  setNeck(x: number, surface: number, length: number, width: number) {
    this.neck.value.set(x, this.size.y - surface + length, length, width);
    this.neckWidth = width;
  }

  /** 0 to 1: how far the neck has risen out of the pool. */
  growNeck(grown: number) {
    this.neck.value.w = this.neckWidth * grown;
  }

  private setHomes(homes: Circle[], tide: Tide) {
    this.tide.value.set(tide.left, tide.right, tide.waves, tide.time);
    this.homes.forEach((slot, i) => {
      const h = homes[i];
      if (h) slot.set(h.x, this.size.y - h.y, h.radius);
      else slot.set(-1e5, -1e5, 0);
    });
  }

  private draw(name: string, output: THREE.WebGLRenderTarget | null) {
    this.triangle.material = this.passes[name];
    this.renderer.setRenderTarget(output);
    this.renderer.render(this.scene, this.camera);
  }

  step(dt: number, input: FluidInput) {
    const { velocity, swirl, curl, divergence, pressure, project, pour, tension } = this.passes;
    const height = this.size.y;
    const s = input.stroke;
    this.setHomes(input.homes, input.tide);

    if (s) this.stroke.value.set(s.x0, height - s.y0, s.x1, height - s.y1);
    velocity.uniforms.uVelocity.value = this.velocity.read.texture;
    velocity.uniforms.uDt.value = dt;
    velocity.uniforms.uStrokeGrip.value = s ? s.grip : 0;
    velocity.uniforms.uStrokeRadius.value = s ? s.radius : 1;
    velocity.uniforms.uStrokeVelocity.value.set(s ? s.vx : 0, s ? -s.vy : 0);
    const b = input.burst;
    const strength = b ? b.strength : 0;
    if (b) {
      velocity.uniforms.uPush.value.set(b.x, height - b.y, b.radius, 0);
      velocity.uniforms.uSeed.value = b.seed;
    }
    velocity.uniforms.uPush.value.w = strength - this.lastStrength;
    this.lastStrength = strength;
    this.draw("velocity", this.velocity.write);
    this.velocity.flip();

    curl.uniforms.uVelocity.value = this.velocity.read.texture;
    this.draw("curl", this.curl);
    swirl.uniforms.uVelocity.value = this.velocity.read.texture;
    swirl.uniforms.uCurl.value = this.curl.texture;
    swirl.uniforms.uDt.value = dt;
    this.draw("swirl", this.velocity.write);
    this.velocity.flip();

    divergence.uniforms.uVelocity.value = this.velocity.read.texture;
    divergence.uniforms.uBurst.value.set(b ? b.x : 0, b ? height - b.y : 0, b ? b.radius : 1, b ? b.strength : 0);
    this.draw("divergence", this.divergence);

    pressure.uniforms.uDivergence.value = this.divergence.texture;
    for (let i = 0; i < PRESSURE_ROUNDS; i++) {
      pressure.uniforms.uPressure.value = this.pressure.read.texture;
      this.draw("pressure", this.pressure.write);
      this.pressure.flip();
    }
    project.uniforms.uPressure.value = this.pressure.read.texture;
    project.uniforms.uVelocity.value = this.velocity.read.texture;
    this.draw("project", this.velocity.write);
    this.velocity.flip();

    pour.uniforms.uInk.value = this.ink.read.texture;
    pour.uniforms.uVelocity.value = this.velocity.read.texture;
    pour.uniforms.uDt.value = dt;
    pour.uniforms.uPourRadius.value = s ? s.pour : 0;
    pour.uniforms.uPourWet.value = s ? s.wet : 0;
    this.setCircle(pour.uniforms.uFlood.value, input.flood);
    this.setCircle(pour.uniforms.uDrain.value, input.drain);
    this.setCircle(pour.uniforms.uLeft.value, input.left);
    this.draw("pour", this.ink.write);
    this.ink.flip();

    tension.uniforms.uStep.value = Math.min(dt * 60, 1.4);
    tension.uniforms.uFull.value = input.full ? 1 : 0;
    for (let i = 0; i < 2; i++) {
      tension.uniforms.uInk.value = this.ink.read.texture;
      this.draw("tension", this.ink.write);
      this.ink.flip();
    }
  }

  private setCircle(uniform: THREE.Vector3, circle: Circle | null) {
    if (circle) uniform.set(circle.x, this.size.y - circle.y, circle.radius);
    else uniform.set(0, 0, -1);
  }

  /** Jumps straight to the resting (or fully poured) picture. */
  settle(homes: Circle[], tide: Tide, full: boolean) {
    this.setHomes(homes, tide);
    this.passes.still.uniforms.uFull.value = full ? 1 : 0;
    this.draw("still", this.ink.write);
    this.ink.flip();
  }

  /** `turn` is the circle inside which the ink shows its second print. */
  compose(plain: THREE.Texture, turned: THREE.Texture, turn: Circle, thread: Thread, travel: Travel, ratio: number) {
    const { uInk, uPlain, uTurned, uTurn, uThread, uPluck, uBeads, uPart, uMove, uRoof, uUncover } = this.passes.compose.uniforms;
    PARTS.forEach((part, i) => {
      const { x, y, width, height } = travel.reach[part];
      // The letters of the name are a little larger than their box.
      const pad = part === "name" ? width * 0.03 : 6;
      // It must not reach the jobs, or their first line would move along with it.
      const floor = part === "name" ? travel.start.jobs.y : Infinity;
      uPart.value[i].set(x - pad, y - Math.min(pad, 4), x + width + pad, Math.min(floor, y + height + Math.min(pad, 12)));
      const move = travel.moveOf(part);
      // At rest the words sit on whole pixels of the screen. Between two of them they would blur.
      const settle = (by: number) => (travel.settled ? Math.round(by * ratio) / ratio : by);
      uMove.value[i].set(settle(move.x), settle(move.y));
    });
    uRoof.value.set(travel.roof.at, travel.roof.soft);
    const lid = travel.uncover();
    uUncover.value.set(lid.down ? 1 : 0, lid.at, lid.soft, lid.shown);
    uInk.value = this.ink.read.texture;
    uPlain.value = plain;
    uTurned.value = turned;
    uTurn.value.set(turn.x, this.size.y - turn.y, turn.radius);
    const height = this.size.y;
    const { from, to, at, amount } = thread.pluck;
    uThread.value.set(thread.x, height - thread.tip, thread.half);
    uPluck.value.set(height - from, height - to, height - at, amount);
    uBeads.value.forEach((slot: THREE.Vector2, i: number) => slot.set(height - (thread.beads[i]?.y ?? 0), thread.beads[i]?.radius ?? 0));
    this.draw("compose", null);
  }

  private releaseTargets() {
    this.velocity?.dispose();
    this.pressure?.dispose();
    this.ink?.dispose();
    this.curl?.dispose();
    this.divergence?.dispose();
  }

  dispose() {
    this.releaseTargets();
    this.triangle.geometry.dispose();
    Object.values(this.passes).forEach((m) => m.dispose());
  }
}
