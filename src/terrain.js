// ============================================================
//  terrain.js — terrain chunks, materials, roads, water, map
// ============================================================
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import * as WG from './worldgen.js';
import { WORLD, HALF, WATER_LEVEL } from './config.js';
import { ROADS } from './worldgen.js';
import { clamp, lerp, smoothstep, makeCanvas, canvasTexture } from './utils.js';

const { N, CELL, heights, masksGrid, masksAt, heightAt, normalAt, fbm, noise2, PALETTE } = WG;

function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// Compute vertex colour (linear-ish values, material treats them as linear)
export function terrainColor(x, z, h, m, snow, out) {
  const n1 = clamp(fbm(x * 0.011 + 1.1, z * 0.011 - 2.3, 3) * 2.4, -1, 1);
  const n2 = clamp(noise2(x * 0.07 + 5.2, z * 0.07 + 1.7) * 1.9, -1, 1);
  const n3 = clamp(noise2(x * 0.29 - 2.0, z * 0.29 + 4.1) * 1.9, -1, 1);
  const f1 = 0.5 + 0.5 * n1, f2 = 0.5 + 0.5 * n2, f3 = 0.5 + 0.5 * n3;

  // --- arid base rock ---
  let c = mix3(PALETTE.rock, PALETTE.rockDark, clamp(0.35 + n1 * 0.8, 0, 1));
  c = mix3(c, [0.47, 0.40, 0.29], clamp(m.gm * 0.8, 0, 1)); // dry scrub transition

  // --- gobi desert ---
  const wGobi = clamp(m.gb * 0.98, 0, 1);
  if (wGobi > 0.002) {
    let g = mix3(PALETTE.gobiSand, PALETTE.gobiGravel, clamp(0.35 + n1 * 1.1 + n2 * 0.35, 0, 1));
    const dark = smoothstep(0.18, 0.55, n3 * 0.6 + n2 * 0.5 + m.gb * 0.25 - 0.18);
    g = mix3(g, PALETTE.gobiDark, dark * 0.7);
    g = mul3(g, 0.93 + 0.14 * f3);
    c = mix3(c, g, wGobi);
  }

  // --- canyon red strata ---
  const wCanyon = clamp(m.canyonM * 1.35, 0, 1);
  if (wCanyon > 0.002) {
    const band = 0.5 + 0.5 * Math.sin(h * 0.78 + n1 * 5.5 + x * 0.03 + z * 0.02);
    let r = mix3(PALETTE.canyonDark, PALETTE.canyonRed, smoothstep(0.05, 0.45, band));
    r = mix3(r, PALETTE.canyonOrange, smoothstep(0.5, 0.95, band) * 0.85);
    const depth = smoothstep(1.0, 9.0, h);
    r = mul3(r, 0.72 + 0.34 * depth);
    r = mul3(r, 0.92 + 0.15 * f3);
    c = mix3(c, r, wCanyon);
  }

  // --- steppe grass ---
  const wSteppe = clamp(m.gm * 0.98, 0, 1) * (1 - wCanyon * 0.85) * (1 - wGobi * 0.75);
  if (wSteppe > 0.002) {
    const dry = clamp(0.32 + n1 * 1.35 + n2 * 0.45 + m.gb * 0.8, 0, 1);
    let s = mix3(PALETTE.steppeLush, PALETTE.steppe, clamp(0.25 + n2 * 0.9, 0, 1));
    s = mix3(s, PALETTE.steppeDry, dry * 0.82);
    s = mul3(s, 0.92 + 0.16 * f3);
    c = mix3(c, s, wSteppe);
  }

  // --- salt lake basin ---
  const wLake = 1 - smoothstep(0.845, 1.12, m.lakeE);
  if (wLake > 0.002) {
    let l;
    if (h < WATER_LEVEL + 0.35) {
      l = mix3(PALETTE.lakebed, [0.42, 0.45, 0.40], smoothstep(1.4, 2.5, h) * 0.6);
    } else {
      l = mix3(PALETTE.salt, PALETTE.saltWarm, clamp(0.3 + n1 * 1.3 + n2 * 0.3, 0, 1));
      l = mul3(l, 0.9 + 0.14 * f3);
    }
    c = mix3(c, l, wLake);
  }

  // --- station apron ---
  const wStation = m.stationCore;
  if (wStation > 0.002) {
    let st = mix3(PALETTE.station, PALETTE.stationLight, clamp(0.35 + n1 * 0.8 + n2 * 0.4, 0, 1));
    st = mul3(st, 0.9 + 0.12 * f3);
    c = mix3(c, st, wStation);
  }

  // --- snow cap ---
  if (snow > 0.003) {
    const sc = mix3(PALETTE.snow, PALETTE.snowShade, clamp(0.25 + n1 * 0.9 + n2 * 0.35, 0, 1) * 0.75);
    c = mix3(c, sc, snow);
  }

  out[0] = c[0]; out[1] = c[1]; out[2] = c[2];
  return out;
}

// ------------------------------------------------------------
//  Terrain material with world-space procedural detail
// ------------------------------------------------------------
export function createTerrainMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.0 });
  const uniforms = { uTime: { value: 0 }, uWetness: { value: 0 } };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWetness = uniforms.uWetness;
    shader.vertexShader = 'varying vec3 vWPos;\nvarying vec3 vWNormal;\n' + shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
       vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
       vWNormal = normalize(mat3(modelMatrix) * objectNormal);`
    );
    shader.fragmentShader = `
      uniform float uTime; uniform float uWetness;
      varying vec3 vWPos; varying vec3 vWNormal;
      float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vnoise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm3(vec2 p){ float a = 0.5, s = 0.0; for(int i = 0; i < 4; i++){ s += a * vnoise(p); p = p * 2.07 + 13.1; a *= 0.5; } return s; }
    ` + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       {
         vec2 wp = vWPos.xz;
         float slope = 1.0 - clamp(vWNormal.y, 0.0, 1.0);
         float n1 = fbm3(wp * 0.085);
         float n2 = fbm3(wp * 0.37 + 17.0);
         float grain = hash21(floor(wp * 4.5) + floor(vWPos.y * 4.5));
         float dist = length(cameraPosition - vWPos);
         float fine = 1.0 - smoothstep(60.0, 260.0, dist);
         vec3 col = diffuseColor.rgb;
         // rocky strata on steeper ground
         float strata = sin(vWPos.y * 1.05 + n1 * 5.0 + wp.x * 0.05);
         float rockMix = smoothstep(0.18, 0.5, slope);
         col = mix(col, col * (0.74 + 0.16 * strata) + vec3(0.035, 0.028, 0.02), rockMix * 0.42);
         // multi-scale breakup
         col *= 0.84 + 0.30 * n1 + 0.12 * n2;
         col *= 0.94 + 0.12 * (grain - 0.5) * fine;
         // erosion streaks near-vertical for rock walls
         float streaks = vnoise(vec2(wp.x * 0.9 + wp.y * 0.3, vWPos.y * 0.12));
         col *= 1.0 - 0.18 * rockMix * smoothstep(0.55, 0.85, streaks);
         // wetness darkens and adds gloss
         col *= 1.0 - uWetness * (0.16 + 0.26 * rockMix);
         diffuseColor.rgb = col;
       }`
    ).replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
       roughnessFactor = clamp(roughnessFactor - uWetness * 0.28, 0.08, 1.0);`
    );
  };
  mat.customProgramCacheKey = () => 'nml-terrain-v1';
  return mat;
}

// ------------------------------------------------------------
//  Distant backdrop range
// ------------------------------------------------------------
function buildBackdrop() {
  const segs = 240, rings = [1060, 1240, 1480, 1760, 2100, 2500, 3000, 3600];
  const pos = [], col = [], idx = [];
  const ridge = (a, layer) => {
    let v = 0;
    for (let k = 0; k < 5; k++) {
      const f = 2.6 + k * 4.3 + layer * 0.6;
      const s = Math.sin(a * f + k * 2.37 + layer * 1.31) * 0.5 + 0.5;
      v += Math.pow(s, 1.25) / Math.pow(1.9, k);
    }
    return v / 1.86;
  };
  for (let j = 0; j < rings.length; j++) {
    const r = rings[j];
    const prof = [0, 0.58, 0.92, 1.0, 0.82, 0.55, 0.3, 0.08][j];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const h = (ridge(a, 0) * 300 + ridge(a * 1.9 + 1.7, 2.0) * 150 + ridge(a * 4.3, 4.0) * 46) * prof;
      pos.push(Math.cos(a) * r, -46 + h, Math.sin(a) * r);
      const t = clamp((h - 95) / 260, 0, 1);
      // linear-space vertex colours: deep slate at the base, dusty blue-grey on the crests
      const c0 = [0.032, 0.048, 0.080], c1 = [0.175, 0.215, 0.292];
      const c = mix3(c0, c1, Math.pow(t, 1.15));
      col.push(c[0], c[1], c[2]);
    }
  }
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * (segs + 1) + i, b = a + segs + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide, depthWrite: true });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -5;
  return mesh;
}

// ------------------------------------------------------------
//  Terrain chunks
// ------------------------------------------------------------
const CHUNK_CELLS = 24;
const CHUNK_SIZE = CHUNK_CELLS * CELL;
const CHUNKS = (N - 1) / CHUNK_CELLS;

export async function buildTerrain(scene, onProgress) {
  const material = createTerrainMaterial();
  const group = new THREE.Group();
  group.name = 'terrain';
  scene.add(group);

  const tmpC = [0, 0, 0];
  const chunks = [];
  let built = 0;

  for (let cj = 0; cj < CHUNKS; cj++) {
    for (let ci = 0; ci < CHUNKS; ci++) {
      const ix0 = ci * CHUNK_CELLS, iz0 = cj * CHUNK_CELLS;
      const ox = -HALF + ix0 * CELL, oz = -HALF + iz0 * CELL;
      const W = CHUNK_CELLS + 1;
      const pos = new Float32Array(W * W * 3);
      const nor = new Float32Array(W * W * 3);
      const col = new Float32Array(W * W * 3);
      const idx = new Uint32Array(CHUNK_CELLS * CHUNK_CELLS * 6);
      let minY = 1e9, maxY = -1e9;
      for (let j = 0; j < W; j++) {
        for (let i = 0; i < W; i++) {
          const gi = ix0 + i, gj = iz0 + j;
          const x = -HALF + gi * CELL, z = -HALF + gj * CELL;
          const h = heights[gj * N + gi];
          const k = (j * W + i) * 3;
          pos[k] = i * CELL; pos[k + 1] = h; pos[k + 2] = j * CELL;
          const n = normalAt(x, z);
          nor[k] = n.x; nor[k + 1] = n.y; nor[k + 2] = n.z;
          const m = masksAt(x, z);
          terrainColor(x, z, h, m, masksGrid.snow[gj * N + gi], tmpC);
          col[k] = tmpC[0]; col[k + 1] = tmpC[1]; col[k + 2] = tmpC[2];
          if (h < minY) minY = h; if (h > maxY) maxY = h;
        }
      }
      let t = 0;
      for (let j = 0; j < CHUNK_CELLS; j++) {
        for (let i = 0; i < CHUNK_CELLS; i++) {
          const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
          idx[t++] = a; idx[t++] = c; idx[t++] = b;
          idx[t++] = b; idx[t++] = c; idx[t++] = d;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(CHUNK_SIZE * 0.5, (minY + maxY) * 0.5, CHUNK_SIZE * 0.5),
        Math.hypot(CHUNK_SIZE * 0.72, (maxY - minY) * 0.55 + 12)
      );
      const mesh = new THREE.Mesh(g, material);
      mesh.position.set(ox, 0, oz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.userData.cx = ox + CHUNK_SIZE * 0.5;
      mesh.userData.cz = oz + CHUNK_SIZE * 0.5;
      mesh.userData.half = CHUNK_SIZE * 0.5;
      group.add(mesh);
      chunks.push(mesh);
      built++;
    }
    if (onProgress) onProgress(built / (CHUNKS * CHUNKS));
    if (cj % 2 === 1) await new Promise((r) => requestAnimationFrame(r));
  }

  const backdrop = buildBackdrop();
  scene.add(backdrop);

  function updateVisibility(camX, camZ, viewDist) {
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      const dx = Math.max(Math.abs(camX - c.userData.cx) - c.userData.half, 0);
      const dz = Math.max(Math.abs(camZ - c.userData.cz) - c.userData.half, 0);
      c.visible = dx * dx + dz * dz < viewDist * viewDist;
    }
  }

  return { group, chunks, material, backdrop, updateVisibility };
}

// ------------------------------------------------------------
//  Dirt tracks
// ------------------------------------------------------------
function makeRoadTexture() {
  const W = 128, H = 256;
  const c = makeCanvas(W, H), ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / (W - 1);
      const edge = smoothstep(0.0, 0.16, u) * (1 - smoothstep(0.84, 1.0, u));
      // wheel ruts around u=0.32 and 0.68
      const rut = Math.exp(-Math.pow((u - 0.31) / 0.075, 2)) + Math.exp(-Math.pow((u - 0.69) / 0.075, 2));
      const center = Math.exp(-Math.pow((u - 0.5) / 0.08, 2));
      const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const rnd = n - Math.floor(n);
      const n2 = Math.sin(x * 3.7 + y * 91.17) * 12345.678;
      const rnd2 = n2 - Math.floor(n2);
      let base = 0.42 + 0.12 * rnd + 0.05 * rnd2;
      base += rut * 0.10 - center * 0.08;
      let alpha = edge * (0.58 + 0.22 * rut + 0.1 * rnd2 + 0.06 * center);
      alpha *= 0.55 + 0.45 * smoothstep(0.0, 0.2, Math.min(u, 1 - u) * 2);
      const k = (y * W + x) * 4;
      img.data[k] = Math.floor(clamp(base * 1.04, 0, 1) * 255);
      img.data[k + 1] = Math.floor(clamp(base * 0.94, 0, 1) * 255);
      img.data[k + 2] = Math.floor(clamp(base * 0.80, 0, 1) * 255);
      img.data[k + 3] = Math.floor(clamp(alpha, 0, 1) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  // scattered pebbles
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * W, y = Math.random() * H, r = 0.6 + Math.random() * 1.6;
    ctx.fillStyle = `rgba(${180 + Math.random() * 50 | 0},${160 + Math.random() * 40 | 0},${130 + Math.random() * 30 | 0},${0.25 + Math.random() * 0.35})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = canvasTexture(c, { repeat: [1, 1], aniso: 8 });
  tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// build one ribbon geometry for given centre samples (array of {x,z})
function ribbonGeometry(samples, width, uvScale = 9) {
  const pos = [], uv = [], nor = [], idx = [];
  let dist = 0;
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const prev = samples[Math.max(0, i - 1)], next = samples[Math.min(samples.length - 1, i + 1)];
    let tx = next.x - prev.x, tz = next.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const nx = -tz, nz = tx;
    if (i > 0) dist += Math.hypot(p.x - samples[i - 1].x, p.z - samples[i - 1].z);
    const halfW = width * 0.5 * p.w;
    for (let s = -1; s <= 1; s += 2) {
      const x = p.x + nx * halfW * s, z = p.z + nz * halfW * s;
      pos.push(x, p.y, z);
      uv.push(s < 0 ? 0 : 1, dist / uvScale);
      const n = normalAt(x, z);
      nor.push(n.x, n.y, n.z);
    }
    if (i < samples.length - 1) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

export function buildRoads(scene) {
  const tex = makeRoadTexture();
  const mat = new THREE.MeshStandardMaterial({
    map: tex, transparent: true, depthWrite: false, roughness: 1, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, color: 0xbfb4a2,
  });
  const group = new THREE.Group();
  group.name = 'roads';
  for (const road of ROADS) {
    const curve = new THREE.CatmullRomCurve3(road.pts.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal');
    const len = curve.getLength();
    const count = Math.max(30, Math.floor(len / 4));
    const pts = curve.getSpacedPoints(count);
    const samples = pts.map((p, i) => {
      // avoid dips under water
      const h = Math.max(heightAt(p.x, p.z), WATER_LEVEL + 0.35) + 0.22;
      return { x: p.x, y: h, z: p.z, w: 1 + 0.12 * Math.sin(i * 0.7) + 0.06 * Math.sin(i * 1.9) };
    });
    const mesh = new THREE.Mesh(ribbonGeometry(samples, road.width), mat);
    mesh.receiveShadow = true;
    mesh.renderOrder = 2;
    group.add(mesh);
  }
  scene.add(group);
  return group;
}

// ------------------------------------------------------------
//  Water — planar reflection with ripples
// ------------------------------------------------------------
const WaterShader = {
  name: 'NoMansWater',
  uniforms: {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
    uTime: { value: 0 }, uWind: { value: 0.4 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color(1, 1, 1) }, uDeepColor: { value: new THREE.Color(0x0d2b33) },
    uSkyTint: { value: new THREE.Color(0x8fb7cf) },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWPos = wp.xyz;
      vUv = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uWind;
    uniform vec3 uSunDir;
    uniform vec3 uSunColor;
    uniform vec3 uDeepColor;
    uniform vec3 uSkyTint;
    varying vec4 vUv;
    varying vec3 vWPos;
    float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vnoise(vec2 p){
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      vec2 p = vWPos.xz;
      float t = uTime;
      vec2 rip = vec2(0.0);
      rip += vec2(cos(p.x * 0.31 + t * 1.25 + p.y * 0.19), cos(p.y * 0.37 - t * 1.05 + p.x * 0.23));
      rip += 0.55 * vec2(cos(p.x * 0.93 + p.y * 0.61 - t * 1.9), cos(p.y * 1.07 - p.x * 0.53 + t * 1.6));
      rip += 0.3 * vec2(vnoise(p * 0.9 + vec2(t * 0.35, 0.0)) - 0.5, vnoise(p * 0.9 + vec2(7.0, -t * 0.3)) - 0.5);
      float windK = 0.35 + uWind * 0.9;
      vec4 uvp = vUv;
      uvp.xy += rip * 0.0075 * windK * vUv.w;
      vec3 refl = texture2DProj(tDiffuse, uvp).rgb;
      vec3 viewVec = cameraPosition - vWPos;
      vec3 viewDir = normalize(viewVec);
      float fres = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 3.2);
      vec3 base = mix(uDeepColor, uDeepColor * 1.8 + vec3(0.02, 0.05, 0.06), 0.5);
      vec3 col = mix(base, refl * color, mix(0.55, 0.97, fres));
      // faint sky tint haze near horizon
      col = mix(col, uSkyTint, 0.06 + 0.12 * fres);
      // sun glints
      vec3 h = normalize(viewDir + normalize(uSunDir));
      float spec = pow(max(h.y, 0.0), 260.0) * 3.0 + pow(max(h.y, 0.0), 28.0) * 0.18;
      col += uSunColor * spec * (0.55 + 0.45 * vnoise(p * 1.7 + t * 0.7));
      float alpha = mix(0.62, 0.965, fres) + 0.03;
      gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.985));
    }`,
};

export function createWater(scene) {
  const geo = new THREE.PlaneGeometry(WORLD + 8, WORLD + 8, 1, 1);
  const water = new Reflector(geo, {
    clipBias: 0.004,
    textureWidth: 1024,
    textureHeight: 1024,
    color: 0xdfe8ee,
    shader: WaterShader,
    multisample: 0,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WATER_LEVEL, 0);
  water.name = 'water';
  water.frustumCulled = false;
  scene.add(water);
  return water;
}

// ------------------------------------------------------------
//  Topographic map (used by UI mini-map + full map)
// ------------------------------------------------------------
export function createMapCanvas(size = 512) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const tmp = [0, 0, 0];
  const cell = size / 8;
  // coarse sample then upsample? sample per pixel at 4m world spacing -> 512 samples along axis - fine
  for (let py = 0; py < size; py++) {
    const z = -HALF + (py + 0.5) * (WORLD / size);
    for (let px = 0; px < size; px++) {
      const x = -HALF + (px + 0.5) * (WORLD / size);
      const h = heightAt(x, z);
      const m = masksAt(x, z);
      let snow = clamp((h - 80) / 26, 0, 1) * (1 - m.stationM) * (1 - m.canyonM) * (1 - m.lakeM);
      snow *= clamp(0.25 + smoothstep(-80, -240, z) + m.mm * 0.9, 0, 1);
      terrainColor(x, z, h, m, snow, tmp);
      const n = normalAt(x, z);
      // hillshade from NW
      const shade = clamp(0.55 + (n.x * 0.55 - n.z * 0.45 + n.y * 0.55) * 0.85, 0.35, 1.35);
      let r = Math.pow(clamp(tmp[0], 0, 1), 0.62) * shade;
      let g = Math.pow(clamp(tmp[1], 0, 1), 0.62) * shade;
      let b = Math.pow(clamp(tmp[2], 0, 1), 0.62) * shade;
      // water overlay
      if (h < WATER_LEVEL) {
        const depth = clamp((WATER_LEVEL - h) / 1.6, 0, 1);
        const wc = [0.16 + 0.2 * (1 - depth), 0.44 + 0.16 * (1 - depth), 0.62];
        const k = 0.86;
        r = r * (1 - k) + wc[0] * k; g = g * (1 - k) + wc[1] * k; b = b * (1 - k) + wc[2] * k;
      }
      const k = (py * size + px) * 4;
      img.data[k] = Math.floor(clamp(r, 0, 1) * 255);
      img.data[k + 1] = Math.floor(clamp(g, 0, 1) * 255);
      img.data[k + 2] = Math.floor(clamp(b, 0, 1) * 255);
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // subtle contour lines
  ctx.globalAlpha = 0.10; ctx.strokeStyle = '#fff7e6'; ctx.lineWidth = 1;
  const step = 16;
  for (let py = 0; py < size; py += 2) {
    for (let px = 0; px < size; px += 2) {
      const x = -HALF + px * (WORLD / size), z = -HALF + py * (WORLD / size);
      const h0 = heightAt(x, z), h1 = heightAt(x + 2 * (WORLD / size), z), h2 = heightAt(x, z + 2 * (WORLD / size));
      const a = Math.floor(h0 / step), b = Math.floor(h1 / step), c2 = Math.floor(h2 / step);
      if (a !== b || a !== c2) { ctx.fillRect(px, py, 1.5, 1.5); }
    }
  }
  ctx.globalAlpha = 1;
  // roads
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const road of ROADS) {
    const curve = new THREE.CatmullRomCurve3(road.pts.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal');
    const pts = curve.getSpacedPoints(Math.floor(curve.getLength() / 18));
    ctx.strokeStyle = 'rgba(40, 30, 20, 0.45)'; ctx.lineWidth = size / 150;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const px = (pts[i].x + HALF) / WORLD * size, py = (pts[i].z + HALF) / WORLD * size;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(244, 222, 184, 0.78)'; ctx.lineWidth = size / 340;
    ctx.stroke();
  }
  return c;
}

// road sample helper for world scatter avoidance
export const ROAD_SAMPLES = (() => {
  const all = [];
  for (const road of ROADS) {
    const curve = new THREE.CatmullRomCurve3(road.pts.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal');
    const pts = curve.getSpacedPoints(Math.floor(curve.getLength() / 10));
    for (const p of pts) all.push([p.x, p.z, road.width * 0.5 + 2]);
  }
  return all;
})();

export function distToRoad(x, z) {
  let best = 1e9;
  for (let i = 0; i < ROAD_SAMPLES.length; i += 1) {
    const s = ROAD_SAMPLES[i];
    const dx = x - s[0], dz = z - s[1];
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
