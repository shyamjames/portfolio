// All positions are CSS pixels with y pointing up. Velocities are CSS pixels per second.

export const MAX_HOMES = 8;
export const MAX_BEADS = 4;
export const MAX_PARTS = 3;

export const quadVertex = /* glsl */ `
in vec3 position;
out vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const head = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform vec2 uRes;
`;

const capsule = /* glsl */ `
uniform vec4 uStroke;      // from.xy, to.xy
float strokeDistance(vec2 p) {
  vec2 a = uStroke.xy, ab = uStroke.zw - uStroke.xy;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
  return length(p - a - ab * t);
}`;

const homes = /* glsl */ `
uniform vec3 uHomes[${MAX_HOMES}];
uniform vec4 uNeck;        // x, top, length, width: where the line beside the jobs widens into its pool
uniform vec4 uTide;        // height on the left, height on the right, height of the waves, time
float tide(float x) {
  float s = x / uRes.x;
  float waves = 0.62 * sin(x * 0.0137 - uTide.w * 0.8) + 0.38 * sin(x * 0.0299 - uTide.w * 1.25 + 1.0);
  return smoothstep(0.1, 0.26, s) * (mix(uTide.x, uTide.y, smoothstep(0.2, 0.75, s)) + uTide.z * waves);
}
float homeField(vec2 p) {
  float t = clamp((uNeck.y - p.y) / max(uNeck.z, 1.0), 0.0, 1.0);
  float w = uNeck.w * t * t;
  float f = w * w / ((p.x - uNeck.x) * (p.x - uNeck.x) + 1.0);
  float depth = max(tide(p.x), 0.0) / max(p.y, 1.0);
  f += depth * depth * depth * depth;
  for (int i = 0; i < ${MAX_HOMES}; i++) {
    vec2 d = p - uHomes[i].xy;
    f += uHomes[i].z * uHomes[i].z / (dot(d, d) + 1.0);
  }
  return f;
}`;

/** Moves the velocity along itself, then lets the pointer drag it. */
export const velocityFragment = head + capsule + /* glsl */ `
uniform sampler2D uVelocity;
uniform float uDt, uDrag;
uniform vec2 uStrokeVelocity;
uniform float uStrokeRadius, uStrokeGrip;
uniform vec4 uPush;        // x, y, radius, change in strength since the last step
uniform float uSeed;
void main() {
  vec2 here = texture(uVelocity, vUv).xy;
  vec2 v = texture(uVelocity, vUv - uDt * here / uRes).xy * exp(-uDt * uDrag);
  float d = strokeDistance(vUv * uRes) / uStrokeRadius;
  v = mix(v, uStrokeVelocity, uStrokeGrip * exp(-d * d));

  // The exact flow around a source. Solving it with few pressure rounds would come out diamond-shaped.
  vec2 away = vUv * uRes - uPush.xy;
  float reach = max(length(away), 1.0);
  float angle = atan(away.y, away.x);
  float uneven = 1.0 + 0.22 * sin(angle * 3.0 + uSeed) + 0.16 * sin(angle * 5.0 + uSeed * 2.3) + 0.12 * sin(angle * 9.0 + uSeed * 4.1);
  float r2 = uPush.z * uPush.z;
  v += uneven * uPush.w * r2 / (2.0 * reach) * (1.0 - exp(-reach * reach / r2)) * away / reach;
  outColor = vec4(v, 0.0, 1.0);
}`;

export const curlFragment = head + /* glsl */ `
uniform sampler2D uVelocity;
uniform vec2 uTexel;
uniform float uCell;
void main() {
  float l = texture(uVelocity, vUv - vec2(uTexel.x, 0.0)).y;
  float r = texture(uVelocity, vUv + vec2(uTexel.x, 0.0)).y;
  float b = texture(uVelocity, vUv - vec2(0.0, uTexel.y)).x;
  float t = texture(uVelocity, vUv + vec2(0.0, uTexel.y)).x;
  outColor = vec4(0.5 * (r - l - t + b) / uCell, 0.0, 0.0, 1.0);
}`;

/** Puts back the small swirls that a coarse grid smooths away. */
export const swirlFragment = head + /* glsl */ `
uniform sampler2D uVelocity, uCurl;
uniform vec2 uTexel;
uniform float uDt, uCell, uSwirl;
void main() {
  float l = abs(texture(uCurl, vUv - vec2(uTexel.x, 0.0)).x);
  float r = abs(texture(uCurl, vUv + vec2(uTexel.x, 0.0)).x);
  float b = abs(texture(uCurl, vUv - vec2(0.0, uTexel.y)).x);
  float t = abs(texture(uCurl, vUv + vec2(0.0, uTexel.y)).x);
  float c = texture(uCurl, vUv).x;
  vec2 n = vec2(r - l, t - b);
  n /= length(n) + 1e-3;
  vec2 v = texture(uVelocity, vUv).xy + uDt * uSwirl * uCell * c * vec2(n.y, -n.x);
  outColor = vec4(clamp(v, -4000.0, 4000.0), 0.0, 1.0);
}`;

/** Divergence minus a source, so a click adds volume and really pushes the ink outward. */
export const divergenceFragment = head + /* glsl */ `
uniform sampler2D uVelocity;
uniform vec2 uTexel;
uniform float uCell;
uniform vec4 uBurst;       // x, y, radius, strength
void main() {
  float l = texture(uVelocity, vUv - vec2(uTexel.x, 0.0)).x;
  float r = texture(uVelocity, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uVelocity, vUv - vec2(0.0, uTexel.y)).y;
  float t = texture(uVelocity, vUv + vec2(0.0, uTexel.y)).y;
  vec2 d = (vUv * uRes - uBurst.xy) / max(uBurst.z, 1.0);
  outColor = vec4(0.5 * (r - l + t - b) / uCell - uBurst.w * exp(-dot(d, d)), 0.0, 0.0, 1.0);
}`;

export const pressureFragment = head + /* glsl */ `
uniform sampler2D uPressure, uDivergence;
uniform vec2 uTexel;
uniform float uCell;
float p(vec2 uv) {
  vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
  return texture(uPressure, uv).x * inside.x * inside.y;
}
void main() {
  float s = p(vUv - vec2(uTexel.x, 0.0)) + p(vUv + vec2(uTexel.x, 0.0))
          + p(vUv - vec2(0.0, uTexel.y)) + p(vUv + vec2(0.0, uTexel.y));
  outColor = vec4(0.25 * (s - uCell * uCell * texture(uDivergence, vUv).x), 0.0, 0.0, 1.0);
}`;

export const projectFragment = head + /* glsl */ `
uniform sampler2D uPressure, uVelocity;
uniform vec2 uTexel;
uniform float uCell;
void main() {
  float l = texture(uPressure, vUv - vec2(uTexel.x, 0.0)).x;
  float r = texture(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uPressure, vUv - vec2(0.0, uTexel.y)).x;
  float t = texture(uPressure, vUv + vec2(0.0, uTexel.y)).x;
  outColor = vec4(texture(uVelocity, vUv).xy - 0.5 * vec2(r - l, t - b) / uCell, 0.0, 1.0);
}`;

/**
 * Carries the ink with the flow and adds what was poured.
 * x: how much ink is here (0 or 1, soft at the edge). y: how freshly it was poured.
 */
export const pourFragment = head + capsule + homes + /* glsl */ `
uniform sampler2D uInk, uVelocity;
uniform float uDt, uPourRadius, uPourWet, uDrying, uSoft;
uniform vec3 uFlood;       // x, y, radius (negative: off)
uniform vec3 uDrain;       // x, y, radius (negative: off)
uniform vec3 uLeft;        // the place a pool has moved away from: x, y, radius (negative: off)
float wavy(vec2 d, float size) {
  float a = atan(d.y, d.x);
  return size * (0.55 * sin(a * 3.0 + 0.7) + 0.3 * sin(a * 7.0 + 2.1) + 0.15 * sin(a * 13.0));
}
void main() {
  vec2 p = vUv * uRes;
  vec2 ink = texture(uInk, vUv - uDt * texture(uVelocity, vUv).xy / uRes).xy;
  ink.y = max(0.0, ink.y - uDt * uDrying);

  if (uPourRadius > 0.0) {
    float s = smoothstep(uSoft, -uSoft, strokeDistance(p) - uPourRadius);
    ink.x = max(ink.x, s);
    ink.y = max(ink.y, s * uPourWet);
  }
  float home = homeField(p);
  // The heart of each pool is always full, so it can refill after being pushed away.
  ink.x = max(ink.x, smoothstep(1.4, 1.7, home));
  // Ink of a pool that moved goes with it. What somebody poured there stays until it dries.
  if (uLeft.z >= 0.0) {
    float around = smoothstep(uLeft.z * 2.0, uLeft.z * 1.5, length(p - uLeft.xy));
    ink.x = max(0.0, ink.x - uDt * 5.0 * around * (1.0 - smoothstep(0.8, 1.0, home)) * (1.0 - smoothstep(0.0, 0.1, ink.y)));
  }

  if (uFlood.z >= 0.0) {
    vec2 d = p - uFlood.xy;
    ink.x = max(ink.x, smoothstep(uSoft, -uSoft, length(d) - uFlood.z - wavy(d, min(uFlood.z * 0.18, 90.0))));
  }
  if (uDrain.z >= 0.0) {
    vec2 d = p - uDrain.xy;
    float keep = smoothstep(uSoft, -uSoft, length(d) - uDrain.z - wavy(d, min(uDrain.z * 0.14, 70.0)));
    ink.x = min(ink.x, max(keep, smoothstep(0.9, 1.1, home)));
    ink.y *= keep;
  }
  outColor = vec4(ink, 0.0, 1.0);
}`;

/**
 * Keeps the edge crisp and round, like surface tension. Ink holds inside its home pools and
 * while it is wet; anywhere else the edge creeps back.
 */
export const tensionFragment = head + homes + /* glsl */ `
uniform sampler2D uInk;
uniform vec2 uTexel;
uniform float uStep, uFull;
void main() {
  vec2 c = texture(uInk, vUv).xy;
  vec2 x = vec2(uTexel.x, 0.0), y = vec2(0.0, uTexel.y);
  float near = texture(uInk, vUv - x).x + texture(uInk, vUv + x).x + texture(uInk, vUv - y).x + texture(uInk, vUv + y).x;
  float far = texture(uInk, vUv - x - y).x + texture(uInk, vUv + x - y).x + texture(uInk, vUv - x + y).x + texture(uInk, vUv + x + y).x;
  float laplacian = (4.0 * near + far - 20.0 * c.x) / 6.0;
  float hold = mix(-0.34, 0.02, smoothstep(0.0, 0.12, c.y));
  hold = mix(hold, 0.36, smoothstep(0.92, 1.08, homeField(vUv * uRes)));
  hold = mix(hold, 0.42, uFull);
  float u = clamp(c.x, 0.0, 1.0);
  u += uStep * (0.16 * laplacian + 0.55 * u * (1.0 - u) * (u - 0.5 + hold));
  outColor = vec4(clamp(u, 0.0, 1.0), c.y, 0.0, 1.0);
}`;

/** The resting picture, drawn straight away for people who prefer no motion. */
export const stillFragment = head + homes + /* glsl */ `
uniform float uFull;
void main() {
  float u = max(uFull, smoothstep(0.9, 1.1, homeField(vUv * uRes)));
  outColor = vec4(u, 0.0, 0.0, 1.0);
}`;

/**
 * Draws the ink with whatever is printed on its inside. A widening circle swaps one print for the other.
 * The line beside the jobs is too thin for the liquid, so it is drawn here, under the ink.
 */
export const composeFragment = head + /* glsl */ `
uniform sampler2D uInk, uPlain, uTurned;
uniform vec4 uPart[${MAX_PARTS}]; // where a moving part was painted: left, top, right, bottom, y pointing down
uniform vec2 uMove[${MAX_PARTS}]; // and how far it has moved since
uniform vec2 uRoof;        // the first part fades out above this: height, softness
uniform vec4 uUncover;     // 1 for downwards, first pixel that shows, softness, strength
uniform vec2 uInkSize;
uniform vec3 uTurn;        // x, y, radius
uniform vec3 uThread;      // x, upper end, half width (0: none)
uniform vec4 uPluck;       // upper hold, lower hold, height of the pull, distance
uniform vec2 uBeads[${MAX_BEADS}]; // height, radius (0: none)
float bend(float y) {
  float t = y > uPluck.z ? (uPluck.x - y) / (uPluck.x - uPluck.z) : (y - uPluck.y) / (uPluck.z - uPluck.y);
  return uPluck.w * sin(1.5708 * clamp(t, 0.0, 1.0));
}
/** Joins two shapes the way drops do. */
float join(float a, float b) {
  float h = max(12.0 - abs(a - b), 0.0) / 12.0;
  return min(a, b) - h * h * 3.0;
}
float threadDistance(vec2 p) {
  float sway = bend(p.y);
  float steep = bend(p.y + 1.0) - sway;
  float d = length(vec2((p.x - uThread.x - sway) / sqrt(1.0 + steep * steep), max(p.y - uThread.y, 0.0))) - uThread.z;
  for (int i = 0; i < ${MAX_BEADS}; i++) {
    if (uBeads[i].y > 0.0) d = join(d, length(p - vec2(uThread.x + bend(uBeads[i].x), uBeads[i].x)) - uBeads[i].y);
  }
  return d;
}
/** The print holds a layer in each colour, so parts can move on their own. */
float light(sampler2D print, vec2 p, int layer) {
  return textureLod(print, vec2(p.x, uRes.y - p.y) / uRes, 0.0)[layer];
}
float words(sampler2D print, vec2 p) {
  float v = light(print, p, 0);
  for (int i = 0; i < ${MAX_PARTS}; i++) {
    vec2 q = p - uMove[i];
    if (q.x > uPart[i].x && q.y > uPart[i].y && q.x < uPart[i].z && q.y < uPart[i].w) {
      v = max(v, light(print, q, 1) * (i == 0 ? clamp((p.y - uRoof.x) / uRoof.y, 0.0, 1.0) : 1.0));
    }
  }
  float shown = uUncover.w * clamp((mix(p.x, p.y, uUncover.x) - uUncover.y) / uUncover.z, 0.0, 1.0);
  return max(v, light(print, p, 2) * shown);
}
float smoothInk(vec2 uv) {
  vec2 st = uv * uInkSize - 0.5;
  vec2 i = floor(st), f = st - i;
  vec2 w0 = f * (f * (-f + 3.0) - 3.0) + 1.0;
  vec2 w1 = f * f * (3.0 * f - 6.0) + 4.0;
  vec2 w2 = f * (f * (-3.0 * f + 3.0) + 3.0) + 1.0;
  vec2 w3 = f * f * f;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 h0 = (i - 0.5 + w1 / g0) / uInkSize, h1 = (i + 1.5 + w3 / g1) / uInkSize;
  return (g0.y * (g0.x * texture(uInk, h0).x + g1.x * texture(uInk, vec2(h1.x, h0.y)).x)
        + g1.y * (g0.x * texture(uInk, vec2(h0.x, h1.y)).x + g1.x * texture(uInk, h1).x)) / 36.0;
}
void main() {
  float ink = smoothInk(vUv);
  vec2 slope = vec2(dFdx(ink), dFdy(ink));
  float a = clamp(0.5 + (ink - 0.5) / max(length(slope), 1e-4), 0.0, 1.0);
  float turned = smoothstep(1.0, -1.0, length(vUv * uRes - uTurn.xy) - uTurn.z);
  float line = 0.0;
  if (uThread.z > 0.0) line = clamp(0.5 - threadDistance(vUv * uRes) / (dFdx(vUv.x) * uRes.x), 0.0, 1.0) * (1.0 - a);
  vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uRes;
  float v = 0.0;
  if (a > 0.0) {
    if (turned < 1.0) v = words(uPlain, p) * (1.0 - turned);
    if (turned > 0.0) v += words(uTurned, p) * turned;
  }
  vec3 black = vec3(0.0235, 0.0196, 0.0235);
  outColor = vec4(mix(black, vec3(0.9451, 0.9373, 0.9294), v) * a + black * line, a + line);
}`;
