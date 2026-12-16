// ============================================================
//  worldgen.js — deterministic procedural geography (pure JS)
//  Everything about the shape of the world lives here.
// ============================================================
import { WORLD, HALF, WATER_LEVEL, STATION } from './config.js';

export const N = 769;                 // heightfield resolution
export const CELL = WORLD / (N - 1);  // 2.6667 m
export const INV_CELL = (N - 1) / WORLD;

// ---------------- seeded Perlin noise ----------------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(19870607);
const PERM = new Uint8Array(512);
const GX = new Float32Array(256);
const GY = new Float32Array(256);
{
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = (rnd() * (i + 1)) | 0;
    const t = p[i]; p[i] = p[j]; p[j] = t;
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  for (let i = 0; i < 256; i++) {
    const a = rnd() * Math.PI * 2;
    GX[i] = Math.cos(a); GY[i] = Math.sin(a);
  }
}
function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const X = xi & 255, Y = yi & 255;
  const u = fade(xf), v = fade(yf);
  const aa = PERM[PERM[X] + Y], ab = PERM[PERM[X] + Y + 1];
  const ba = PERM[PERM[X + 1] + Y], bb = PERM[PERM[X + 1] + Y + 1];
  const n00 = GX[aa] * xf + GY[aa] * yf;
  const n10 = GX[ba] * (xf - 1) + GY[ba] * yf;
  const n01 = GX[ab] * xf + GY[ab] * (yf - 1);
  const n11 = GX[bb] * (xf - 1) + GY[bb] * (yf - 1);
  const a = n00 + u * (n10 - n00);
  const b = n01 + u * (n11 - n01);
  return a + v * (b - a); // roughly -0.7..0.7
}
export function fbm(x, y, oct = 4, lac = 2.03, gain = 0.5) {
  let amp = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise2(x, y);
    norm += amp;
    x = x * lac + 13.7; y = y * lac - 7.3; amp *= gain;
  }
  return sum / norm;
}
export function ridged(x, y, oct = 4) {
  let amp = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    const n = 1 - Math.abs(noise2(x, y) * 1.45);
    const c = Math.max(0, Math.min(1, n));
    sum += amp * c * c;
    norm += amp;
    x = x * 2.07 + 7.1; y = y * 2.07 + 3.9; amp *= 0.5;
  }
  return sum / norm;
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// ---------------- canyon centreline ----------------
export function canyonCenter(z) {
  const t = z - 40;
  return -540 + Math.sin(t * 0.0062) * 52 + Math.sin(t * 0.0153 + 0.8) * 20;
}

// ---------------- mountain pass polyline ----------------
const PASS_PTS = [
  [-360, -262], [-452, -344], [-530, -420], [-582, -476], [-668, -556],
];
function distToPass(x, z) {
  let best = 1e9, prog = 0;
  let acc = 0;
  const total = 4; // segments
  for (let i = 0; i < PASS_PTS.length - 1; i++) {
    const ax = PASS_PTS[i][0], az = PASS_PTS[i][1];
    const bx = PASS_PTS[i + 1][0], bz = PASS_PTS[i + 1][1];
    const dx = bx - ax, dz = bz - az;
    const l2 = dx * dx + dz * dz;
    let t = ((x - ax) * dx + (z - az) * dz) / l2;
    t = clamp(t, 0, 1);
    const px = ax + dx * t, pz = az + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; prog = (i + t) / total; }
    acc += Math.sqrt(l2);
  }
  return { d: best, t: clamp(prog, 0, 1) };
}

export function passPoint(t) {
  // approximate point along pass for prop placement
  const seg = clamp(t, 0, 0.9999) * (PASS_PTS.length - 1);
  const i = Math.floor(seg), f = seg - i;
  return [
    lerp(PASS_PTS[i][0], PASS_PTS[i + 1][0], f),
    lerp(PASS_PTS[i][1], PASS_PTS[i + 1][1], f),
  ];
}

// ---------------- region masks ----------------
export function masksAt(x, z) {
  // mountain range NW
  let mm = Math.exp(-Math.pow(Math.hypot(x + 600, z + 470) / 340, 2));
  mm += 0.5 * Math.exp(-Math.pow(Math.hypot((x + 790) * 0.72, z + 250) / 250, 2));
  mm = Math.min(1.12, mm);

  // grassland NE
  const gm = Math.exp(-Math.pow(Math.hypot(x - 500, z + 420) / 430, 2));

  // gobi E/SE
  const gb = Math.exp(-Math.pow(Math.hypot((x - 560) * 0.86, z - 260) / 400, 2));

  // canyon W — carveZ controls the carved channel, inZ the raised plateau flanks
  const xc = canyonCenter(z);
  const cx = Math.abs(x - xc);
  const inZ = smoothstep(10, 150, z) * (1 - smoothstep(800, 906, z));
  const carveZ = smoothstep(-95, 25, z) * (1 - smoothstep(800, 906, z));
  const canyonM = (1 - smoothstep(25, 118, cx)) * carveZ;
  const canyonZone = Math.exp(-Math.pow(cx / 250, 2)) * carveZ;

  // salt lake S
  const e = Math.hypot((x - 60) / 390, (z - 600) / 238);
  const lakeM = 1 - smoothstep(0.78, 0.97, e);

  // station plateau
  const sd = Math.hypot(x - STATION.x, z - STATION.z);
  const stationM = 1 - smoothstep(118, 255, sd);
  const stationCore = 1 - smoothstep(96, 138, sd);

  // mountain pass
  const pp = distToPass(x, z);
  const passM = 1 - smoothstep(18, 92, pp.d);

  return { mm, gm, gb, cx, inZ, canyonM, canyonZone, lakeM, lakeE: e, stationM, stationCore, passM, passT: pp.t, passD: pp.d };
}

// ---------------- master height function ----------------
export function rawHeight(x, z) {
  let h = 13 + fbm(x * 0.0011 + 11.3, z * 0.0011 - 4.2, 5) * 8.5 + fbm(x * 0.0042 + 3.7, z * 0.0042 + 9.1, 4) * 2.4;

  const m = masksAt(x, z);

  // --- snow mountains ---
  const ridge = ridged(x * 0.0020 + 3.1, z * 0.0020 - 1.7, 5);
  let mAdd = m.mm * (Math.pow(ridge, 1.55) * 205 + 18);
  h += mAdd;

  // --- pass corridor carved through the range ---
  if (m.passM > 0.001) {
    const profile = 45 + m.passT * 88 + fbm(x * 0.012 + 2.1, z * 0.012 - 5.4, 2) * 2.2;
    h = lerp(h, profile, m.passM * 0.94);
  }

  // --- steppe rolling hills ---
  if (m.gm > 0.002) {
    const gh = 25 + fbm(x * 0.0031 + 7.2, z * 0.0031 + 3.4, 4) * 13 + fbm(x * 0.009 - 2.1, z * 0.009 + 4.4, 3) * 2.8;
    h = lerp(h, gh, m.gm * 0.88);
  }

  // --- gobi dunes, yardangs, mesas ---
  if (m.gb > 0.002) {
    const warp = fbm(x * 0.0022 + 1.3, z * 0.0022 - 3.1, 3) * 5.0;
    const dune = Math.pow(Math.sin((x * 0.55 + z * 0.83) * 0.022 + warp) * 0.5 + 0.5, 1.7) * 10;
    const yard = Math.pow(ridged(x * 0.006 + 2.2, z * 0.006 + 7.7, 4), 2.2) * 18;
    const mesaN = fbm(x * 0.0045 - 8.1, z * 0.0045 + 2.6, 3);
    const mesa = smoothstep(0.16, 0.23, mesaN) * 11;
    const gh = 15 + dune * 0.72 + yard * 0.5 + mesa + fbm(x * 0.01, z * 0.01, 2) * 1.6;
    h = lerp(h, gh, m.gb * 0.9);
  }

  // --- canyon plateau + carve (with a long drivable dry-wash ramp at the head) ---
  if (m.inZ > 0.001) {
    h += m.inZ * smoothstep(35, 145, m.cx) * 16;
  }
  if (m.canyonM > 0.002) {
    const head = 26 * (1 - smoothstep(20, 195, z));
    const floorY = 1.3 + head + 2.35 * smoothstep(5, 30, m.cx) + ridged(x * 0.02, z * 0.02, 3) * 0.7;
    h = lerp(h, floorY, m.canyonM);
    h += m.canyonM * smoothstep(16, 42, m.cx) * (1 - smoothstep(76, 122, m.cx)) * (ridged(x * 0.017, z * 0.012, 3) - 0.42) * 7;
  }

  // --- salt lake basin: gentle beach ring rising to the desert ---
  if (m.lakeE < 1.42) {
    const interior = 0.52 + fbm(x * 0.009 + 4.1, z * 0.009 - 2.2, 2) * 0.55 + fbm(x * 0.03, z * 0.03, 2) * 0.14;
    const rise = smoothstep(0.8, 1.42, m.lakeE);
    const shallow = smoothstep(0.78, 0.97, m.lakeE);
    const basinH = lerp(interior, interior + rise * 15 + fbm(x * 0.012 + 2.0, z * 0.012, 2) * 1.5, shallow);
    const basinM = 1 - smoothstep(0.9, 1.42, m.lakeE);
    h = lerp(h, basinH, basinM * 0.96);
  }

  // --- station plateau ---
  if (m.stationM > 0.001) {
    const sh = 12 + fbm(x * 0.025 + 1.0, z * 0.025 - 3.0, 2) * 0.35;
    h = lerp(h, sh, m.stationM);
  }

  // --- world rim mountains ---
  const edge = Math.max(Math.abs(x), Math.abs(z));
  if (edge > 820) {
    const rim = smoothstep(835, 1024, edge);
    h += rim * (45 + ridged(x * 0.0038 + 11.2, z * 0.0038 + 5.6, 4) * 185);
  }
  return h;
}

// ---------------- build height grid ----------------
export const heights = new Float32Array(N * N);
export const masksGrid = { snow: new Float32Array(N * N) }; // snow amount per cell (reused for rendering)
{
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  for (let j = 0; j < N; j++) {
    const z = -HALF + j * CELL;
    for (let i = 0; i < N; i++) {
      const x = -HALF + i * CELL;
      const h = rawHeight(x, z);
      heights[j * N + i] = h;
    }
  }
  // snow amount (depends on height + masks)
  for (let j = 0; j < N; j++) {
    const z = -HALF + j * CELL;
    for (let i = 0; i < N; i++) {
      const x = -HALF + i * CELL;
      const idx = j * N + i;
      const h = heights[idx];
      const m = masksAt(x, z);
      const north = smoothstep(-80, -240, z);
      const amt = clamp((h - 80) / 26, 0, 1) * clamp(0.25 + north + m.mm * 0.9, 0, 1) * (1 - m.stationM) * (1 - m.canyonM) * (1 - m.lakeM);
      masksGrid.snow[idx] = clamp(amt, 0, 1);
    }
  }
  if (typeof window !== 'undefined') {
    console.log(`[worldgen] heightfield built in ${(performance.now() - t0).toFixed(0)} ms`);
  }
}

export function heightAt(x, z) {
  const fx = clamp((x + HALF) * INV_CELL, 0, N - 1.001);
  const fz = clamp((z + HALF) * INV_CELL, 0, N - 1.001);
  const ix = fx | 0, iz = fz | 0;
  const tx = fx - ix, tz = fz - iz;
  const i00 = iz * N + ix;
  const h00 = heights[i00], h10 = heights[i00 + 1];
  const h01 = heights[i00 + N], h11 = heights[i00 + N + 1];
  return (h00 + (h10 - h00) * tx) + ((h01 + (h11 - h01) * tx) - (h00 + (h10 - h00) * tx)) * tz;
}

export function snowAt(x, z) {
  const fx = clamp((x + HALF) * INV_CELL, 0, N - 1.001);
  const fz = clamp((z + HALF) * INV_CELL, 0, N - 1.001);
  const ix = fx | 0, iz = fz | 0;
  const tx = fx - ix, tz = fz - iz;
  const i00 = iz * N + ix;
  const a = masksGrid.snow[i00], b = masksGrid.snow[i00 + 1], c = masksGrid.snow[i00 + N], d = masksGrid.snow[i00 + N + 1];
  return (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * tz;
}

// analytic-ish smooth normal
export function normalAt(x, z, out) {
  const e = 1.8;
  const hl = heightAt(x - e, z), hr = heightAt(x + e, z);
  const hu = heightAt(x, z - e), hd = heightAt(x, z + e);
  let nx = -(hr - hl), ny = 2 * e, nz = -(hd - hu);
  const l = Math.hypot(nx, ny, nz);
  nx /= l; ny /= l; nz /= l;
  if (out) { out.x = nx; out.y = ny; out.z = nz; return out; }
  return { x: nx, y: ny, z: nz };
}

// slope 0..1 (0 flat)
export function slopeAt(x, z) {
  const e = 2.2;
  const dx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
  const dz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
  return Math.hypot(dx, dz);
}

// ---------------- surface classification (physics + HUD) ----------------
export const SURF = {
  ROCK: 0, SNOW: 1, STEPPE: 2, GOBI: 3, CANYON: 4, SALT: 5, STATION: 6, WATER: 7,
};
const SURF_DEF = [
  { label: '荒原碎石', short: 'ROCK',    grip: 0.80, drag: 1.04, dust: [0.56, 0.50, 0.40] },
  { label: '积雪路面', short: 'SNOW',    grip: 0.55, drag: 1.14, dust: [0.92, 0.95, 1.00] },
  { label: '高山草甸', short: 'STEPPE',  grip: 0.79, drag: 1.06, dust: [0.46, 0.48, 0.30] },
  { label: '戈壁沙砾', short: 'GOBI',    grip: 0.70, drag: 1.18, dust: [0.78, 0.60, 0.38] },
  { label: '峡谷砾石', short: 'CANYON',  grip: 0.84, drag: 1.00, dust: [0.66, 0.38, 0.24] },
  { label: '盐壳地表', short: 'SALT',    grip: 0.86, drag: 1.00, dust: [0.92, 0.91, 0.86] },
  { label: '站区碎石', short: 'STATION', grip: 0.96, drag: 0.94, dust: [0.52, 0.48, 0.42] },
  { label: '浅水河床', short: 'WATER',   grip: 0.58, drag: 2.55, dust: [0.72, 0.86, 0.92] },
];

export function surfaceDef(type) { return SURF_DEF[type]; }

export function surfaceAt(x, z, hIn) {
  const h = hIn === undefined ? heightAt(x, z) : hIn;
  const m = masksAt(x, z);
  // water first
  if (h < WATER_LEVEL - 0.16) return SURF.WATER;
  if (m.stationM > 0.78) return SURF.STATION;
  if (m.canyonM > 0.28) return SURF.CANYON;
  if (m.lakeE < 1.03) return SURF.SALT;
  const snow = snowAt(x, z);
  if (snow > 0.38) return SURF.SNOW;
  if (m.gm > 0.42 && m.stationM < 0.3) return SURF.STEPPE;
  if (m.gb > 0.42) return SURF.GOBI;
  return SURF.ROCK;
}

export function surfaceInfoAt(x, z, h) {
  return SURF_DEF[surfaceAt(x, z, h)];
}

// snowline helper used by scatter placement
export function isWaterAt(x, z) {
  return heightAt(x, z) < WATER_LEVEL - 0.25;
}

// ---------------- terrain colour palette ----------------
export const PALETTE = {
  rock: [0.40, 0.37, 0.32],
  rockDark: [0.30, 0.28, 0.26],
  snow: [0.88, 0.92, 0.98],
  snowShade: [0.72, 0.80, 0.90],
  steppe: [0.33, 0.40, 0.19],
  steppeDry: [0.50, 0.47, 0.26],
  steppeLush: [0.24, 0.35, 0.14],
  gobiSand: [0.66, 0.52, 0.34],
  gobiGravel: [0.44, 0.38, 0.31],
  gobiDark: [0.33, 0.30, 0.27],
  canyonRed: [0.58, 0.27, 0.16],
  canyonOrange: [0.72, 0.42, 0.25],
  canyonDark: [0.36, 0.17, 0.11],
  salt: [0.88, 0.86, 0.82],
  saltWarm: [0.90, 0.82, 0.78],
  lakebed: [0.22, 0.34, 0.36],
  station: [0.38, 0.35, 0.31],
  stationLight: [0.50, 0.46, 0.40],
};

// ---------------- roads (dirt tracks) ----------------
export const ROADS = [
  { name: '盐湖线', width: 6.4, pts: [[30, 108], [88, 64], [160, 52], [208, 100], [208, 172], [256, 244], [316, 316], [316, 388], [314, 446]] },
  { name: '戈壁线', width: 6.4, pts: [[16, 100], [88, 64], [160, 52], [220, 100], [292, 148], [364, 172], [436, 208], [508, 244], [520, 258]] },
  { name: '草原线', width: 6.4, pts: [[-6, 98], [40, 28], [112, -44], [184, -116], [256, -188], [328, -260], [400, -332], [472, -404], [486, -418]] },
  { name: '峡谷线', width: 6.2, pts: [[-48, 84], [-116, 64], [-188, 40], [-260, 40], [-332, 40], [-404, 40], [-464, 16], [-500, 18], [-536, 34]] },
  { name: '雪峰线', width: 6.0, pts: [[-80, 72], [-152, 40], [-224, 28], [-284, -20], [-296, -92], [-284, -164], [-332, -212], [-372, -270], [-452, -344], [-512, -404], [-548, -438], [-570, -462]] },
];

// ---------------- helpers for landmarks ----------------
export function landmarkGround(id) {
  // returns an adjusted, sane ground point for a landmark (keeps content above water)
  return null;
}

export { WORLD, HALF, WATER_LEVEL };
