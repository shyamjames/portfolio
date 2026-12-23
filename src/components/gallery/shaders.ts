// The room is drawn like a pen sketch: paper, thin lines, and hatching that follows the surfaces.

export const roomVertex = /* glsl */ `
varying vec3 vPos;
varying vec3 vFlat;
varying vec3 vTurned;
varying vec2 vUv;
void main() {
  vPos = position;
  vFlat = normal;
  vTurned = normalize(mat3(modelMatrix) * normal);
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const pen = /* glsl */ `
varying vec3 vPos;
varying vec3 vFlat;
varying vec3 vTurned;
varying vec2 vUv;
const vec3 PAPER = vec3(0.945, 0.937, 0.929);
const vec3 INK = vec3(0.024, 0.02, 0.024);
/** Parallel strokes. weight is the share they cover, so far away they melt into an even grey. */
float strokes(vec2 p, float angle, float gap, float weight) {
  float c = (p.x * sin(angle) + p.y * cos(angle)) / gap;
  float f = fwidth(c);
  float line = 1.0 - smoothstep(weight * 0.5 - f * 0.7, weight * 0.5 + f * 0.7, abs(fract(c) - 0.5));
  return mix(line, weight, smoothstep(0.3, 0.8, f)) * step(0.02, weight);
}
float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
`;

export const wallFragment = pen + /* glsl */ `
uniform float uTime, uTop, uDrips;
uniform vec2 uHalf;
float merge(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
void main() {
  bool along = abs(vFlat.x) < 0.5;
  float u = along ? vPos.x : vPos.z;
  if (abs(vFlat.y) > 0.5) { gl_FragColor = vec4(INK, 1.0); return; }
  float corner = along ? uHalf.x - abs(vPos.x) : uHalf.y - abs(vPos.z);
  float shade = exp(-vPos.y * 3.0) * 0.5 + uDrips * exp(-corner * 2.0) * 0.42;
  vec3 color = PAPER * (along ? 1.0 : 0.955);
  color = mix(color, INK, strokes(vec2(u, vPos.y), 0.78, 0.075, clamp(shade, 0.0, 0.5)) * 0.8);

  // Ink runs down from the dark above.
  float ink = uTop - vPos.y - 0.07 * uDrips;
  if (uDrips > 0.5) {
    float side = along ? step(0.0, vFlat.z) * 40.0 : step(0.0, vFlat.x) * 40.0 + 90.0;
    float cell = floor(u / 0.62);
    for (float i = -1.0; i <= 1.0; i++) {
      float n = cell + i + side;
      float has = hash(n);
      if (has < 0.38) continue;
      float x = (cell + i + 0.5 + (hash(n + 7.0) - 0.5) * 0.5) * 0.62;
      float wide = 0.035 + 0.075 * hash(n + 3.0);
      float drop = (0.12 + 0.95 * pow(hash(n + 5.0), 2.4)) * (1.0 + 0.05 * sin(uTime * 0.7 + n));
      vec2 q = vec2(u - x, max(0.0, uTop - drop - vPos.y));
      ink = merge(ink, length(q) - wide, 0.14);
    }
  }
  float f = fwidth(ink);
  color = mix(INK, color, smoothstep(-f, f, ink));
  gl_FragColor = vec4(color, 1.0);
}`;

export const floorFragment = pen + /* glsl */ `
uniform vec2 uHalf;
uniform vec3 uPlayer;
uniform vec4 uBlocks[BLOCKS];
void main() {
  vec2 p = vPos.xz;
  vec3 color = PAPER * 0.985;
  // Floorboards.
  float board = p.x / 0.8;
  float seam = abs(fract(board) - 0.5);
  float f = fwidth(board);
  float lines = smoothstep(0.5 - 0.009 - f, 0.5 - 0.009 + f * 0.4, seam);
  float id = floor(board);
  float joint = (p.y + hash(id) * 3.6) / 3.6;
  float g = fwidth(joint);
  lines = max(lines, smoothstep(0.5 - 0.0022 - g, 0.5 - 0.0022 + g * 0.4, abs(fract(joint) - 0.5)));
  color = mix(color, vec3(0.6, 0.59, 0.58), lines * 0.75);

  float wall = min(uHalf.x - abs(p.x), uHalf.y - abs(p.y));
  float shade = exp(-wall * 2.6) * 0.5;
  for (int i = 0; i < BLOCKS; i++) {
    vec4 b = uBlocks[i];
    vec2 d = max(abs(p - b.xy - vec2(0.16, 0.12)) - b.zw, 0.0);
    shade = max(shade, 0.52 * (1.0 - smoothstep(0.0, 0.42, length(d))));
  }
  color = mix(color, INK, strokes(p, 0.78, 0.09, clamp(shade, 0.0, 0.52)) * 0.8);
  // The visitor's shadow.
  float spread = length((p - uPlayer.xy - vec2(0.07, 0.03)) / vec2(1.25, 1.0));
  float edge = fwidth(spread);
  float under = 1.0 - smoothstep(0.36 * uPlayer.z - edge, 0.36 * uPlayer.z + edge, spread);
  color = mix(color, INK, under * strokes(p, 0.78, 0.055, 0.5));
  gl_FragColor = vec4(color, 1.0);
}`;

export const thingFragment = pen + /* glsl */ `
uniform float uTone;
void main() {
  float light = clamp(dot(normalize(vTurned), normalize(vec3(-0.45, 0.8, 0.5))) * 0.5 + 0.5, 0.0, 1.0);
  vec3 a = abs(vFlat);
  vec2 p = a.y > 0.6 ? vPos.xz : (a.x > a.z ? vPos.zy : vPos.xy);
  vec3 color = mix(INK * 4.0, PAPER, uTone * mix(0.8, 1.0, light));
  color = mix(color, INK, strokes(p, 0.78, 0.045, smoothstep(0.62, 0.15, light) * 0.6) * 0.9);
  gl_FragColor = vec4(color, 1.0);
}`;

export const holeFragment = pen + /* glsl */ `
uniform float uTime, uSeed;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float a = atan(p.y, p.x);
  float t = uTime + uSeed;
  float rim = 0.8 + 0.05 * sin(a * 3.0 + t * 0.9) + 0.035 * sin(a * 5.0 - t * 1.3) + 0.02 * sin(a * 8.0 + t);
  float d = length(p) - rim;
  float f = fwidth(d);
  float alpha = 1.0 - smoothstep(-f, f, d);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(INK, alpha);
}`;
