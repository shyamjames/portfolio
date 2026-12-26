// The room is drawn like a pen sketch: paper, thin lines, and hatching that follows the surfaces.
// PAINTED is set in the colour rooms, where paint runs down the walls instead of ink.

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

/** Fills the screen, whatever the camera does. */
export const screenVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const edges = /* glsl */ `
/** How much a value changes from one screen pixel to the next, in any direction. */
float slope(float v) { return max(length(vec2(dFdx(v), dFdy(v))), 1e-6); }
/** 0 below zero and 1 above, with an edge exactly one pixel soft. */
float edge(float d) { return clamp(d / slope(d) + 0.5, 0.0, 1.0); }
`;

const pen = edges + /* glsl */ `
varying vec3 vPos;
varying vec3 vFlat;
varying vec3 vTurned;
varying vec2 vUv;
uniform vec3 uPaper, uInk, uShade;
/** Parallel strokes. weight is the share they cover, so far away they melt into an even grey. */
float strokes(vec2 p, float angle, float gap, float weight) {
  float c = (p.x * sin(angle) + p.y * cos(angle)) / gap;
  float f = slope(c);
  float line = clamp((weight * 0.5 - abs(fract(c) - 0.5)) / f + 0.5, 0.0, 1.0);
  return mix(line, weight, smoothstep(0.26, 0.6, f)) * step(0.02, weight);
}
`;

const wet = /* glsl */ `
uniform vec3 uPaint[5];
float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
/** Joins two shapes the way drops do. */
float merge(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
/** The paints in a circle, each running softly into the next. */
vec3 swatch(float k) {
  k = mod(k, 5.0);
  return mix(uPaint[int(k)], uPaint[int(mod(floor(k) + 1.0, 5.0))], smoothstep(0.3, 0.7, fract(k)));
}
/** Paints stirred together, but not mixed. */
vec3 stirred(vec2 p, float t) {
  p += 0.45 * sin(p.yx * 1.6 + vec2(0.0, 1.9) + t * 0.5);
  p += 0.26 * sin(p.yx * 3.1 + vec2(2.1, 0.4) - t * 0.4);
  p += 0.12 * sin(p.yx * 6.3 + vec2(0.7, 3.2) + t * 0.3);
  return swatch(p.x * 1.15 + p.y * 0.75);
}
`;

export const wallFragment = pen + wet + /* glsl */ `
uniform float uTime, uTop, uDrips;
uniform vec2 uHalf;
void main() {
  bool along = abs(vFlat.x) < 0.5;
  float u = along ? vPos.x : vPos.z;
  if (abs(vFlat.y) > 0.5) { gl_FragColor = vec4(uInk, 1.0); return; }
  float corner = along ? uHalf.x - abs(vPos.x) : uHalf.y - abs(vPos.z);
  float shade = exp(-vPos.y * 3.0) * 0.5 + uDrips * exp(-corner * 2.0) * 0.42;
  float side = along ? step(0.0, vFlat.z) * 40.0 : step(0.0, vFlat.x) * 40.0 + 90.0;
  float down = uTop - vPos.y;
  float dim = along ? 1.0 : 0.955;
  vec3 color = uPaper * dim;

#ifdef PAINTED
  // The brim: a band of paint that changes slowly along the wall.
  float s = u + side * 1.7;
  float reach = mix(0.45, 1.0, uDrips);
  vec3 brim = swatch(s * 0.21 + 0.4 * sin(s * 0.37));
  float ink = down - (0.13 + 0.05 * sin(s * 1.3) + 0.03 * sin(s * 2.9 + uTime * 0.25)) * reach;
  float weight = exp(-max(ink, 0.0) * 16.0) + 1e-5;
  vec3 paint = brim * weight;
  // It tints the paper below, like light through a coloured shade.
  color = mix(color, brim * dim, 0.2 * exp(-max(down, 0.0) * 0.85));
  if (down < 3.9 * reach) {
    float cell = floor(u / 0.5);
    for (float i = -1.0; i <= 1.0; i++) {
      float n = cell + i + side;
      if (hash(n) < 0.24) continue;
      float x = (cell + i + 0.5 + (hash(n + 7.0) - 0.5) * 0.5) * 0.5;
      float wide = 0.034 + 0.062 * hash(n + 3.0);
      float drop = (0.24 + 0.95 * pow(hash(n + 5.0), 2.0)) * reach * (1.0 + 0.05 * sin(uTime * 0.7 + n));
      vec3 tint = swatch(s * 0.21 + 0.4 * sin(s * 0.37) + (hash(n + 17.0) - 0.5) * 3.2);
      // A bead gathers at the tip, slides down the wall, and dries up while the next one gathers.
      float turn = fract(uTime / (15.0 + 15.0 * hash(n + 11.0)) + hash(n + 13.0));
      float run = (0.7 + 1.7 * hash(n + 19.0)) * reach;
      float bead = drop + run * smoothstep(0.0, 0.72, turn);
      float dry = 1.0 - smoothstep(0.7, 0.98, turn);
      float away = abs(u - x);
      // Where it ran, the paper keeps a trace.
      float trace = (1.0 - smoothstep(0.0, wide * 1.5, away)) * (1.0 - smoothstep(drop, drop + run, down));
      color = mix(color, tint * dim, trace * 0.16);
      float d = length(vec2(away, max(0.0, down - drop))) - wide;
      d = merge(d, length(vec2(away, max(0.0, max(down - bead, drop * 0.5 - down)))) - wide * 0.4 * dry + 0.02 * (1.0 - dry), 0.03);
      d = merge(d, length(vec2(away, (down - bead) * 0.8)) - wide * 0.86 * dry + 0.03 * (1.0 - dry), 0.05);
      ink = merge(ink, d, 0.13);
      float w = exp(-max(d, 0.0) * 16.0) * smoothstep(-0.1, 0.5 * reach, down) * 2.2;
      paint += tint * w;
      weight += w;
    }
  }
  paint = paint / weight * dim;
  // Paint dries darker along its edge.
  paint *= mix(0.87, 1.0, smoothstep(0.0, 0.03, -ink));
  // Up in the dark it turns to ink.
  paint = mix(paint, uInk, smoothstep(0.05, 1.5, -down));
#else
  // Ink runs down from the dark above.
  vec3 paint = uInk;
  float ink = down - 0.07 * uDrips;
  if (uDrips > 0.5) {
    float cell = floor(u / 0.62);
    for (float i = -1.0; i <= 1.0; i++) {
      float n = cell + i + side;
      float has = hash(n);
      if (has < 0.38) continue;
      float x = (cell + i + 0.5 + (hash(n + 7.0) - 0.5) * 0.5) * 0.62;
      float wide = 0.035 + 0.075 * hash(n + 3.0);
      float drop = (0.12 + 0.95 * pow(hash(n + 5.0), 2.4)) * (1.0 + 0.05 * sin(uTime * 0.7 + n));
      ink = merge(ink, length(vec2(u - x, max(0.0, down - drop))) - wide, 0.14);
    }
  }
#endif

  color = mix(color, uShade, strokes(vec2(u, vPos.y), 0.78, 0.075, clamp(shade, 0.0, 0.5)) * 0.8);
  // Never softer than a pixel, or a speck shows where the drips of one patch end.
  float f = min(slope(ink), slope(u) + slope(vPos.y));
  gl_FragColor = vec4(mix(paint, color, clamp(ink / f + 0.5, 0.0, 1.0)), 1.0);
}`;

export const floorFragment = pen + /* glsl */ `
uniform vec2 uHalf;
uniform vec3 uPlayer, uFloor, uSeam;
uniform float uGrain;
uniform vec4 uBlocks[BLOCKS];
float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  vec2 p = vPos.xz;
  // Floorboards.
  float board = p.x / 0.8;
  float seam = abs(fract(board) - 0.5);
  float f = slope(board);
  float lines = smoothstep(0.5 - 0.009 - f, 0.5 - 0.009 + f * 0.4, seam);
  float id = floor(board);
  float joint = (p.y + hash(id) * 3.6) / 3.6;
  float g = slope(joint);
  lines = max(lines, smoothstep(0.5 - 0.0022 - g, 0.5 - 0.0022 + g * 0.4, abs(fract(joint) - 0.5)));
  vec3 color = uFloor * 0.985 * (1.0 + (hash(id * 3.7 + floor(joint) * 1.3) - 0.5) * uGrain);
  color = mix(color, uSeam, lines * 0.75);

  float wall = min(uHalf.x - abs(p.x), uHalf.y - abs(p.y));
  float shade = exp(-wall * 2.6) * 0.5;
  for (int i = 0; i < BLOCKS; i++) {
    vec4 b = uBlocks[i];
    vec2 d = max(abs(p - b.xy - vec2(0.16, 0.12)) - b.zw, 0.0);
    shade = max(shade, 0.52 * (1.0 - smoothstep(0.0, 0.42, length(d))));
  }
  color = mix(color, uShade, strokes(p, 0.78, 0.09, clamp(shade, 0.0, 0.52)) * 0.8);
  // The visitor's shadow.
  float spread = length((p - uPlayer.xy - vec2(0.07, 0.03)) / vec2(1.25, 1.0));
  float under = edge(0.36 * uPlayer.z - spread);
  color = mix(color, uInk, under * strokes(p, 0.78, 0.055, 0.5));
  gl_FragColor = vec4(color, 1.0);
}`;

const lit = /* glsl */ `
uniform vec3 uTint, uDark;
float light() {
  return clamp(dot(normalize(vTurned), normalize(vec3(-0.45, 0.8, 0.5))) * 0.5 + 0.5, 0.0, 1.0);
}
`;

export const thingFragment = pen + lit + /* glsl */ `
uniform float uTone;
void main() {
  float l = light();
  vec3 a = abs(vFlat);
  vec2 p = a.y > 0.6 ? vPos.xz : (a.x > a.z ? vPos.zy : vPos.xy);
  vec3 color = mix(uDark, uTint, uTone * mix(0.8, 1.0, l));
  color = mix(color, uShade, strokes(p, 0.78, 0.045, smoothstep(0.62, 0.15, l) * 0.6) * 0.9);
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
  float alpha = edge(-d);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(uInk, alpha);
}`;

/** The outside of the bucket, with paint that has run over its rim. AROUND and TALL are its size in metres. */
export const bucketFragment = pen + wet + lit + /* glsl */ `
uniform float uTime;
void main() {
  float l = light();
  vec2 p = vec2(vUv.x * AROUND, vUv.y * TALL);
  vec3 color = mix(uDark, uTint, 0.8 * mix(0.8, 1.0, l));
  color = mix(color, uShade, strokes(p, 0.78, 0.032, smoothstep(0.7, 0.2, l) * 0.6) * 0.9);
  float ring = min(abs(vUv.y - 0.27), abs(vUv.y - 0.33)) * TALL;
  color = mix(uInk, color, edge(ring - 0.004) * 0.75 + 0.25);

  float down = TALL - p.y;
  float ink = down - 0.05;
  float weight = 1e-5;
  vec3 paint = vec3(0.0);
  float cell = floor(vUv.x * 10.0);
  for (float i = -1.0; i <= 1.0; i++) {
    float n = mod(cell + i, 10.0);
    float x = (cell + i + 0.5 + (hash(n + 7.0) - 0.5) * 0.3) / 10.0;
    float drop = 0.07 + 0.25 * hash(n + 5.0) * (1.0 + 0.1 * sin(uTime * 0.8 + n * 2.0));
    float d = length(vec2((vUv.x - x) * AROUND, max(0.0, down - drop))) - 0.03 - 0.028 * hash(n + 2.0);
    ink = merge(ink, d, 0.05);
    float w = exp(-max(d, 0.0) * 40.0);
    paint += uPaint[int(mod(n, 5.0))] * w;
    weight += w;
  }
  paint = paint / weight * mix(0.9, 1.04, l) * mix(0.85, 1.0, smoothstep(0.0, 0.012, -ink));
  float f = min(slope(ink), slope(p.x) + slope(p.y));
  gl_FragColor = vec4(mix(paint, color, clamp(ink / f + 0.5, 0.0, 1.0)), 1.0);
}`;

/** The paint in the bucket, and the puddle below it. */
export const paintFragment = pen + wet + /* glsl */ `
uniform float uTime, uSeed;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float a = atan(p.y, p.x);
  float rim = 1.0 - uSeed * (0.2 + 0.07 * sin(a * 3.0 + 1.0) + 0.05 * sin(a * 5.0 + 2.0 + uTime * 0.3));
  float d = length(p) - rim;
  float alpha = edge(-d);
  if (alpha < 0.01) discard;
  vec3 color = stirred(p * 1.25 + uSeed * 3.0, uTime * 0.6);
  gl_FragColor = vec4(color * mix(0.86, 1.0, smoothstep(0.0, 0.07, -d)), alpha);
}`;

/** Paint that splashes over the screen out of the bucket, then runs off it. */
export const washFragment = edges + wet + /* glsl */ `
varying vec2 vUv;
uniform float uTime, uCover, uDrain, uAspect;
uniform vec2 uFrom;
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * vec2(uAspect, 1.0);
  vec2 q = p - uFrom;
  float a = atan(q.y, q.x);
  float r = uCover * (length(vec2(uAspect, 1.0)) + length(uFrom)) * 1.35;
  float d = length(q) - r * (1.0 + 0.13 * sin(a * 3.0 + 1.3) + 0.08 * sin(a * 7.0 - 2.0) + 0.04 * sin(a * 13.0 + uTime * 2.0));
  // Drops fly ahead of the splash.
  for (float i = 0.0; i < 7.0; i++) {
    float turn = i * 0.9 + hash(i) * 0.7;
    d = merge(d, length(q - vec2(cos(turn), sin(turn)) * r * (1.2 + 0.4 * hash(i + 4.0))) - r * (0.05 + 0.08 * hash(i + 9.0)), 0.16 * uCover);
  }
  if (uDrain > 0.0) {
    // Its upper edge slides down, faster here and slower there, and leaves streaks that follow late.
    float upper = 1.08 - uDrain * (2.75 + 0.3 * sin(p.x * 2.1 + 1.0) + 0.2 * sin(p.x * 4.7 + 4.0) + 0.1 * sin(p.x * 9.1));
    float left = (p.y - upper) * 0.7;
    float cell = floor(p.x / 0.22);
    for (float i = -1.0; i <= 1.0; i++) {
      float n = cell + i + 60.0;
      if (hash(n) < 0.3) continue;
      float x = (cell + i + 0.5 + (hash(n + 7.0) - 0.5) * 0.6) * 0.22;
      float late = mix(1.12, -1.4, smoothstep(0.2 + 0.25 * hash(n + 3.0), 1.0, uDrain));
      left = merge(left, length(vec2(p.x - x, max(0.0, p.y - max(late, upper)))) - 0.012 - 0.03 * hash(n + 2.0), 0.07);
    }
    d = max(d, left);
  }
  float f = min(slope(d), slope(p.x) + slope(p.y));
  float alpha = clamp(0.5 - d / f, 0.0, 1.0);
  if (alpha < 0.004) discard;
  // Stirred finer on a narrow screen, so it shows as many colours.
  vec3 color = stirred((p + vec2(0.0, uDrain * 1.6)) * 0.95 / min(1.0, uAspect * 1.3), uTime * 0.7 + 3.0);
  gl_FragColor = vec4(color * mix(0.87, 1.0, smoothstep(0.0, 0.03, -d)), alpha);
}`;
