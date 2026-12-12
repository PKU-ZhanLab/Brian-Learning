// Surface shader for the 3D brain.
//
// Layers are not baked into the mesh. Every surface vertex has one texel per
// layer slot holding the label found just under it. A fragment reads the texels
// of its triangle's three corners and takes the nearest corner's label, so
// region borders run along the mesh and can be anti-aliased. Restacking layers,
// changing opacity, hovering and selecting only touch small textures and uniforms.
import * as THREE from 'three';

export const SLOTS = 5;
export const MAP_SLOTS = 2;
export const LUT_WIDTH = 1024;
export const DATA_WIDTH = 1024;

const vertexShader = /* glsl */ `
attribute float aCurv;
attribute vec3 aCorners;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vCurv;
varying vec3 vBary;
flat varying vec3 vCorners;

void main() {
  int corner = gl_VertexID % 3;
  vBary = vec3(corner == 0 ? 1.0 : 0.0, corner == 1 ? 1.0 : 0.0, corner == 2 ? 1.0 : 0.0);
  vCorners = aCorners;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vCurv = aCurv;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const layerCalls = Array.from(
  {length: SLOTS},
  (_, n) => `  layer(${n}, t0, t1, t2, winner, vBary, dbx, dby, col, hoverLine);`,
).join('\n');

const fragmentShader = /* glsl */ `
precision highp float;
precision highp int;
precision highp usampler2D;
precision highp usampler2DArray;
precision highp sampler2DArray;

uniform highp usampler2DArray uLabels;
uniform highp usampler2D uFocus;
uniform highp sampler2DArray uMaps;
uniform sampler2D uLut;
uniform float uOpacity[${SLOTS}];
uniform int uMode[${SLOTS}];
uniform float uFocusOn;
uniform int uHoverSlot;
uniform int uHoverId;
uniform vec4 uMapA;
uniform float uBrush;
uniform vec4 uMapB;
uniform vec3 uBase;
uniform vec3 uSulcus;
uniform vec3 uRose;
uniform vec3 uHover;
uniform vec3 uLight;
uniform vec3 uShadow;
uniform vec3 uBounce;
uniform float uGlass;

varying vec3 vWorld;
varying vec3 vNormal;
varying float vCurv;
varying vec3 vBary;
flat varying vec3 vCorners;

ivec2 texelOf(float vertex) {
  int id = int(vertex + 0.5);
  return ivec2(id % ${DATA_WIDTH}, id / ${DATA_WIDTH});
}

// Screen distance, in pixels, to the nearest corner region with another label.
float seamDistance(ivec3 ids, int winner, vec3 bary, vec3 dbx, vec3 dby) {
  float best = 1000.0;
  for (int j = 0; j < 3; j++) {
    if (j == winner || ids[j] == ids[winner]) continue;
    float gap = bary[winner] - bary[j];
    float slope = length(vec2(dbx[winner] - dbx[j], dby[winner] - dby[j]));
    best = min(best, gap / max(slope, 0.000001));
  }
  return best;
}

vec3 lutColor(int id, int slot) {
  return texelFetch(uLut, ivec2(id, slot), 0).rgb;
}

// Value noise for the brushwork (after Inigo Quilez).
float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}

// The sun of Impression, soleil levant: rose madder, vermilion, cadmium, Naples yellow.
vec3 hot(float t) {
  vec3 a = vec3(0.620, 0.157, 0.361);
  vec3 b = vec3(0.878, 0.329, 0.220);
  vec3 c = vec3(0.961, 0.620, 0.220);
  vec3 d = vec3(1.000, 0.933, 0.659);
  if (t < 0.35) return mix(a, b, t / 0.35);
  if (t < 0.7) return mix(b, c, (t - 0.35) / 0.35);
  return mix(c, d, (t - 0.7) / 0.3);
}

void layer(int slot, ivec2 t0, ivec2 t1, ivec2 t2, int winner, vec3 bary, vec3 dbx, vec3 dby, inout vec3 col, inout float hoverLine) {
  int mode = uMode[slot];
  if (mode == 0) return;
  ivec3 ids = ivec3(
    int(texelFetch(uLabels, ivec3(t0, slot), 0).r),
    int(texelFetch(uLabels, ivec3(t1, slot), 0).r),
    int(texelFetch(uLabels, ivec3(t2, slot), 0).r));
  int id = ids[winner];
  float px = seamDistance(ids, winner, bary, dbx, dby);
  float opacity = uOpacity[slot];
  if (mode == 1) {
    if (id != 0) {
      vec3 c = lutColor(id, slot);
      float seam = 1.0 - smoothstep(0.3, 1.0, px);
      col = mix(col, mix(c, c * 0.5, seam * 0.75), opacity);
    }
  } else {
    float line = 1.0 - smoothstep(0.9, 1.8, px);
    if (line > 0.0) {
      int edge = id != 0 ? id : max(ids.x, max(ids.y, ids.z));
      col = mix(col, lutColor(edge, slot), opacity * line);
    }
  }
  if (uHoverSlot == slot && uHoverId != 0) {
    ivec3 hit = ivec3(ids.x == uHoverId ? 1 : 0, ids.y == uHoverId ? 1 : 0, ids.z == uHoverId ? 1 : 0);
    hoverLine = max(hoverLine, 1.0 - smoothstep(0.9, 1.9, seamDistance(hit, winner, bary, dbx, dby)));
  }
}

void statMap(int slot, vec4 params, ivec2 t0, ivec2 t1, ivec2 t2, vec3 bary, inout vec3 col) {
  if (params.w < 0.5) return;
  vec3 corners = vec3(
    texelFetch(uMaps, ivec3(t0, slot), 0).r,
    texelFetch(uMaps, ivec3(t1, slot), 0).r,
    texelFetch(uMaps, ivec3(t2, slot), 0).r);
  float value = dot(corners, bary);
  if (value == 0.0 || abs(value) < params.x) return;
  float t = clamp((abs(value) - params.x) / max(1e-20, params.y - params.x), 0.0, 1.0);
  vec3 shade = value < 0.0 ? mix(vec3(0.16,0.27,0.74), vec3(0.20,0.93,0.98), t) : hot(t);
  col = mix(col, shade, params.z * clamp(0.4 + t * 5.0, 0.0, 1.0));
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 view = normalize(cameraPosition - vWorld);
  vec3 dbx = dFdx(vBary);
  vec3 dby = dFdy(vBary);
  int winner = vBary.x >= vBary.y ? (vBary.x >= vBary.z ? 0 : 2) : (vBary.y >= vBary.z ? 1 : 2);
  ivec2 t0 = texelOf(vCorners.x);
  ivec2 t1 = texelOf(vCorners.y);
  ivec2 t2 = texelOf(vCorners.z);

  float gyrus = smoothstep(-0.5, 0.4, vCurv);
  vec3 col = mix(uSulcus, uBase, gyrus);
  float hoverLine = 0.0;
${layerCalls}

  statMap(0, uMapA, t0, t1, t2, vBary, col);
  statMap(1, uMapB, t0, t1, t2, vBary, col);

  if (uFocusOn > 0.5) {
    ivec3 inside = ivec3(int(texelFetch(uFocus, t0, 0).r), int(texelFetch(uFocus, t1, 0).r), int(texelFetch(uFocus, t2, 0).r));
    float px = seamDistance(inside, winner, vBary, dbx, dby);
    if (inside[winner] != 0) {
      col = mix(col, uRose, mix(0.66,0.14,uBrush));
    } else {
      // Everything that is not selected steps back into the haze: less colour, a little darker.
      float grey = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(grey) * vec3(0.96, 0.95, 1.04), 0.36) * 0.9;
      col = mix(col, vec3(0.16, 0.13, 0.32), (1.0 - smoothstep(1.8, 3.4, px)) * 0.6);
    }
    col = mix(col, uRose, 1.0 - smoothstep(1.2, 2.0, px));
  }
  col = mix(col, uHover, hoverLine * 0.9);

  // Broken colour: short horizontal dabs, each a touch lighter or darker and
  // warmer or cooler than its neighbours, as in the water-lily canvases.
  vec3 stroke = vWorld * vec3(0.24, 0.24, 0.62);
  float dab = noise3(stroke) - 0.5;
  float warmth = noise3(stroke * 0.55 + 31.7) - 0.5;
  col *= 1.0 + 0.11 * dab * uBrush;
  col += vec3(0.04, 0.005, -0.04) * warmth * uBrush;

  // A headlight a little above the eye. Monet had no black: light is warm,
  // shadow is violet, and the sky lifts what the light misses.
  float facing = max(dot(n, view), 0.0);
  float diffuse = 0.5 + 0.5 * dot(n, normalize(view + vec3(0.0, 0.0, 0.5)));
  float lit = pow(diffuse, 1.25) * mix(0.66, 1.0, gyrus);
  col = col * mix(uShadow, uLight, lit) + uBounce * (1.0 - lit) * 0.4;

  float alpha = 1.0;
  if (uGlass > 0.5) {
    float rim = pow(1.0 - facing, 2.0);
    alpha = 0.07 + 0.5 * rim;
  }
  gl_FragColor = vec4(col, alpha);
}
`;

function configure(texture, format, type, internalFormat) {
  texture.format = format;
  texture.type = type;
  texture.internalFormat = internalFormat;
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

/** Material plus the per-vertex data textures sized for `vertexCount` vertices. */
export function createBrainMaterial(vertexCount) {
  const height = Math.max(1, Math.ceil(vertexCount / DATA_WIDTH));
  const size = DATA_WIDTH * height;
  const labels = configure(
    new THREE.DataArrayTexture(new Uint16Array(size * SLOTS), DATA_WIDTH, height, SLOTS),
    THREE.RedIntegerFormat,
    THREE.UnsignedShortType,
    'R16UI',
  );
  const focus = configure(
    new THREE.DataTexture(new Uint8Array(size), DATA_WIDTH, height),
    THREE.RedIntegerFormat,
    THREE.UnsignedByteType,
    'R8UI',
  );
  const maps = configure(
    new THREE.DataArrayTexture(new Float32Array(size * MAP_SLOTS), DATA_WIDTH, height, MAP_SLOTS),
    THREE.RedFormat,
    THREE.FloatType,
    'R32F',
  );
  const lut = configure(
    new THREE.DataTexture(new Uint8Array(LUT_WIDTH * SLOTS * 4), LUT_WIDTH, SLOTS),
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
    'RGBA8',
  );

  const uniforms = {
    uLabels: {value: labels},
    uFocus: {value: focus},
    uMaps: {value: maps},
    uLut: {value: lut},
    uOpacity: {value: new Array(SLOTS).fill(0)},
    uMode: {value: new Array(SLOTS).fill(0)},
    uFocusOn: {value: 0},
    uHoverSlot: {value: -1},
    uHoverId: {value: 0},
    uBrush: {value: 0},
    uMapA: {value: new THREE.Vector4(0, 1, 0, 0)},
    uMapB: {value: new THREE.Vector4(0, 1, 0, 0)},
    uBase: {value: new THREE.Vector3(0.78, 0.8, 0.84)},
    uSulcus: {value: new THREE.Vector3(0.36, 0.39, 0.45)},
    uRose: {value: new THREE.Vector3(0.78, 0.26, 0.45)},
    uHover: {value: new THREE.Vector3(1, 1, 1)},
    uLight: {value: new THREE.Vector3(1.05, 1, 0.93)},
    uShadow: {value: new THREE.Vector3(0.5, 0.47, 0.7)},
    uBounce: {value: new THREE.Vector3(0.2, 0.19, 0.42)},
    uGlass: {value: 0},
  };
  // three upgrades this source to GLSL ES 3.00 itself and supplies gl_FragColor.
  const material = new THREE.ShaderMaterial({vertexShader, fragmentShader, uniforms});
  material.userData = {labels, focus, maps, lut, size};
  return material;
}
