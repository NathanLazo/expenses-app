/**
 * Pila de piedras sobre arena rastrillada.
 *
 * Cada piedra es un elipsoide resuelto por fórmula (intersección, sombra suave
 * y oclusión), no por raymarching: el costo por píxel es fijo y muy bajo, y el
 * contorno sale exacto.
 */
export const STONE_COUNT = 5;

export const VERTEX_SHADER = /* glsl */ `#version 300 es
void main() {
  // Un solo triángulo que cubre la pantalla.
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAGMENT_SHADER = /* glsl */ `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform vec2 uTilt;
/** 0 = fuera de cuadro, 1 = en su sitio. */
uniform float uDrop[${STONE_COUNT}];
/** Radio y fuerza de la onda que deja una piedra al asentarse. */
uniform vec2 uWave;
uniform vec3 uBackground;
uniform vec3 uSand;
uniform vec3 uStoneA;
uniform vec3 uStoneB;
uniform float uDark;

out vec4 fragColor;

const int COUNT = ${STONE_COUNT};
const vec3 CENTER[COUNT] = vec3[COUNT](
  vec3(0.00, 0.38, 0.00),
  vec3(0.11, 1.17, 0.02),
  vec3(-0.07, 1.81, -0.02),
  vec3(0.06, 2.33, 0.03),
  vec3(0.00, 2.75, 0.00)
);
const vec3 RADIUS[COUNT] = vec3[COUNT](
  vec3(1.30, 0.46, 1.06),
  vec3(0.98, 0.36, 0.86),
  vec3(0.74, 0.31, 0.68),
  vec3(0.50, 0.24, 0.46),
  vec3(0.29, 0.20, 0.27)
);
const float TURN[COUNT] = float[COUNT](0.02, -0.055, 0.07, -0.08, 0.12);
const float TONE[COUNT] = float[COUNT](0.12, 0.72, 0.30, 0.95, 0.48);

const vec3 LIGHT = normalize(vec3(-0.62, 0.86, 0.46));
const float FALL = 4.6;
const float DISTANCE = 9.0;
const float RAKE = 24.0;

vec3 turn(vec3 v, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return vec3(c * v.x + s * v.y, c * v.y - s * v.x, v.z);
}

vec3 centerOf(int i) {
  return CENTER[i] + vec3(0.0, (1.0 - uDrop[i]) * FALL, 0.0);
}

float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

float grain(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x),
        mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
        mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

float hitStone(int i, vec3 origin, vec3 dir) {
  vec3 o = turn(origin - centerOf(i), TURN[i]) / RADIUS[i];
  vec3 d = turn(dir, TURN[i]) / RADIUS[i];
  float a = dot(d, d);
  float b = dot(o, d);
  float h = b * b - a * (dot(o, o) - 1.0);
  return h < 0.0 ? -1.0 : (-b - sqrt(h)) / a;
}

/** Luz directa y cielo visible desde un punto, contando las demás piedras. */
vec2 exposure(vec3 p, vec3 n, int self) {
  float direct = 1.0;
  float sky = 1.0;
  for (int i = 0; i < COUNT; i++) {
    if (i == self || uDrop[i] <= 0.0) continue;
    vec3 r = turn(p - centerOf(i), TURN[i]) / RADIUS[i];
    vec3 d = turn(LIGHT, TURN[i]) / RADIUS[i];

    float t = -dot(r, d) / dot(d, d);
    if (t > 0.0) {
      // La penumbra se abre con la distancia, como con una luz de área.
      float width = 0.05 + 0.13 * t;
      float gap = (length(r + d * t) - 1.0) * RADIUS[i].x;
      direct *= smoothstep(-width, width, gap);
    }

    float l = length(r);
    vec3 m = normalize(turn(n, TURN[i]) * RADIUS[i]);
    sky *= 1.0 - 0.9 * clamp(-dot(m, r) / (l * l * l), 0.0, 1.0);
  }
  return vec2(direct, sky);
}

float rake(vec2 q, float detail) {
  float r = length(q);
  float rings = cos(r * RAKE);
  float lines = cos(q.y * RAKE);
  float height = mix(rings, lines, smoothstep(2.62, 2.70, r)) * detail;
  float wave = (r - uWave.x) * 4.5;
  return height + uWave.y * 7.0 * exp(-wave * wave);
}

vec3 shadeSand(vec3 p, float footprint) {
  vec2 q = p.xz;
  float detail = 1.0 - smoothstep(0.35, 1.5, footprint * RAKE);
  vec2 e = vec2(0.006, 0.0);
  vec2 slope = vec2(
    rake(q + e.xy, detail) - rake(q - e.xy, detail),
    rake(q + e.yx, detail) - rake(q - e.yx, detail)
  ) * (0.0105 / (2.0 * e.x));
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));

  vec2 light = exposure(p, vec3(0, 1, 0), -1);
  // Arena plana y sin sombra vale exactamente uSand: así se funde con el fondo.
  float key = mix(0.42, 0.62, uDark);
  float direct = max(dot(n, LIGHT), 0.0) / LIGHT.y;
  vec3 lit = uSand * ((1.0 - key) * light.y + key * direct * light.x);
  return mix(lit, uBackground, smoothstep(3.1, 7.6, length(q)));
}

vec3 shadeStone(int i, vec3 p, vec3 dir) {
  vec3 local = turn(p - centerOf(i), TURN[i]);
  vec3 n = normalize(turn(local / (RADIUS[i] * RADIUS[i]), -TURN[i]));
  float speck = grain(local * 46.0 + float(i) * 17.0);
  float cloud = grain(local * 5.0 + float(i) * 9.0);

  vec3 base = mix(uStoneA, uStoneB, TONE[i]);
  base *= 0.9 + 0.13 * cloud + 0.1 * speck;

  vec2 light = exposure(p, n, i);
  float direct = max(dot(n, LIGHT), 0.0) * light.x;
  float up = 0.5 + 0.5 * n.y;
  float ground = clamp(p.y * 1.6, 0.25, 1.0);
  vec3 h = normalize(LIGHT - dir);
  float gloss = pow(max(dot(n, h), 0.0), 26.0) * light.x;
  float edge = pow(1.0 - max(dot(n, -dir), 0.0), 3.0);

  vec3 color = base * (mix(0.62, 0.30, uDark) * up * light.y * ground);
  color += base * mix(0.86, 1.05, uDark) * direct;
  color += base * uSand * (1.0 - up) * mix(0.34, 0.5, uDark) * light.y;
  color += mix(0.05, 0.10, uDark) * gloss;
  color += uBackground * edge * up * light.y * mix(0.10, 0.9, uDark);
  return color;
}

vec3 trace(vec2 uv, float pixel) {
  float turnX = 0.32 + uTilt.x * 0.26;
  float lift = 0.29 - uTilt.y * 0.10;
  vec3 target = vec3(0.0, 1.22, 0.0);
  vec3 origin = target + DISTANCE * vec3(
    sin(turnX) * cos(lift), sin(lift), cos(turnX) * cos(lift));
  vec3 forward = normalize(target - origin);
  vec3 right = normalize(cross(forward, vec3(0, 1, 0)));
  vec3 up = cross(right, forward);
  vec3 dir = normalize(forward * 1.86 + right * uv.x + up * uv.y);

  float nearest = 1e4;
  int stone = -1;
  for (int i = 0; i < COUNT; i++) {
    if (uDrop[i] <= 0.0) continue;
    float t = hitStone(i, origin, dir);
    if (t > 0.0 && t < nearest) {
      nearest = t;
      stone = i;
    }
  }

  float floorAt = -origin.y / dir.y;
  if (floorAt > 0.0 && floorAt < nearest) {
    float footprint = floorAt * pixel / max(-dir.y, 0.04);
    return shadeSand(origin + dir * floorAt, footprint);
  }
  if (stone < 0) return uBackground;
  return shadeStone(stone, origin + dir * nearest, dir);
}

void main() {
  float scale = min(uResolution.y, uResolution.x * 1.12);
  vec3 sum = vec3(0.0);
  for (int y = 0; y < 2; y++) {
    for (int x = 0; x < 2; x++) {
      vec2 offset = vec2(float(x), float(y)) * 0.5 - 0.25;
      vec2 uv = (gl_FragCoord.xy + offset - 0.5 * uResolution) / scale;
      sum += trace(uv, 0.54 / scale);
    }
  }
  vec3 srgb = pow(clamp(sum * 0.25, 0.0, 1.0), vec3(1.0 / 2.2));
  // Medio nivel de ruido evita bandas en los degradados casi planos.
  srgb += (hash(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 255.0;
  fragColor = vec4(srgb, 1.0);
}`;
