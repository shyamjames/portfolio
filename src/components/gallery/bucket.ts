import * as THREE from "three";
import { bucketFragment, paintFragment, roomVertex } from "./shaders";

/** What floats above the plinth. */
export interface Floater {
  object: THREE.Object3D;
  /** `eye` is where the camera is, `pour` how far it leans over to pour itself out, 0 to 1. */
  move(time: number, eye: THREE.Vector3, pour: number): void;
}

const TALL = 0.5;
const TOP = 0.34;
const BOTTOM = 0.25;
/** Of the middle of the bucket, above the plinth. */
const ABOVE = 0.62;

/** A bucket full of paint, dripping on the plinth below it. */
export function makeBucket(uniforms: Record<string, THREE.IUniform>, ink: string, paints: string[], still: boolean): Floater {
  const wet = { ...uniforms, uPaint: { value: paints.map(raw) } };
  const line = new THREE.MeshBasicMaterial({ color: ink });
  /** The same shape a little larger and seen from the inside: a pen outline from every side. */
  const behind = new THREE.MeshBasicMaterial({ color: ink, side: THREE.BackSide });
  const pail = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, y = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    pail.add(mesh);
    return mesh;
  };

  add(
    new THREE.CylinderGeometry(TOP, BOTTOM, TALL, 48, 1, true),
    new THREE.ShaderMaterial({ vertexShader: roomVertex, fragmentShader: bucketFragment, uniforms: wet, defines: { AROUND: (Math.PI * (TOP + BOTTOM)).toFixed(3), TALL: TALL.toFixed(3) } }),
  );
  add(new THREE.CylinderGeometry(TOP + 0.013, BOTTOM + 0.013, TALL + 0.02, 48), behind);
  add(new THREE.TorusGeometry(TOP, 0.022, 10, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: paints[0] }), TALL / 2);
  add(new THREE.TorusGeometry(TOP, 0.034, 10, 48).rotateX(Math.PI / 2), behind, TALL / 2);
  const paint = (seed: number, size: number) =>
    new THREE.Mesh(
      new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({ vertexShader: roomVertex, fragmentShader: paintFragment, transparent: true, uniforms: { ...wet, uSeed: { value: seed } } }),
    );
  const surface = paint(0, (TOP - 0.012) * 2);
  surface.position.y = TALL / 2 - 0.02;
  pail.add(surface);
  // The handle stands up, with a grip in the middle.
  const handle = add(new THREE.TorusGeometry(TOP + 0.03, 0.012, 8, 40, Math.PI), line, TALL / 2 - 0.05);
  handle.scale.y = 1.1;
  const grip = add(new THREE.CapsuleGeometry(0.028, 0.13, 4, 12).rotateZ(Math.PI / 2), line, TALL / 2 - 0.05 + (TOP + 0.03) * 1.1);
  grip.renderOrder = 1;

  const lean = new THREE.Group().add(pail);
  const puddle = paint(1, 0.86);
  puddle.position.y = 0.006;
  const drops = [0, 1, 2].map((i) => {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 10), new THREE.MeshBasicMaterial({ color: paints[(i * 2) % paints.length] }));
    drop.visible = !still;
    return drop;
  });
  const object = new THREE.Group().add(lean, puddle, ...drops);

  return {
    object,
    move(time, eye, pour) {
      const x = eye.x - object.position.x;
      const z = eye.z - object.position.z;
      const bob = still ? 0 : Math.sin(time * 1.4) * 0.035;
      // Always tipped towards whoever looks, so the paint shows.
      lean.rotation.set(0.5 + pour * 0.75 + (still ? 0 : Math.sin(time * 0.9) * 0.05), Math.atan2(x, z), 0, "YXZ");
      lean.position.y = ABOVE + bob + pour * 0.12;
      lean.scale.setScalar(1 + pour * 0.12);
      pail.rotation.y = still ? 0.5 : time * 0.28;
      drops.forEach((drop, i) => {
        if (still) return;
        // One lets go of the bucket every now and then, and falls on the plinth.
        const t = (time * 0.42 + i / 3) % 1;
        const fall = Math.max(0, (t - 0.5) / 0.5);
        const from = ABOVE + bob - TALL * 0.42;
        const angle = Math.atan2(x, z) + (i - 1) * 0.5;
        drop.position.set(Math.sin(angle) * 0.2, Math.max(0.01, from - fall * fall * from), Math.cos(angle) * 0.2);
        const size = Math.min(1, t * 2.4);
        drop.scale.set(size, size * (1 + Math.min(0.9, fall * 2)), size);
      });
    },
  };
}

/** The mouse pointer as a sculpture. It floats there while there is nowhere else to go. */
export function makePointer(material: THREE.Material, outline: (geometry: THREE.BufferGeometry, parent: THREE.Object3D) => void, still: boolean): Floater {
  const arrow = new THREE.Shape();
  [[0, 0], [0, -34], [8, -26.6], [13.4, -39.2], [19, -36.8], [13.6, -24.6], [24.6, -24]].forEach(([x, y], i) => (i ? arrow.lineTo(x, y) : arrow.moveTo(x, y)));
  const geometry = new THREE.ExtrudeGeometry(arrow, { depth: 7, bevelEnabled: false }).center().scale(0.027, 0.027, 0.027);
  const pointer = new THREE.Mesh(geometry, material);
  pointer.rotation.z = 0.18;
  outline(geometry, pointer);
  const object = new THREE.Group().add(pointer);
  return {
    object,
    move(time) {
      pointer.position.y = 0.78 + (still ? 0 : Math.sin(time * 1.4) * 0.05);
      if (!still) pointer.rotation.y = time * 0.5;
    },
  };
}

/** A colour as the shaders use it: exactly as written, without conversion to linear light. */
export function raw(color: string) {
  const n = parseInt(color.slice(1), 16);
  return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}
