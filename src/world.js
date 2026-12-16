// ============================================================
//  world.js — hand-built landmarks, station, scatter, beacons
// ============================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt, normalAt, masksAt, WATER_LEVEL, surfaceAt, SURF, snowAt, canyonCenter } from './worldgen.js';
import { LANDMARKS, CRATES, STATION, START } from './config.js';
import { ROAD_SAMPLES } from './terrain.js';
import { clamp, lerp, smoothstep, makeCanvas, canvasTexture, makeGlowTexture, makeTextTexture, mulberry32 } from './utils.js';

const SRGB = THREE.SRGBColorSpace;
const rng = mulberry32(77123);
const rand = (a = 1, b) => (b === undefined ? rng() * a : a + rng() * (b - a));
const pick = (arr) => arr[Math.floor(rng() * arr.length)];

// ============================================================
//  procedural textures
// ============================================================
const TX = {};
function buildTextures() {
  // corrugated metal
  {
    const c = makeCanvas(128, 128), x = c.getContext('2d');
    for (let i = 0; i < 128; i++) {
      const t = (i % 16) / 16;
      const v = Math.floor((0.72 + 0.28 * Math.sin(t * Math.PI)) * 255);
      x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, 0, 1, 128);
    }
    x.fillStyle = 'rgba(0,0,0,0.16)'; for (let y = 0; y < 128; y += 42) x.fillRect(0, y, 128, 2);
    TX.corr = c;
  }
  // wood planks
  {
    const c = makeCanvas(256, 256), x = c.getContext('2d');
    x.fillStyle = '#8a6a48'; x.fillRect(0, 0, 256, 256);
    for (let p = 0; p < 4; p++) {
      const y0 = p * 64;
      x.fillStyle = `rgb(${128 + (p * 17) % 28},${98 + (p * 11) % 20},${64 + (p * 7) % 14})`;
      x.fillRect(0, y0, 256, 60);
      x.fillStyle = 'rgba(40,26,14,0.85)'; x.fillRect(0, y0 + 60, 256, 4);
      for (let k = 0; k < 18; k++) {
        x.strokeStyle = `rgba(60,40,22,${0.08 + Math.random() * 0.12})`; x.lineWidth = 1 + Math.random();
        x.beginPath(); const yy = y0 + 4 + Math.random() * 52;
        x.moveTo(0, yy); x.bezierCurveTo(70, yy + (Math.random() - 0.5) * 6, 180, yy + (Math.random() - 0.5) * 6, 256, yy); x.stroke();
      }
      x.fillStyle = 'rgba(40,28,18,0.6)';
      x.beginPath(); x.arc(18, y0 + 30, 3, 0, 7); x.arc(238, y0 + 30, 3, 0, 7); x.fill();
    }
    TX.wood = c;
  }
  // rust colony
  {
    const c = makeCanvas(256, 256), x = c.getContext('2d');
    x.fillStyle = '#7d5a3c'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 140; i++) {
      const r = 6 + Math.random() * 36, px = Math.random() * 256, py = Math.random() * 256;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      const cols = ['rgba(54,32,18,0.35)', 'rgba(160,82,32,0.4)', 'rgba(186,116,48,0.32)', 'rgba(92,44,24,0.45)', 'rgba(120,94,66,0.35)'];
      g.addColorStop(0, cols[i % cols.length]); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    TX.rust = c;
  }
  // solar panel
  {
    const c = makeCanvas(256, 256), x = c.getContext('2d');
    x.fillStyle = '#0b1d3c'; x.fillRect(0, 0, 256, 256);
    const g = x.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, 'rgba(40,90,160,0.5)'); g.addColorStop(0.5, 'rgba(12,30,64,0.1)'); g.addColorStop(1, 'rgba(30,70,130,0.4)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = 'rgba(170,200,235,0.55)'; x.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, 256); x.stroke(); }
    for (let j = 0; j <= 6; j++) { x.beginPath(); x.moveTo(0, j * 42.66); x.lineTo(256, j * 42.66); x.stroke(); }
    x.strokeStyle = 'rgba(225,235,245,0.9)'; x.lineWidth = 8; x.strokeRect(4, 4, 248, 248);
    TX.solar = c;
  }
  // concrete speckle
  {
    const c = makeCanvas(128, 128), x = c.getContext('2d');
    x.fillStyle = '#8b8a84'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) {
      const v = 100 + Math.random() * 80 | 0; x.fillStyle = `rgba(${v},${v},${v - 4},${0.15 + Math.random() * 0.25})`;
      x.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    TX.concrete = c;
  }
  // hazard stripes
  {
    const c = makeCanvas(128, 128), x = c.getContext('2d');
    x.fillStyle = '#e0b53a'; x.fillRect(0, 0, 128, 128);
    x.fillStyle = '#17181a';
    for (let i = -4; i < 8; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 16, 0); x.lineTo(i * 32 + 80, 128); x.lineTo(i * 32 + 64, 128); x.closePath(); x.fill(); }
    TX.hazard = c;
  }
  // grass tuft (alpha)
  {
    const c = makeCanvas(128, 128), x = c.getContext('2d');
    x.clearRect(0, 0, 128, 128);
    for (let i = 0; i < 26; i++) {
      const bx = 64 + (Math.random() - 0.5) * 64;
      const bw = 3.5 + Math.random() * 3.5;
      const tipX = bx + (Math.random() - 0.5) * 70, tipY = 6 + Math.random() * 42;
      const g = x.createLinearGradient(0, 128, 0, 20);
      g.addColorStop(0, '#5a5c30'); g.addColorStop(0.5, '#8d9a52'); g.addColorStop(1, '#c3c37a');
      x.fillStyle = g;
      x.beginPath(); x.moveTo(bx - bw, 128);
      x.quadraticCurveTo(bx + (tipX - bx) * 0.2 - bw * 0.2, 70, tipX, tipY);
      x.quadraticCurveTo(bx + (tipX - bx) * 0.35 + bw * 0.6, 72, bx + bw, 128);
      x.closePath(); x.fill();
    }
    TX.grass = c;
  }
  // soft dot
  {
    const c = makeCanvas(64, 64), x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    TX.dot = canvasTexture(c, { srgb: false });
  }
  // glow
  TX.glow = makeGlowTexture(128, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)');
}

function corrMat(color, rx = 4, ry = 2, metal = 0.3, rough = 0.62) {
  const t = new THREE.CanvasTexture(TX.corr);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = SRGB; t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ color, map: t, roughness: rough, metalness: metal });
}
function texMat(canvas, { color = 0xffffff, rx = 1, ry = 1, rough = 0.85, metal = 0.1, emissive = 0x000000, emissiveIntensity = 0 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = SRGB; t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ color, map: t, roughness: rough, metalness: metal, emissive, emissiveIntensity });
}

function signCanvas(title, en, { w = 1024, h = 280, bg = '#243137', fg = '#efe6d0', accent = '#ffb057', sub = null } = {}) {
  const c = makeCanvas(w, h), x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,0.07)'); g.addColorStop(1, 'rgba(0,0,0,0.25)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  // scratches & weathering
  for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '180,120,70' : '0,0,0'},${Math.random() * 0.16})`; x.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 50, 1 + Math.random() * 5); }
  x.strokeStyle = accent; x.lineWidth = Math.max(5, w * 0.007); x.strokeRect(16, 16, w - 32, h - 32);
  x.fillStyle = fg; x.textAlign = 'left'; x.textBaseline = 'middle';
  x.font = `800 ${Math.floor(h * 0.42)}px "Microsoft YaHei", "PingFang SC", "SimHei", sans-serif`;
  x.fillText(title, w * 0.06, sub ? h * 0.42 : h * 0.5);
  x.fillStyle = accent;
  x.font = `600 ${Math.floor(h * 0.14)}px "JetBrains Mono", "Barlow Condensed", monospace`;
  try { x.letterSpacing = '4px'; } catch (e) {}
  x.fillText(en, w * 0.062, h * 0.78);
  if (sub) { x.fillStyle = 'rgba(239,230,208,0.7)'; x.font = `500 ${Math.floor(h * 0.11)}px "Microsoft YaHei", sans-serif`; x.textAlign = 'right'; x.fillText(sub, w * 0.94, h * 0.78); }
  return c;
}

// ============================================================
//  geometry helpers
// ============================================================
function add(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = cast; m.receiveShadow = true;
  parent.add(m);
  return m;
}
const boxG = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function colorize(geo, hex) {
  const c = new THREE.Color(hex); const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
function mergedBeamMesh(beams, material) {
  // beams: [{a:[x,y,z], b:[x,y,z], t:thickness, c:hex}]
  const geos = [];
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), mid = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  for (const b of beams) {
    const a = new THREE.Vector3(...b.a), bb = new THREE.Vector3(...b.b);
    dir.subVectors(bb, a); const len = dir.length(); if (len < 1e-4) continue;
    const g = new THREE.BoxGeometry(b.t || 0.1, len, b.t || 0.1);
    q.setFromUnitVectors(up, dir.clone().normalize());
    mid.addVectors(a, bb).multiplyScalar(0.5);
    g.applyMatrix4(new THREE.Matrix4().compose(mid, q, one));
    colorize(g, b.c || '#777777');
    geos.push(g);
  }
  const merged = mergeGeometries(geos, false);
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

// ============================================================
//  MAIN BUILDER
// ============================================================
export function buildWorld(scene) {
  buildTextures();
  const colliders = [];
  const blinkers = [];
  const rotors = [];
  const spinners = [];
  const flags = [];
  const beacons = {};
  const crates = [];
  const pointLights = [];
  const birds = [];
  const root = new THREE.Group();
  root.name = 'world';
  scene.add(root);

  const M = {
    corrWhite: corrMat(0xd3d9db, 5, 2, 0.35, 0.6),
    corrBlue: corrMat(0x3d596b, 5, 1.6, 0.4, 0.58),
    corrOrange: corrMat(0xb5532b, 3, 1.2, 0.3, 0.7),
    corrTeal: corrMat(0x2e6a70, 3, 1.2, 0.3, 0.7),
    corrGrey: corrMat(0x7f8487, 4, 1.4, 0.4, 0.62),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.75, roughness: 0.5 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x7c8288, metalness: 0.85, roughness: 0.38 }),
    blackMetal: new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: 0.5, roughness: 0.65 }),
    rust: texMat(TX.rust, { rx: 1, ry: 1, rough: 0.95, metal: 0.15 }),
    concrete: texMat(TX.concrete, { color: 0xbfbcb3, rx: 2, ry: 1, rough: 0.95, metal: 0.02 }),
    concreteDark: texMat(TX.concrete, { color: 0x7d7a72, rx: 3, ry: 2, rough: 0.96, metal: 0.02 }),
    wood: texMat(TX.wood, { rx: 2, ry: 1, rough: 0.9, metal: 0.0 }),
    woodPost: new THREE.MeshStandardMaterial({ color: 0x6e5138, roughness: 0.95 }),
    solar: texMat(TX.solar, { rx: 1, ry: 1, rough: 0.22, metal: 0.55, emissive: 0x0a1c38, emissiveIntensity: 0.3 }),
    hazard: texMat(TX.hazard, { rx: 2, ry: 1, rough: 0.8, metal: 0.1 }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x15232c, metalness: 0.8, roughness: 0.12 }),
    windowWarm: new THREE.MeshStandardMaterial({ color: 0xffe3b0, emissive: 0xffc478, emissiveIntensity: 1.35, roughness: 0.4 }),
    windowCyan: new THREE.MeshStandardMaterial({ color: 0xbde9f2, emissive: 0x6cd7ee, emissiveIntensity: 0.9, roughness: 0.4 }),
    windowDark: new THREE.MeshStandardMaterial({ color: 0x0d1a22, metalness: 0.8, roughness: 0.1 }),
    lanternWarm: new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb055, emissiveIntensity: 2.6, roughness: 0.3 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x101112, roughness: 0.95, metalness: 0.0 }),
    tarp: new THREE.MeshStandardMaterial({ color: 0x9a927a, roughness: 0.95 }),
    canvasWhite: new THREE.MeshStandardMaterial({ color: 0xe6e0cf, roughness: 0.9 }),
    canvasTent: new THREE.MeshStandardMaterial({ color: 0xc27a3f, roughness: 0.9, side: THREE.DoubleSide }),
  };
  const texMatCache = new Map();
  const signMat = (canvas, emissive = 0.12) => {
    const t = new THREE.CanvasTexture(canvas); t.colorSpace = SRGB; t.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.15, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: emissive });
  };

  const gy = (x, z) => heightAt(x, z);

  // ==========================================================
  //  BEACONS
  // ==========================================================
  const beamMatProto = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uColor: { value: new THREE.Color('#ffb057') }, uOpacity: { value: 0.55 }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec2 vUv; varying float vFacing;
      void main(){
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        vFacing = abs(dot(n, normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uOpacity, uTime; varying vec2 vUv; varying float vFacing;
      void main(){
        float core = pow(vFacing, 2.2);
        float fade = pow(1.0 - vUv.y, 2.4);
        float pulse = 0.82 + 0.18 * sin(uTime * 2.2 + vUv.y * 20.0);
        float a = core * fade * uOpacity * pulse;
        gl_FragColor = vec4(uColor * (1.2 + core * 0.8), a);
      }`,
  });
  const ringMatProto = new THREE.MeshBasicMaterial({ color: 0xffb057, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });

  function createBeacon(lm, { height = 6.2, ringR = 5.2, colliderR = 1.1, simple = false } = {}) {
    const x = lm.x, z = lm.z, y = gy(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z); root.add(g);
    const col = new THREE.Color(lm.accent);
    const accentMat = new THREE.MeshStandardMaterial({ color: col.clone().multiplyScalar(0.5), emissive: col, emissiveIntensity: 2.6, roughness: 0.3, metalness: 0.2 });
    // tripod mast
    const beams = [];
    const legs = 3.0;
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + 0.4;
      beams.push({ a: [Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9], b: [Math.cos(a) * 0.12, height * 0.68, Math.sin(a) * 0.12], t: 0.075, c: '#2c3034' });
    }
    beams.push({ a: [0, height * 0.62, 0], b: [0, height, 0], t: 0.085, c: '#34383d' });
    for (let k = 0; k < 2; k++) {
      const yy = 1.2 + k * 1.5, rr = lerp(0.72, 0.34, k * 0.55 + 0.25);
      for (let i = 0; i < 3; i++) {
        const a1 = i * Math.PI * 2 / 3 + 0.4, a2 = (i + 1) * Math.PI * 2 / 3 + 0.4;
        beams.push({ a: [Math.cos(a1) * rr, yy, Math.sin(a1) * rr], b: [Math.cos(a2) * rr, yy, Math.sin(a2) * rr], t: 0.04, c: '#4a4e52' });
      }
    }
    g.add(mergedBeamMesh(beams, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.55 })));
    // control box + small solar panel
    add(g, boxG(0.6, 0.75, 0.36), M.corrGrey, 0.36, 1.25, 0.25, 0, 0.3, 0);
    const sp = add(g, boxG(1.15, 0.05, 0.72), M.solar, -0.62, 1.78, 0.1, 0.5, 0.4, 0.25);
    // lantern
    const lampY = height + 0.35;
    add(g, new THREE.CylinderGeometry(0.26, 0.32, 0.3, 12), M.darkMetal, 0, lampY - 0.32, 0);
    const orb = add(g, new THREE.SphereGeometry(0.3, 18, 12), accentMat, 0, lampY, 0, 0, 0, 0, false);
    add(g, new THREE.TorusGeometry(0.34, 0.035, 8, 20), M.darkMetal, 0, lampY, 0, Math.PI / 2, 0, 0, false);
    add(g, new THREE.CylinderGeometry(0.42, 0.1, 0.24, 12), M.darkMetal, 0, lampY + 0.38, 0);

    // beam
    const beamMat = beamMatProto.clone();
    beamMat.uniforms.uColor.value.copy(col);
    beamMat.uniforms.uOpacity.value = 0.5;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 0.55, 150, 16, 1, true), beamMat);
    beam.position.y = lampY + 75;
    beam.renderOrder = 7; beam.frustumCulled = false;
    g.add(beam);
    // rings
    const ringMat = ringMatProto.clone(); ringMat.color.copy(col); ringMat.opacity = 0.75;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.11, 8, 72), ringMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.35; g.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(ringR - 0.5, ringR + 0.5, 72), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.32; g.add(ring2);
    // glow sprite
    const glowMat = new THREE.SpriteMaterial({ map: TX.glow, color: col, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const glow = new THREE.Sprite(glowMat); glow.scale.setScalar(8.5); glow.position.y = lampY; g.add(glow);
    if (colliderR > 0) colliders.push({ x, z, r: colliderR });

    const st = { id: lm.id, group: g, beam, ring, ring2, glow, orb, accentMat, col, phase: Math.random() * 6, discovered: false, x, z, lampY, baseOpacity: 0.5 };
    beacons[lm.id] = st;
    return st;
  }

  // ==========================================================
  //  CRATES
  // ==========================================================
  function createCrate(c, idx) {
    const y = gy(c.x, c.z);
    const g = new THREE.Group(); g.position.set(c.x, y, c.z); root.add(g);
    const yaw = rand(0, Math.PI * 2); g.rotation.y = yaw;
    // body box with ribs
    add(g, boxG(1.15, 0.62, 0.78), M.corrGrey, 0, 0.36, 0);
    add(g, boxG(1.2, 0.07, 0.84), M.darkMetal, 0, 0.68, 0);
    add(g, boxG(1.2, 0.07, 0.84), M.darkMetal, 0, 0.05, 0);
    for (const sx of [-0.58, 0.58]) add(g, boxG(0.05, 0.64, 0.82), M.darkMetal, sx, 0.36, 0);
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffa62e, emissiveIntensity: 2.8, roughness: 0.4 });
    add(g, boxG(0.72, 0.035, 0.8), glowMat, 0, 0.5, 0, 0, 0, 0, false);
    // beacon light pillar
    const bm = beamMatProto.clone(); bm.uniforms.uColor.value.set('#ffb347'); bm.uniforms.uOpacity.value = 0.3;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.16, 16, 10, 1, true), bm);
    beam.position.y = 8.3; beam.renderOrder = 7; beam.frustumCulled = false; g.add(beam);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: 0xffb347, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    glow.scale.setScalar(3.0); glow.position.y = 1.45; g.add(glow);
    const crystal = add(g, new THREE.OctahedronGeometry(0.26, 0), glowMat, 0, 1.55, 0, 0, 0, 0, false);
    crates.push({ ...c, group: g, beam, glow, crystal, collected: false, baseY: y, idx, phase: idx * 1.3 });
  }
  CRATES.forEach((c, i) => createCrate(c, i));

  // ==========================================================
  //  STATION 07
  // ==========================================================
  (function buildStation() {
    const S = new THREE.Group(); root.add(S);
    const cx = -42, cz = 48;

    // --- textured ground pad ---
    {
      const c = makeCanvas(1024, 1024), x = c.getContext('2d');
      x.clearRect(0, 0, 1024, 1024);
      // irregular polygon pad
      x.save();
      x.beginPath();
      const pts = [];
      const rr = 470, jx = 40, jz = 400;
      for (let i = 0; i < 64; i++) {
        const t = i / 64 * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t);
        pts.push([512 + Math.sign(cs) * Math.pow(Math.abs(cs), 0.35) * (rr - 30 + Math.random() * 50), 512 + Math.sign(sn) * Math.pow(Math.abs(sn), 0.35) * (jz - 20 + Math.random() * 34)]);
      }
      pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.clip();
      x.fillStyle = '#58554f'; x.fillRect(0, 0, 1024, 1024);
      // gravel noise
      for (let i = 0; i < 16000; i++) {
        const v = 60 + Math.random() * 80 | 0;
        x.fillStyle = `rgba(${v},${v - 3},${v - 8},${0.1 + Math.random() * 0.3})`;
        x.fillRect(Math.random() * 1024, Math.random() * 1024, 1 + Math.random() * 2.4, 1 + Math.random() * 2);
      }
      // large concrete slabs
      const slabs = [[180, 300, 240, 150], [430, 300, 190, 150], [630, 300, 190, 150], [180, 470, 240, 170], [430, 470, 190, 170], [630, 470, 190, 170], [180, 660, 240, 110], [430, 660, 190, 110], [630, 660, 190, 110]];
      for (const [sx, sy, sw, sh] of slabs) {
        x.fillStyle = `rgba(${150 + Math.random() * 25 | 0},${146 + Math.random() * 22 | 0},${136 + Math.random() * 20 | 0},0.36)`;
        x.fillRect(sx, sy, sw, sh);
        x.strokeStyle = 'rgba(25,25,25,0.35)'; x.lineWidth = 3; x.strokeRect(sx, sy, sw, sh);
        for (let k = 0; k < 4; k++) { x.strokeStyle = 'rgba(30,28,26,0.25)'; x.beginPath(); const yy = sy + Math.random() * sh; x.moveTo(sx + Math.random() * sw * 0.4, yy); x.lineTo(sx + sw * (0.6 + Math.random() * 0.4), yy + (Math.random() - 0.5) * 20); x.stroke(); }
      }
      // parking bay lines (yellow, faded)
      x.strokeStyle = 'rgba(214,174,74,0.62)'; x.lineWidth = 7;
      const bays = [560, 620, 700, 780, 860, 920];
      for (const bx of bays) { x.beginPath(); x.moveTo(bx, 780); x.lineTo(bx, 905); x.stroke(); }
      x.beginPath(); x.moveTo(560, 905); x.lineTo(920, 905); x.stroke();
      // big painted 07 + circle
      x.strokeStyle = 'rgba(224,214,188,0.35)'; x.lineWidth = 14;
      x.beginPath(); x.arc(310, 660, 112, 0, Math.PI * 2); x.stroke();
      x.fillStyle = 'rgba(224,214,188,0.32)';
      x.font = '700 160px "Barlow Condensed", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('07', 310, 655);
      x.font = '600 32px "JetBrains Mono", monospace'; x.fillStyle = 'rgba(224,214,188,0.4)';
      x.fillText('STATION 07 · KEEP CLEAR', 310, 748);
      // oil stains & skid marks
      for (let i = 0; i < 26; i++) {
        const px = 180 + Math.random() * 660, py = 560 + Math.random() * 330, r = 14 + Math.random() * 46;
        const g = x.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, 'rgba(16,14,12,0.34)'); g.addColorStop(1, 'rgba(16,14,12,0)');
        x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
      }
      x.strokeStyle = 'rgba(18,17,16,0.35)'; x.lineWidth = 9;
      for (const off of [-14, 14]) { x.beginPath(); x.moveTo(720 + off, 1010); x.bezierCurveTo(700 + off, 880, 650 + off, 800, 610 + off, 760); x.stroke(); }
      // faded arrow toward exit
      x.fillStyle = 'rgba(224,214,188,0.30)';
      x.beginPath(); x.moveTo(520, 862); x.lineTo(455, 830); x.lineTo(455, 848); x.lineTo(395, 848); x.lineTo(395, 876); x.lineTo(455, 876); x.lineTo(455, 894); x.closePath(); x.fill();
      x.restore();
      // edge fade
      x.globalCompositeOperation = 'destination-out';
      for (const [x0, y0, x1, y1] of [[0, 0, 0, 80], [0, 1024, 0, 944], [0, 0, 90, 0], [1024, 0, 934, 0]]) {
        const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
      }
      x.globalCompositeOperation = 'source-over';
      const tex = canvasTexture(c, { aniso: 16 });
      const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.95, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false });
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(158, 136), mat);
      pad.rotation.x = -Math.PI / 2; pad.position.set(cx, 12.14, cz); pad.receiveShadow = true; pad.renderOrder = 1;
      S.add(pad);
    }

    // --- main laboratory building ---
    const lab = new THREE.Group(); S.add(lab);
    const lx = -72, lz = 36, baseY = gy(lx, lz) - 0.25, H = 6.6;
    add(lab, boxG(26, H, 11), M.corrWhite, lx, baseY + H / 2 + 0.25, lz);
    // lower blue band
    add(lab, boxG(26.12, 1.15, 11.12), M.corrBlue, lx, baseY + 0.85, lz);
    // roof slab + trim
    add(lab, boxG(27.2, 0.38, 12.2), M.darkMetal, lx, baseY + H + 0.42, lz);
    add(lab, boxG(27.4, 0.16, 0.3), M.steel, lx, baseY + H + 0.68, lz + 6.05);
    for (const sx of [-13.05, 13.05]) for (const sz of [-5.55, 5.55]) add(lab, boxG(0.22, H, 0.22), M.darkMetal, lx + sx, baseY + H / 2 + 0.25, lz + sz);
    // roof equipment
    for (const [ax, az] of [[-8.4, 1.8], [-5.4, 1.8], [7.6, -1.5]]) {
      add(lab, boxG(2.3, 1.1, 1.6), M.corrGrey, lx + ax, baseY + H + 1.12, lz + az);
      add(lab, new THREE.CylinderGeometry(0.52, 0.52, 0.12, 18), M.darkMetal, lx + ax, baseY + H + 1.73, lz + az);
      add(lab, new THREE.TorusGeometry(0.5, 0.04, 6, 18), M.steel, lx + ax, baseY + H + 1.8, lz + az, Math.PI / 2, 0, 0);
    }
    // water tank
    {
      const wx = lx + 9.2, wz = lz - 2.8, wy = baseY + H + 2.4;
      for (const [ox, oz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) add(lab, new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8), M.darkMetal, wx + ox, baseY + H + 1.25, wz + oz);
      add(lab, new THREE.CylinderGeometry(1.0, 1.0, 2.0, 18), M.corrGrey, wx, wy + 0.6, wz);
      add(lab, new THREE.CylinderGeometry(1.05, 1.05, 0.1, 18), M.darkMetal, wx, wy + 1.62, wz);
    }
    // satellite dish on roof
    {
      const g = new THREE.Group(); g.position.set(lx - 0.5, baseY + H + 0.65, lz - 2.6); lab.add(g);
      add(g, new THREE.CylinderGeometry(0.12, 0.16, 1.3, 10), M.darkMetal, 0, 0.65, 0);
      const dish = add(g, new THREE.SphereGeometry(1.5, 22, 12, 0, Math.PI * 2, 0, 1.05), new THREE.MeshStandardMaterial({ color: 0xd9dcdc, metalness: 0.35, roughness: 0.4, side: THREE.DoubleSide }), 0, 1.65, 0);
      dish.rotation.set(-2.05, 0.5, 0);
      add(g, new THREE.CylinderGeometry(0.03, 0.03, 1.3, 6), M.steel, 0.0, 1.95, 0.72, 0.95, 0, 0);
      add(g, new THREE.SphereGeometry(0.09, 8, 6), M.darkMetal, 0, 2.55, 1.32);
    }
    // roof antenna
    {
      add(lab, new THREE.CylinderGeometry(0.04, 0.06, 5.2, 6), M.darkMetal, lx + 11.2, baseY + H + 3.0, lz + 2.2);
      for (let i = 0; i < 3; i++) add(lab, new THREE.BoxGeometry(1.1, 0.04, 0.04), M.steel, lx + 11.2, baseY + H + 4.0 + i * 0.5, lz + 2.2);
    }
    // facade: entrance, canopy, sign, windows
    {
      const fz = lz + 5.5; // front wall plane
      // sign
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 1.7), signMat(signCanvas('第七观测站', 'STATION 07  ·  HIGH ALTITUDE OUTPOST', { w: 1280, h: 260 }), 0.28));
      sg.position.set(lx + 1.8, baseY + H - 0.55, fz + 0.07); lab.add(sg);
      // door module
      const dx = lx + 5.6;
      add(lab, boxG(2.9, 3.15, 0.18), M.darkMetal, dx, baseY + 1.78, fz + 0.06);
      add(lab, boxG(2.3, 2.72, 0.08), M.windowWarm, dx, baseY + 1.65, fz + 0.14, 0, 0, 0, false);
      add(lab, boxG(0.08, 2.72, 0.12), M.darkMetal, dx, baseY + 1.65, fz + 0.18);
      add(lab, boxG(0.1, 0.32, 0.1), M.steel, dx - 0.32, baseY + 1.5, fz + 0.2);
      add(lab, boxG(0.1, 0.32, 0.1), M.steel, dx + 0.32, baseY + 1.5, fz + 0.2);
      // canopy
      add(lab, boxG(5.4, 0.2, 3.0), M.corrBlue, dx - 0.4, baseY + 3.42, fz + 1.45);
      add(lab, boxG(5.4, 0.1, 0.14), M.darkMetal, dx - 0.4, baseY + 3.3, fz + 2.95);
      for (const px of [dx - 2.9, dx + 2.1]) {
        const p = add(lab, new THREE.CylinderGeometry(0.06, 0.06, 3.35, 8), M.steel, px, baseY + 1.67, fz + 2.8);
        colliders.push({ x: px, z: fz + 2.8, r: 0.25 });
      }
      // steps
      add(lab, boxG(4.4, 0.22, 1.4), M.concreteDark, dx, baseY + 0.22, fz + 0.72);
      add(lab, boxG(3.6, 0.22, 0.9), M.concreteDark, dx, baseY + 0.44, fz + 0.5);
      // door lamp
      add(lab, boxG(0.5, 0.12, 0.28), M.darkMetal, dx, baseY + 3.2, fz + 0.3);
      add(lab, boxG(0.38, 0.06, 0.2), M.lanternWarm, dx, baseY + 3.12, fz + 0.32, 0, 0, 0, false);
      const pl = new THREE.PointLight(0xffb469, 22, 18, 1.8); pl.position.set(dx, baseY + 2.9, fz + 1.0); lab.add(pl);
      pointLights.push({ light: pl, base: 24, nightOnly: true });
      // windows
      const wins = [[-10.4, 1], [-6.4, 1], [-2.6, 1], [9.4, 1]];
      for (const [ox, lit] of wins) {
        const wx = lx + 0.0 + ox + 0.0, wy = baseY + 4.15, wz = fz + 0.02;
        add(lab, boxG(2.7, 1.72, 0.14), M.darkMetal, wx, wy, wz + 0.02);
        add(lab, boxG(2.42, 1.44, 0.06), lit ? M.windowWarm : M.windowDark, wx, wy, wz + 0.1, 0, 0, 0, false);
        add(lab, boxG(0.07, 1.44, 0.08), M.darkMetal, wx, wy, wz + 0.13);
        add(lab, boxG(2.42, 0.06, 0.08), M.darkMetal, wx, wy, wz + 0.13);
        add(lab, boxG(2.95, 0.12, 0.34), M.corrBlue, wx, wy - 0.93, wz + 0.12);
      }
      // wall AC + conduit pipes
      add(lab, boxG(1.1, 0.8, 0.55), M.corrGrey, lx + 9.2, baseY + 2.2, fz + 0.3);
      add(lab, boxG(0.08, 4.4, 0.08), M.steel, lx + 12.3, baseY + 2.5, fz + 0.12);
      add(lab, boxG(0.06, 3.6, 0.06), M.hazard, lx - 11.2, baseY + 2.3, fz + 0.1);
    }
    // side wall windows (east side facing yard x = -59)
    for (const [oz, lit] of [[-2.4, 1], [1.4, 0]]) {
      add(lab, boxG(0.12, 1.72, 2.7), M.darkMetal, -59 + 0.06, baseY + 4.15, lz + oz);
      add(lab, boxG(0.06, 1.44, 2.42), lit ? M.windowCyan : M.windowDark, -58.96, baseY + 4.15, lz + oz, 0, 0, 0, false);
      add(lab, boxG(0.08, 1.44, 0.07), M.darkMetal, -58.92, baseY + 4.15, lz + oz);
    }
    // collider for lab (rect approximated by 3 circles)
    for (const cxo of [-8.5, 0, 8.5]) colliders.push({ x: lx + 1.8 + cxo, z: lz, r: 6.6, top: baseY + H + 1 });

    // --- radio tower ---
    {
      const tx = -51, tz = 14, ty = gy(tx, tz) - 0.1, th = 34, levels = 11;
      const beams = [];
      const wAt = (t) => lerp(2.1, 0.52, t);
      for (let lv = 0; lv <= levels; lv++) {
        const t = lv / levels, y = t * th, w = wAt(t);
        const corners = [[-w, -w], [w, -w], [w, w], [-w, w]];
        if (lv < levels) {
          const t2 = (lv + 1) / levels, y2 = t2 * th, w2 = wAt(t2);
          const corners2 = [[-w2, -w2], [w2, -w2], [w2, w2], [-w2, w2]];
          const col = lv % 2 === 0 ? '#b23a2a' : '#d9dcdc';
          for (let k = 0; k < 4; k++) {
            beams.push({ a: [corners[k][0], y, corners[k][1]], b: [corners2[k][0], y2, corners2[k][1]], t: 0.13, c: col });
            const n = (k + 1) % 4;
            beams.push({ a: [corners[k][0], y, corners[k][1]], b: [corners2[n][0], y2, corners2[n][1]], t: 0.055, c: col });
            beams.push({ a: [corners[n][0], y, corners[n][1]], b: [corners2[k][0], y2, corners2[k][1]], t: 0.055, c: col });
          }
          // horizontal ring at top of segment
          if (lv % 2 === 0) for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; beams.push({ a: [corners2[k][0], y2, corners2[k][1]], b: [corners2[n][0], y2, corners2[n][1]], t: 0.075, c: col }); }
        }
      }
      // top platform + antennas
      const topY = th;
      for (const [ox, oz] of [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]]) beams.push({ a: [ox, topY, oz], b: [ox * 1.05, topY + 2.4, oz * 1.05], t: 0.07, c: '#d9dcdc' });
      beams.push({ a: [-1.0, topY, -1.0], b: [1.0, topY, -1.0], t: 0.08, c: '#d9dcdc' });
      beams.push({ a: [1.0, topY, -1.0], b: [1.0, topY, 1.0], t: 0.08, c: '#d9dcdc' });
      beams.push({ a: [1.0, topY, 1.0], b: [-1.0, topY, 1.0], t: 0.08, c: '#d9dcdc' });
      beams.push({ a: [-1.0, topY, 1.0], b: [-1.0, topY, -1.0], t: 0.08, c: '#d9dcdc' });
      // mast
      beams.push({ a: [0, topY, 0], b: [0, topY + 7.5, 0], t: 0.12, c: '#d9dcdc' });
      beams.push({ a: [-0.8, topY + 5.2, 0], b: [0.8, topY + 5.2, 0], t: 0.06, c: '#d9dcdc' });
      beams.push({ a: [0, topY + 5.2, -0.8], b: [0, topY + 5.2, 0.8], t: 0.06, c: '#d9dcdc' });
      const tower = mergedBeamMesh(beams, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.55 }));
      tower.position.set(tx, ty, tz); S.add(tower);
      // concrete base
      add(S, boxG(6.2, 0.7, 6.2), M.concreteDark, tx, ty + 0.3, tz);
      // dishes + panel antennas
      for (const [dx, dy, dz, ry] of [[-1.0, 22, 0.6, -1.2], [1.0, 18.5, 0.5, 1.2], [0.6, 25.2, -1.0, 0.2]]) {
        const dish = add(S, new THREE.SphereGeometry(0.95, 16, 8, 0, Math.PI * 2, 0, 1.0), new THREE.MeshStandardMaterial({ color: 0xcfd4d6, metalness: 0.4, roughness: 0.45, side: THREE.DoubleSide }), tx + dx, ty + dy, tz + dz);
        dish.rotation.set(Math.PI / 2, 0, ry);
      }
      for (let k = 0; k < 3; k++) {
        const a = k * Math.PI * 2 / 3 + 0.5;
        add(S, boxG(0.34, 2.3, 0.14), M.corrWhite, tx + Math.cos(a) * 0.8, ty + 31.5, tz + Math.sin(a) * 0.8, 0, -a, 0);
      }
      // blinking aviation beacon
      const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff3b24, emissive: 0xff2a12, emissiveIntensity: 3.5, roughness: 0.3 });
      add(S, new THREE.SphereGeometry(0.22, 12, 8), beaconMat, tx, ty + th + 7.9, tz, 0, 0, 0, false);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: 0xff3a22, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      glow.scale.setScalar(5.5); glow.position.set(tx, ty + th + 7.9, tz); S.add(glow);
      blinkers.push({ mat: beaconMat, sprite: glow, speed: 2.1, phase: 0, base: 3.5 });
      colliders.push({ x: tx, z: tz, r: 3.7, top: ty + 40 });
    }

    // --- solar field ---
    {
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 5; col++) {
          const px = -26 + col * 6.2, pz = 29 + row * 9.5 + (row ? 1.2 : 0), py = gy(px, pz) + 1.45;
          const panel = new THREE.Group(); panel.position.set(px, py, pz); panel.rotation.x = 0.52; S.add(panel);
          add(panel, boxG(4.6, 0.09, 2.5), M.solar, 0, 0, 0);
          add(panel, boxG(4.75, 0.05, 2.65), M.steel, 0, -0.06, 0);
          // legs
          const g0 = gy(px, pz);
          for (const [ox, oz] of [[-1.8, -0.9], [1.8, -0.9], [-1.8, 0.9], [1.8, 0.9]]) {
            const topY = py + Math.sin(0.52) * oz + 0.1, botY = gy(px + ox, pz + oz) + 0.1;
            add(S, new THREE.CylinderGeometry(0.055, 0.055, topY - botY, 6), M.steel, px + ox, (topY + botY) / 2, pz + oz - Math.cos(0.52) * 0.0 * oz);
          }
          colliders.push({ x: px, z: pz, r: 1.9, top: py + 2 });
        }
      }
    }

    // --- shipping containers & crates ---
    {
      const cont = (x, z, ry, len, mat) => {
        const g = new THREE.Group(); g.position.set(x, gy(x, z), z); g.rotation.y = ry; S.add(g);
        add(g, boxG(2.5, 2.6, len), mat, 0, 1.3, 0);
        for (const zz of [-len / 2 + 0.03, len / 2 - 0.03]) {
          add(g, boxG(2.56, 2.66, 0.1), M.darkMetal, 0, 1.3, zz);
          for (const xx of [-0.62, -0.22, 0.22, 0.62]) add(g, boxG(0.05, 2.3, 0.07), M.steel, xx, 1.3, zz + Math.sign(zz) * 0.07);
        }
        for (const xx of [-1.25, 1.25]) for (const zz of [-len / 2, len / 2]) add(g, boxG(0.12, 2.62, 0.12), M.darkMetal, xx, 1.3, zz);
        for (const xx of [-1.0, 0, 1.0]) for (const zz of [-len / 2 + 0.2, len / 2 - 0.2]) add(g, boxG(0.14, 0.12, 0.2), M.darkMetal, xx, 2.62, zz);
        return g;
      };
      cont(-99, 62, 0.18, 6.1, M.corrOrange);
      cont(-99.5, 54.2, 0.08, 6.1, M.corrTeal);
      // stacked half-height container / storage
      const g = new THREE.Group(); g.position.set(-102, gy(-102, 46), 46); g.rotation.y = -0.25; S.add(g);
      add(g, boxG(2.3, 1.5, 4.2), M.corrGrey, 0, 0.75, 0);
      add(g, boxG(2.36, 1.56, 0.1), M.darkMetal, 0, 0.75, 2.08);
      colliders.push({ x: -98.8, z: 62, r: 2.8, top: 20 }, { x: -99.3, z: 54.2, r: 2.8, top: 20 }, { x: -102, z: 46, r: 2.2, top: 16 });
      // scattered small props around containers
      for (const [bx, bz, mat] of [[-92.5, 60, M.corrOrange], [-91.8, 58.9, M.corrTeal], [-90.8, 61.4, M.corrOrange], [-100.4, 50.2, M.corrTeal]]) {
        add(S, new THREE.CylinderGeometry(0.42, 0.42, 1.15, 14), mat, bx, gy(bx, bz) + 0.58, bz);
        add(S, new THREE.CylinderGeometry(0.44, 0.44, 0.06, 14), M.darkMetal, bx, gy(bx, bz) + 1.16, bz);
        colliders.push({ x: bx, z: bz, r: 0.6 });
      }
      // tire stack
      for (let i = 0; i < 4; i++) add(S, new THREE.TorusGeometry(0.56, 0.2, 8, 16), M.rubber, -88.5, gy(-88.5, 66) + 0.2 + i * 0.34, 66, Math.PI / 2, 0, i * 0.3);
      colliders.push({ x: -88.5, z: 66, r: 0.9 });
    }

    // --- fuel depot ---
    {
      const fx = -104.5, fz = 24, fy = gy(fx, fz);
      add(S, boxG(9.5, 0.4, 9.5), M.concreteDark, fx, fy + 0.15, fz);
      for (const ox of [-1.9, 1.9]) {
        const tank = new THREE.Group(); tank.position.set(fx + ox - 1.8, fy + 1.95, fz); S.add(tank);
        add(tank, new THREE.CylinderGeometry(1.28, 1.28, 6.2, 22), M.corrWhite, 0, 0, 0, Math.PI / 2, 0, 0);
        add(tank, new THREE.SphereGeometry(1.28, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.corrWhite, 0, 0, 3.1, Math.PI / 2, 0, 0);
        add(tank, new THREE.SphereGeometry(1.28, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.corrWhite, 0, 0, -3.1, -Math.PI / 2, 0, 0);
        add(tank, new THREE.CylinderGeometry(1.31, 1.31, 0.55, 22, 1, true), M.corrOrange, 0, 0, 0.9, Math.PI / 2, 0, 0);
        add(tank, new THREE.CylinderGeometry(0.38, 0.38, 0.2, 14), M.steel, 0, 1.32, 0.8);
        add(tank, new THREE.CylinderGeometry(0.08, 0.08, 1.2, 8), M.steel, 0, 1.75, -1.8);
      }
      // saddles
      for (const sz of [-2.0, 2.0]) for (const sx of [-3.3, -0.4]) add(S, boxG(0.3, 1.1, 0.4), M.darkMetal, fx + sx, fy + 0.8, fz + sz);
      // hazard sign + pipes
      const hs = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.65), signMat(signCanvas('易燃 · 柴油', 'DIESEL  ·  FLAMMABLE', { w: 640, h: 240, bg: '#7a2418', accent: '#ffd36b' }), 0.05));
      hs.position.set(fx - 0.2, fy + 1.25, fz + 4.8); S.add(hs);
      colliders.push({ x: fx - 1.8, z: fz, r: 3.7, top: fy + 3.4 }, { x: fx + 1.9, z: fz, r: 3.7, top: fy + 3.4 });
    }

    // --- workshop shed ---
    {
      const wx = -16, wz = 13, wy = gy(wx, wz);
      // slab
      add(S, boxG(11.5, 0.22, 8.6), M.concreteDark, wx, wy + 0.12, wz);
      // back wall + side wall
      add(S, boxG(11.2, 4.0, 0.14), M.corrGrey, wx, wy + 2.2, wz - 4.0);
      add(S, boxG(0.14, 4.0, 8.0), M.corrGrey, wx - 5.5, wy + 2.2, wz);
      // posts
      for (const [ox, oz] of [[5.4, -4.0], [5.4, 0], [5.4, 4.0], [-5.4, 4.0]]) {
        add(S, boxG(0.18, 4.3, 0.18), M.darkMetal, wx + ox, wy + 2.3, wz + oz);
        colliders.push({ x: wx + ox, z: wz + oz, r: 0.35, top: wy + 4.6 });
      }
      // roof (slanted)
      const roof = add(S, boxG(12.2, 0.16, 9.2), M.corrGrey, wx, wy + 4.55, wz + 0.3, 0.09, 0, 0);
      add(S, boxG(12.3, 0.1, 0.25), M.darkMetal, wx, wy + 4.22, wz + 4.9);
      // interior: workbench, tools, tire stacks, shelves
      add(S, boxG(4.6, 0.14, 1.0), M.wood, wx - 1.4, wy + 1.05, wz - 3.3);
      for (const ox of [-3.4, 0.6]) add(S, boxG(0.14, 1.0, 0.9), M.darkMetal, wx + ox, wy + 0.55, wz - 3.3);
      add(S, boxG(1.4, 0.85, 0.7), M.corrOrange, wx - 4.2, wy + 0.95, wz - 3.2);
      add(S, boxG(0.9, 0.45, 0.55), M.darkMetal, wx + 1.3, wy + 1.33, wz - 3.3);
      // workbench details: vise, toolbox, cans
      add(S, boxG(0.28, 0.25, 0.32), M.steel, wx - 0.1, wy + 1.24, wz - 3.25);
      add(S, boxG(0.9, 0.3, 0.35), M.corrTeal, wx - 2.4, wy + 1.26, wz - 3.3);
      add(S, new THREE.CylinderGeometry(0.11, 0.11, 0.28, 10), M.hazard, wx + 0.5, wy + 1.25, wz - 3.1);
      // shelves on back wall
      for (let k = 0; k < 3; k++) { add(S, boxG(3.2, 0.07, 0.5), M.wood, wx + 2.6, wy + 1.4 + k * 0.8, wz - 3.65); add(S, boxG(0.9, 0.45, 0.4), M.corrTeal, wx + 1.7, wy + 1.68 + k * 0.8, wz - 3.65); add(S, boxG(0.7, 0.35, 0.35), M.corrOrange, wx + 2.7, wy + 1.63 + k * 0.8, wz - 3.65); }
      // tire stacks
      for (const [ox, n] of [[3.9, 4], [4.9, 2]]) for (let i = 0; i < n; i++) add(S, new THREE.TorusGeometry(0.52, 0.2, 8, 16), M.rubber, wx + ox, wy + 0.52 + i * 0.34, wz - 2.2 + (ox > 4.5 ? 1.2 : 0), Math.PI / 2, 0, i * 0.4);
      colliders.push({ x: wx + 4.2, z: wz - 1.6, r: 1.4 });
      // hanging work lamp
      const bulb = add(S, new THREE.SphereGeometry(0.13, 10, 8), M.lanternWarm, wx - 0.5, wy + 3.45, wz - 1.8, 0, 0, 0, false);
      add(S, new THREE.CylinderGeometry(0.01, 0.01, 1.0, 4), M.darkMetal, wx - 0.5, wy + 3.95, wz - 1.8);
      add(S, new THREE.ConeGeometry(0.32, 0.25, 12, 1, true), M.darkMetal, wx - 0.5, wy + 3.58, wz - 1.8);
      const pl = new THREE.PointLight(0xffbe78, 20, 16, 1.8); pl.position.set(wx - 0.5, wy + 3.2, wz - 1.8); S.add(pl);
      pointLights.push({ light: pl, base: 22, nightOnly: true });
    }

    // --- wrecked expedition truck ---
    {
      const g = new THREE.Group(); const wx = 8, wz = 62; g.position.set(wx, gy(wx, wz), wz); g.rotation.y = 0.55; g.rotation.z = 0.03; S.add(g);
      add(g, boxG(2.2, 0.4, 6.6), M.rust, 0, 0.85, 0);
      add(g, boxG(2.2, 2.1, 2.0), M.rust, 0, 2.05, 2.0);
      add(g, boxG(2.0, 0.12, 2.1), M.rust, 0, 3.15, 2.0);
      add(g, boxG(2.1, 0.1, 1.0), M.rust, 0, 2.65, 3.4, -0.85, 0, 0);
      add(g, boxG(1.9, 1.5, 1.8), M.rust, 0, 1.9, 3.65, -0.75, 0, 0); // raised hood
      add(g, boxG(2.2, 1.9, 3.8), M.rust, 0, 2.0, -1.3);
      add(g, boxG(2.05, 1.7, 3.6), M.rust, 0, 2.15, -1.3).material = M.rust;
      // windows (holes)
      add(g, boxG(1.84, 0.75, 0.06), M.windowDark, 0, 2.45, 3.02);
      add(g, boxG(0.06, 0.75, 1.1), M.windowDark, 1.11, 2.45, 2.05);
      add(g, boxG(0.06, 0.75, 1.1), M.windowDark, -1.11, 2.45, 2.05);
      // wheels (missing one)
      for (const [ox, oz] of [[1.08, 2.1], [-1.08, 2.1], [1.08, -1.5], [-1.08, -1.5], [1.08, -2.7]]) add(g, new THREE.CylinderGeometry(0.56, 0.56, 0.36, 16), M.rubber, ox, 0.56, oz, 0, 0, Math.PI / 2);
      add(g, boxG(0.9, 0.5, 0.9), M.darkMetal, 0.3, 0.35, 2.1); // missing wheel hub/prop
      colliders.push({ x: wx, z: wz + 1.2, r: 2.2, top: gy(wx, wz) + 4 }, { x: wx, z: wz - 1.6, r: 2.2, top: gy(wx, wz) + 4 });
    }

    // --- entrance sign, flagpole, windsock, barriers ---
    {
      // sign
      const sg = new THREE.Group(); const sx = 7, sz = 99; sg.position.set(sx, gy(sx, sz), sz); sg.rotation.y = Math.atan2(START.x - sx, START.z - sz); S.add(sg);
      for (const ox of [-2.2, 2.2]) { add(sg, new THREE.CylinderGeometry(0.09, 0.11, 3.4, 8), M.rust, ox, 1.7, 0); add(sg, boxG(0.12, 0.12, 0.7), M.rust, ox, 1.2, -0.1); }
      const board = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.5), signMat(signCanvas('第七观测站', 'STATION 07 · 3150M', { w: 1024, h: 280 }), 0.18));
      board.position.set(0, 3.0, 0.12); board.rotation.x = -0.03; sg.add(board);
      add(sg, boxG(5.55, 1.65, 0.1), M.darkMetal, 0, 3.0, 0.02);
      colliders.push({ x: sx - 2.1, z: sz, r: 0.4 }, { x: sx + 2.1, z: sz, r: 0.4 });
      // flagpole
      const fx = -26, fz = 88, fy = gy(fx, fz);
      add(S, new THREE.CylinderGeometry(0.07, 0.11, 9.5, 8), M.steel, fx, fy + 4.75, fz);
      add(S, new THREE.SphereGeometry(0.14, 8, 6), M.steel, fx, fy + 9.55, fz);
      const fmat = new THREE.MeshStandardMaterial({ color: 0xd5531f, roughness: 0.85, side: THREE.DoubleSide });
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.4, 8, 3), fmat);
      flag.position.set(1.22, fy + 8.65, 0); S.add(flag);
      flags.push({ mesh: flag, base: flag.geometry.attributes.position.array.slice(), amp: 0.22, speed: 5.0, axis: 'z', length: 2.4, origin: fx, originY: fy + 8.65, originZ: fz });
      colliders.push({ x: fx, z: fz, r: 0.4 });
      // windsock
      const wsx = 1, wsz = 100, wsy = gy(wsx, wsz);
      add(S, new THREE.CylinderGeometry(0.05, 0.08, 6.4, 8), M.steel, wsx, wsy + 3.2, wsz);
      const sockMat = texMat(TX.hazard, { rx: 4, ry: 1, rough: 0.9, metal: 0 });
      const sock = new THREE.Group(); sock.position.set(wsx, wsy + 6.2, wsz); S.add(sock);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.2, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xff7a22, roughness: 0.85, side: THREE.DoubleSide }));
      cone.rotation.z = Math.PI / 2; cone.position.x = 1.1; cone.castShadow = true; sock.add(cone);
      for (const ox of [0.25, 0.95, 1.65]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.27 + ox * 0.16, 0.028, 6, 14), new THREE.MeshStandardMaterial({ color: ox === 0.95 ? 0xe9e4d6 : 0xff7a22, roughness: 0.85 }), ); ring.rotation.y = Math.PI / 2; ring.position.x = 0.15 + ox; sock.add(ring); }
      rotors.push({ obj: sock, speed: 0.25, axis: 'y', base: 0.4, wobble: 0.18, ws: true });
      colliders.push({ x: wsx, z: wsz, r: 0.35 });
      // jersey barriers at entrance
      for (const [bx, bz, ry] of [[-2, 103, 0.25], [-8.5, 104, 0.15], [14, 107, -0.3]]) {
        const b = add(S, boxG(2.3, 0.85, 0.55), M.concreteDark, bx, gy(bx, bz) + 0.42, bz, 0, ry, 0);
        add(S, boxG(2.32, 0.25, 0.57), M.hazard, bx, gy(bx, bz) + 0.68, bz, 0, ry, 0, false);
        colliders.push({ x: bx, z: bz, r: 1.3, top: gy(bx, bz) + 0.9 });
      }
      // fuel drums near start
      for (const [bx, bz, m] of [[13, 92, M.corrOrange], [14.1, 91.4, M.corrTeal], [12.2, 90.8, M.corrOrange]]) {
        add(S, new THREE.CylinderGeometry(0.42, 0.42, 1.15, 14), m, bx, gy(bx, bz) + 0.58, bz);
        add(S, new THREE.CylinderGeometry(0.44, 0.44, 0.06, 14), M.darkMetal, bx, gy(bx, bz) + 1.16, bz);
        colliders.push({ x: bx, z: bz, r: 0.6 });
      }
    }
    beacons.station = createBeacon(LANDMARKS[0], { height: 7.2, ringR: 6.5, colliderR: 0.9 });
  })();

  // ==========================================================
  //  generic landmark helpers
  // ==========================================================
  function landmarkSign(lm, dx = 0, dz = 0, faceX = null, faceZ = null, w = 5.2, h = 1.45, extraSub = null) {
    const x = lm.x + dx, z = lm.z + dz, y = gy(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z);
    const tx = faceX ?? lm.x, tz = faceZ ?? lm.z;
    g.rotation.y = Math.atan2(tx - x, tz - z);
    root.add(g);
    for (const ox of [-w * 0.42, w * 0.42]) { add(g, new THREE.CylinderGeometry(0.08, 0.1, h + 1.6, 8), M.rust, ox, (h + 1.6) / 2, -0.08); add(g, boxG(0.1, 0.1, 0.6), M.rust, ox, 0.9, -0.32); }
    const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), signMat(signCanvas(lm.name, lm.en + (extraSub ? ' · ' + extraSub : ''), { w: 1024, h: 280, accent: lm.accent }), 0.16));
    board.position.set(0, h + 0.45, 0.06); board.castShadow = true; g.add(board);
    add(g, boxG(w + 0.14, h + 0.14, 0.08), M.darkMetal, 0, h + 0.45, 0.0);
    colliders.push({ x: x - Math.cos(g.rotation.y) * w * 0.42, z: z + Math.sin(g.rotation.y) * w * 0.42, r: 0.35 }, { x: x + Math.cos(g.rotation.y) * w * 0.42, z: z - Math.sin(g.rotation.y) * w * 0.42, r: 0.35 });
    return g;
  }

  function makeYurt(x, z, ry, bandColor) {
    const y = gy(x, z) - 0.1;
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; root.add(g);
    add(g, new THREE.CylinderGeometry(3.1, 3.25, 2.35, 26), M.canvasWhite, 0, 1.17, 0);
    // decorative bands
    add(g, new THREE.CylinderGeometry(3.13, 3.13, 0.34, 26, 1, true), new THREE.MeshStandardMaterial({ color: bandColor, roughness: 0.85, side: THREE.DoubleSide }), 0, 1.75, 0);
    add(g, new THREE.CylinderGeometry(3.27, 3.27, 0.22, 26, 1, true), new THREE.MeshStandardMaterial({ color: 0x3b3a37, roughness: 0.9, side: THREE.DoubleSide }), 0, 0.32, 0);
    // roof
    add(g, new THREE.ConeGeometry(3.55, 2.0, 26), M.canvasWhite, 0, 3.3, 0);
    add(g, new THREE.ConeGeometry(3.58, 0.35, 26, 1, true), new THREE.MeshStandardMaterial({ color: bandColor, roughness: 0.85, side: THREE.DoubleSide }), 0, 2.45, 0);
    // crown
    add(g, new THREE.CylinderGeometry(0.58, 0.7, 0.34, 16), new THREE.MeshStandardMaterial({ color: 0x5c4b35, roughness: 0.8 }), 0, 4.35, 0);
    // ropes
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.5; add(g, boxG(0.035, 2.7, 0.035), M.rubber, Math.cos(a) * 3.2, 1.45, Math.sin(a) * 3.2, 0, 0, 0); }
    // door facing +Z
    add(g, boxG(1.45, 2.05, 0.22), new THREE.MeshStandardMaterial({ color: bandColor, roughness: 0.75 }), 0, 1.02, 3.12);
    add(g, boxG(1.1, 1.75, 0.12), M.wood, 0, 0.97, 3.23);
    add(g, boxG(0.06, 1.75, 0.1), M.darkMetal, 0, 0.97, 3.3);
    add(g, boxG(1.5, 0.12, 0.36), M.darkMetal, 0, 2.1, 3.18);
    // stove pipe
    add(g, new THREE.CylinderGeometry(0.1, 0.1, 1.3, 8), M.darkMetal, 1.2, 3.6, -0.6, 0.15, 0, -0.15);
    colliders.push({ x, z, r: 3.45, top: y + 4.5 });
    return g;
  }

  function makeWindTurbine(x, z, ry = 0, scale = 1) {
    const y = gy(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; root.add(g);
    const H = 48 * scale;
    add(g, new THREE.CylinderGeometry(0.55 * scale, 1.15 * scale, H, 16), new THREE.MeshStandardMaterial({ color: 0xe4e6e4, roughness: 0.55, metalness: 0.25 }), 0, H / 2, 0);
    add(g, new THREE.CylinderGeometry(1.6 * scale, 1.9 * scale, 0.5, 16), M.concreteDark, 0, 0.2, 0);
    // door
    add(g, boxG(0.9 * scale, 1.8 * scale, 0.16), M.darkMetal, 0, 1.1, 1.03 * scale);
    // nacelle
    add(g, boxG(1.5 * scale, 1.4 * scale, 4.2 * scale), new THREE.MeshStandardMaterial({ color: 0xdfe2e0, roughness: 0.5, metalness: 0.25 }), 0, H + 0.35 * scale, 0.5 * scale);
    // rotor
    const rotor = new THREE.Group(); rotor.position.set(0, H + 0.45 * scale, 2.6 * scale); g.add(rotor);
    const hub = add(rotor, new THREE.SphereGeometry(0.72 * scale, 16, 10), new THREE.MeshStandardMaterial({ color: 0xdfe2e0, roughness: 0.45, metalness: 0.3 }), 0, 0, 0.2 * scale);
    hub.scale.z = 1.5;
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe9eae8, roughness: 0.5, metalness: 0.15 });
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3;
      const b = new THREE.Group(); b.rotation.z = a; rotor.add(b);
      const blade = add(b, boxG(0.95 * scale, 19 * scale, 0.14 * scale), bladeMat, 0, 10.2 * scale, 0.1 * scale);
      blade.rotation.y = 0.28;
      // taper tip
      const tip = add(b, boxG(0.55 * scale, 2.2 * scale, 0.1 * scale), bladeMat, 0, 20.4 * scale, 0.1 * scale - 0.03 * scale);
      tip.rotation.y = 0.28;
      add(b, boxG(0.3 * scale, 0.86 * scale, 0.18 * scale), new THREE.MeshStandardMaterial({ color: 0xc23a22, roughness: 0.6 }), 0, 21.9 * scale, 0.05 * scale).rotation.y = 0.28;
    }
    rotors.push({ obj: rotor, speed: 0.5 + rng() * 0.22, axis: 'z', base: rng() * 6, wobble: 0 });
    // aviation light
    const lm = new THREE.MeshStandardMaterial({ color: 0xff4030, emissive: 0xff2a16, emissiveIntensity: 2.5, roughness: 0.4 });
    add(g, new THREE.SphereGeometry(0.22 * scale, 10, 8), lm, 0, H + 1.25 * scale, 0.0, 0, 0, 0, false);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: 0xff3a22, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sp.scale.setScalar(4.5 * scale); sp.position.set(0, H + 1.25 * scale, 0); g.add(sp);
    blinkers.push({ mat: lm, sprite: sp, speed: 1.7, phase: rng() * 5, base: 2.5 });
    colliders.push({ x, z, r: 1.7 * scale, top: y + H });
    return g;
  }

  function makeRockArch(cx, cz, span, height, ry = 0, startAngle = 0) {
    // arch of stacked deformed rocks across the canyon
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const n = 1 + 0.16 * Math.sin(vx * 5.1 + vy * 3.3) + 0.12 * Math.sin(vz * 6.2 + vx * 2.0) + 0.08 * Math.sin(vy * 9.0);
      pos.setXYZ(i, vx * n, vy * n, vz * n);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0x9a5337, roughness: 0.96, metalness: 0.0, flatShading: true });
    const inst = new THREE.InstancedMesh(geo, mat, 26);
    inst.castShadow = true; inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const baseY = gy(cx, cz) - 1.5;
    const c = new THREE.Color();
    for (let i = 0; i < 26; i++) {
      const t = i / 25;
      const a = Math.PI * (0.04 + t * 0.92);
      const x = -Math.cos(a) * span * 0.5;
      const yy = Math.sin(a) * height;
      const thick = 2.6 + Math.sin(t * Math.PI) * 2.0;
      // put along local X + rotate
      const rx = cx + x * Math.cos(ry), rz = cz - x * Math.sin(ry);
      dummy.position.set(rx, baseY + yy + (Math.sin(t * Math.PI) * 1.2), rz);
      dummy.rotation.set(rng() * 0.6, ry + rng() * 0.8, rng() * 0.6);
      dummy.scale.set(thick * 1.25, thick * (0.82 + (i < 5 || i > 20 ? 1.4 : 0.2)), thick * 1.3);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      const shade = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(t * 6.0 + 1.0));
      c.setRGB(shade, shade * (0.62 + 0.1 * Math.sin(t * 5.0)), shade * 0.5);
      inst.setColorAt(i, c);
    }
    inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    root.add(inst);
    return inst;
  }

  // ==========================================================
  //  LANDMARK 02 — MIRROR OF HEAVEN (salt lake)
  // ==========================================================
  (function buildMirror() {
    const lm = LANDMARKS[1];
    const bx = lm.x, bz = lm.z, by = gy(bx, bz);
    const toLake = new THREE.Vector2(60 - bx, 600 - bz).normalize(); // toward lake centre
    const yaw = Math.atan2(toLake.x, toLake.y);

    // viewing deck: planks platform on shore
    const deck = new THREE.Group(); deck.position.set(bx, by + 0.28, bz); deck.rotation.y = yaw; root.add(deck);
    add(deck, boxG(7.2, 0.18, 5.6), M.wood, 0, 0, 0);
    for (const [ox, oz] of [[-3.3, -2.4], [3.3, -2.4], [-3.3, 2.4], [3.3, 2.4], [0, -2.4], [0, 2.4]]) add(deck, boxG(0.2, 1.8, 0.2), M.woodPost, ox, -0.85, oz);
    // railings on sides
    for (const sx of [-3.5, 3.5]) {
      add(deck, boxG(0.12, 0.12, 5.4), M.woodPost, sx, 1.05, 0);
      add(deck, boxG(0.1, 0.1, 5.4), M.woodPost, sx, 0.6, 0);
      for (const oz of [-2.6, -1.3, 0, 1.3, 2.6]) add(deck, boxG(0.14, 1.12, 0.14), M.woodPost, sx, 0.52, oz);
    }
    // pier heading into the lake
    const pierLen = 19, segs = 8;
    for (let i = 0; i < segs; i++) {
      const z0 = 2.8 + i * (pierLen / segs) + (pierLen / segs) / 2;
      const wy = by + 0.28 - i * 0.06;
      add(deck, boxG(3.0, 0.14, pierLen / segs + 0.08), M.wood, 0, wy - by, z0);
      for (const sx of [-1.35, 1.35]) {
        const px = bx + Math.sin(yaw) * z0 + Math.cos(yaw) * sx, pz = bz + Math.cos(yaw) * z0 - Math.sin(yaw) * sx;
        const gnd = Math.min(gy(px, pz), WATER_LEVEL - 0.8);
        const topY = wy + 0.75;
        add(deck, new THREE.CylinderGeometry(0.14, 0.16, topY - gnd + 0.5, 8), M.woodPost, sx, (topY + gnd) / 2 - by, z0);
      }
      if (i % 2 === 1) for (const sx of [-1.42, 1.42]) add(deck, boxG(0.09, 0.09, pierLen / segs * 1.8), M.woodPost, sx, wy - by + 0.62, z0);
    }
    // pier end lantern posts
    const endZ = 2.8 + pierLen;
    const ex = bx + Math.sin(yaw) * endZ, ez = bz + Math.cos(yaw) * endZ;
    for (const sx of [-1.35, 1.35]) {
      const px = ex + Math.cos(yaw) * sx, pz = ez - Math.sin(yaw) * sx;
      const topY = by + 0.28 - segs * 0.06 + 2.7;
      add(deck, new THREE.CylinderGeometry(0.07, 0.09, 2.9, 8), M.woodPost, sx, topY - 1.45 - by, endZ);
      add(deck, boxG(0.3, 0.38, 0.3), M.darkMetal, sx, topY - 0.1 - by, endZ);
      add(deck, boxG(0.2, 0.26, 0.2), M.lanternWarm, sx, topY - 0.1 - by, endZ, 0, 0, 0, false);
    }
    // telescope on deck
    {
      const t = new THREE.Group(); t.position.set(2.1, 1.15, -1.0); deck.add(t);
      for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; add(t, new THREE.CylinderGeometry(0.025, 0.025, 1.25, 6), M.steel, Math.cos(a) * 0.28, -0.55, Math.sin(a) * 0.28, Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32); }
      add(t, new THREE.CylinderGeometry(0.085, 0.12, 1.2, 12), M.steel, 0, 0.35, 0.1, 1.05, 0, 0);
      add(t, new THREE.CylinderGeometry(0.11, 0.07, 0.35, 12), M.darkMetal, 0, 0.78, 0.72, 1.05, 0, 0);
    }
    // rowboat wreck on shore
    {
      const g = new THREE.Group(); g.position.set(bx - toLake.y * 4.6 - 1.6, gy(bx - toLake.y * 4.6 - 1.6, bz + toLake.x * 4.6) + 0.35, bz + toLake.x * 4.6); g.rotation.set(0.15, yaw + 1.2, 0.32); root.add(g);
      const hull = add(g, new THREE.CylinderGeometry(0.85, 0.55, 3.6, 10, 1, true, 0, Math.PI), M.wood, 0, 0, 0, Math.PI / 2, 0, 0);
      hull.material = new THREE.MeshStandardMaterial({ color: 0x8f7d63, roughness: 0.95, side: THREE.DoubleSide });
      add(g, boxG(1.2, 0.08, 0.28), M.wood, 0, 0.03, 0.4); add(g, boxG(1.2, 0.08, 0.28), M.wood, 0, -0.02, -0.7);
      colliders.push({ x: g.position.x, z: g.position.z, r: 1.6 });
    }
    // salt crystal spires along the shore
    const crystals = [[-3.4, 3.2, 1.4], [2.8, 3.8, 1.0], [-5.2, 1.4, 1.8], [4.8, 2.2, 0.8], [-1.0, 4.8, 0.7], [1.2, -4.6, 1.1], [-4.6, -3.8, 0.9]];
    for (const [ox, oz, s] of crystals) {
      const px = bx + Math.cos(yaw) * ox + Math.sin(yaw) * oz, pz = bz - Math.sin(yaw) * ox + Math.cos(yaw) * oz;
      const py = Math.max(gy(px, pz), WATER_LEVEL - 0.3);
      const c = add(root, new THREE.ConeGeometry(0.34 * s, 1.9 * s, 5, 1), new THREE.MeshStandardMaterial({ color: 0xe8eef2, roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.93, flatShading: true }), px, py + 0.8 * s, pz, (rng() - 0.5) * 0.4, rng() * 3, (rng() - 0.5) * 0.4);
    }
    landmarkSign(lm, 5.2, -2.4, bx, bz, 5.4, 1.5);
    createBeacon(lm, { height: 6.6, ringR: 5.5 });
    // discover trigger area slightly toward the water edge
  })();

  // ==========================================================
  //  LANDMARK 03 — CRIMSON CANYON
  // ==========================================================
  (function buildCanyon() {
    const lm = LANDMARKS[2];
    // natural rock arch across the canyon
    const archZ = 528, xc = canyonCenter(archZ);
    makeRockArch(xc, archZ, 92, 38, 0.18);
    // camp on the bank (beacon landmark position)
    const bx = lm.x, bz = lm.z, by = gy(bx, bz);
    // survey tripod / drill rig
    const g = new THREE.Group(); g.position.set(bx - 3.2, by, bz + 2.4); g.rotation.y = 0.5; root.add(g);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; add(g, new THREE.CylinderGeometry(0.06, 0.07, 4.4, 8), M.rust, Math.cos(a) * 0.5, 2.1, Math.sin(a) * 0.5, Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16); }
    add(g, boxG(2.4, 0.16, 2.4), M.rust, 0, 0.3, 0);
    add(g, new THREE.CylinderGeometry(0.09, 0.09, 3.2, 8), M.steel, 0, 2.1, 0);
    add(g, boxG(0.5, 0.5, 0.7), M.corrOrange, 0.2, 3.35, 0);
    colliders.push({ x: bx - 3.2, z: bz + 2.4, r: 1.4 });
    // expedition tent
    {
      const t = new THREE.Group(); t.position.set(bx + 2.6, gy(bx + 2.6, bz - 2.2), bz - 2.2); t.rotation.y = -0.4; root.add(t);
      const roofL = add(t, boxG(0.08, 2.1, 3.6), M.canvasTent, -0.85, 1.05, 0, 0, 0, 0.62);
      const roofR = add(t, boxG(0.08, 2.1, 3.6), M.canvasTent, 0.85, 1.05, 0, 0, 0, -0.62);
      add(t, boxG(1.9, 0.06, 3.6), new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 0.9, side: THREE.DoubleSide }), 0, 0.06, 0);
      add(t, new THREE.CylinderGeometry(0.035, 0.035, 2.5, 6), M.rust, 0, 1.25, 1.85);
      colliders.push({ x: t.position.x, z: t.position.z, r: 1.9 });
    }
    // river stones / boulders around
    const rg = new THREE.IcosahedronGeometry(1, 1);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x8c4a30, roughness: 0.95, flatShading: true });
    for (let i = 0; i < 9; i++) {
      const px = bx + (rng() - 0.5) * 26, pz = bz + (rng() - 0.5) * 30;
      const py = gy(px, pz);
      if (py < WATER_LEVEL - 0.2) continue;
      const s = 0.6 + rng() * 1.8;
      add(root, rg, rockMat, px, py + s * 0.3, pz, rng(), rng() * 3, rng(), true).scale.set(s * 1.2, s * 0.8, s);
      if (s > 1.1) colliders.push({ x: px, z: pz, r: s * 0.9, top: py + s * 1.2 });
    }
    // hoodoo pillars on rim
    for (const [ox, oz, s] of [[-56, -30, 6.5], [-52, -10, 9.0], [60, 16, 7.5], [66, -22, 10.0], [-44, 60, 8.0]]) {
      const px = canyonCenter(bz + oz) + ox, pz = bz + oz, py = gy(px, pz);
      add(root, rg, rockMat, px, py + s * 1.2, pz, 0, rng() * 3, 0.06, true).scale.set(s * 0.55, s * 1.9, s * 0.55);
      add(root, rg, rockMat, px + 0.3, py + s * 2.55, pz, 0, 0, 0.08, true).scale.set(s * 0.8, s * 0.7, s * 0.8);
    }
    // ancient-looking cairn + prayer ribbons near beacon
    for (let i = 0; i < 5; i++) { const s = 1.3 - i * 0.2; add(root, rg, new THREE.MeshStandardMaterial({ color: 0x7a5a48, roughness: 0.95, flatShading: true }), bx + 3.8 + (rng() - 0.5) * 0.2, by + 0.2 + i * 0.42, bz + 3.2, 0, rng() * 3, 0).scale.set(s, s * 0.42, s); }
    landmarkSign(lm, 1.8, 5.4, canyonCenter(bz + 60), bz + 66, 5.2, 1.45);
    createBeacon(lm, { height: 6.4, ringR: 5.2 });
  })();

  // ==========================================================
  //  LANDMARK 04 — FROSTSPIRE PASS (snow)
  // ==========================================================
  (function buildSnow() {
    const lm = LANDMARKS[3]; const bx = lm.x, bz = lm.z, by = gy(bx, bz);
    // weather station mast with anemometer
    const wx = bx - 5, wz = bz + 4, wy = gy(wx, wz);
    const sg = new THREE.Group(); sg.position.set(wx, wy, wz); root.add(sg);
    const beams = [];
    for (const [ox, oz] of [[-0.55, -0.55], [0.55, -0.55], [0.55, 0.55], [-0.55, 0.55]]) beams.push({ a: [ox, 0, oz], b: [ox * 0.35, 8.4, oz * 0.35], t: 0.07, c: '#8f4b2c' });
    for (let k = 0; k < 4; k++) { const y = 1.7 + k * 1.9, w = lerp(0.55, 0.2, k / 4); const cs = [[-w, -w], [w, -w], [w, w], [-w, w]]; for (let i = 0; i < 4; i++) { const n = (i + 1) % 4; beams.push({ a: [cs[i][0], y, cs[i][1]], b: [cs[n][0], y + 1.9, cs[n][1]], t: 0.035, c: '#7d6a5c' }); beams.push({ a: [cs[n][0], y, cs[n][1]], b: [cs[i][0], y, cs[i][1]], t: 0.03, c: '#7d6a5c' }); } }
    beams.push({ a: [0, 8.2, 0], b: [0, 10.2, 0], t: 0.07, c: '#c8ccd0' });
    sg.add(mergedBeamMesh(beams, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.65 })));
    add(sg, boxG(1.0, 1.2, 0.7), M.corrOrange, 0.9, 0.9, 0.3, 0, 0.4, 0);
    add(sg, boxG(0.7, 0.8, 0.4), M.corrGrey, -0.8, 0.6, 0.5);
    // anemometer (spins)
    const anemo = new THREE.Group(); anemo.position.set(0, 10.5, 0); sg.add(anemo);
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; add(anemo, new THREE.CylinderGeometry(0.015, 0.015, 0.62, 5), M.steel, Math.cos(a) * 0.31, 0, Math.sin(a) * 0.31, 0, -a, Math.PI / 2); add(anemo, new THREE.SphereGeometry(0.09, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.darkMetal, Math.cos(a) * 0.62, 0.02, Math.sin(a) * 0.62, Math.PI, 0, 0); }
    spinners.push({ obj: anemo, speed: 4.0 });
    // wind vane
    add(sg, boxG(0.8, 0.04, 0.04), M.darkMetal, 0, 9.6, 0.35);
    add(sg, boxG(0.28, 0.2, 0.03), M.hazard, 0, 9.6, 0.8);
    add(sg, new THREE.SphereGeometry(0.09, 8, 6), M.darkMetal, 0, 9.6, -0.1);
    colliders.push({ x: wx, z: wz, r: 1.0 });

    // emergency shelter hut
    const hx = bx + 4.4, hz = bz - 3.2, hy = gy(hx, hz);
    const h = new THREE.Group(); h.position.set(hx, hy, hz); h.rotation.y = -0.5; root.add(h);
    add(h, boxG(4.2, 2.5, 3.0), M.corrOrange, 0, 1.25, 0);
    add(h, boxG(4.6, 0.18, 3.4), M.corrGrey, 0, 2.62, 0, 0.06, 0, 0);
    add(h, boxG(4.3, 0.3, 3.5), new THREE.MeshStandardMaterial({ color: 0xdfe7f0, roughness: 0.85 }), 0, 2.85, 0, 0.06, 0, 0); // snow on roof
    add(h, boxG(1.05, 2.0, 0.12), M.darkMetal, 0.7, 1.0, 1.52);
    add(h, boxG(0.86, 1.8, 0.08), M.wood, 0.7, 0.98, 1.6);
    add(h, boxG(0.08, 0.26, 0.1), M.steel, 0.38, 1.0, 1.66);
    add(h, boxG(0.9, 0.7, 0.1), M.windowWarm, -1.05, 1.5, 1.52, 0, 0, 0, false);
    add(h, boxG(1.08, 0.88, 0.14), M.darkMetal, -1.05, 1.5, 1.48);
    add(h, new THREE.CylinderGeometry(0.12, 0.12, 1.4, 8), M.rust, -1.3, 3.15, -0.5);
    colliders.push({ x: hx, z: hz, r: 2.7, top: hy + 3 });
    // prayer flag lines radiating from hut to poles
    const flagCols = [0xd94b35, 0xe8b53a, 0x3f7fbf, 0x3f9c62, 0xe9e4d8];
    const lines = [[hx - 1.9, hy + 2.6, hz - 0.4, bx - 7.5, bz - 6.5], [hx + 2.2, hy + 2.6, hz - 0.8, bx + 8.5, bz - 8.5], [hx - 0.2, hy + 2.9, hz - 1.3, bx - 2.5, bz - 10.5]];
    for (const [x0, y0, z0, x1, z1] of lines) {
      const y1 = gy(x1, z1) + 3.2;
      add(root, new THREE.CylinderGeometry(0.045, 0.06, 3.4, 6), M.rust, x1, gy(x1, z1) + 1.7, z1);
      const n = 13;
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const px = lerp(x0, x1, t), py = lerp(y0, y1, t) - Math.sin(t * Math.PI) * 0.55, pz = lerp(z0, z1, t);
        const fm = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.5), new THREE.MeshStandardMaterial({ color: flagCols[i % 5], roughness: 0.85, side: THREE.DoubleSide }));
        fm.position.set(px, py - 0.25, pz); fm.rotation.y = Math.atan2(x1 - x0, z1 - z0);
        root.add(fm);
        flags.push({ mesh: fm, base: fm.geometry.attributes.position.array.slice(), amp: 0.05, speed: 6.0 + rng() * 3, axis: 'z', length: 1, simple: true, phase: rng() * 6 });
      }
    }
    landmarkSign(lm, -1.5, -6.4, bx, bz, 5.2, 1.45, '4280M');
    createBeacon(lm, { height: 6.4, ringR: 5.2 });
    // orange marker poles along the last stretch
    for (let i = 0; i < 6; i++) {
      const pz = bz + 12 + i * 10, px = canyonCenter ? (-565 + Math.sin(i * 1.3) * 5 + i * 2) : bx, py = gy(px, pz);
      add(root, new THREE.CylinderGeometry(0.035, 0.045, 1.9, 6), M.hazard, px, py + 0.9, pz, 0, 0, 0.05);
    }
  })();

  // ==========================================================
  //  LANDMARK 05 — WINDWHISPER STEPPE
  // ==========================================================
  (function buildSteppe() {
    const lm = LANDMARKS[4]; const bx = lm.x, bz = lm.z;
    makeYurt(bx - 13, bz + 4, 0.7, 0x2f6d8a);
    makeYurt(bx - 8, bz + 15, -0.4, 0xb6452c);
    makeYurt(bx - 21, bz - 7, 1.5, 0xc6992f);
    // wind turbines
    makeWindTurbine(566, -330, 0.6, 1.0);
    makeWindTurbine(655, -404, 0.4, 1.12);
    makeWindTurbine(598, -520, 0.9, 0.95);
    makeWindTurbine(746, -290, 0.3, 1.05);
    // hitching post & drying racks
    const px = bx + 6, pz = bz - 8, py = gy(px, pz);
    add(root, new THREE.CylinderGeometry(0.08, 0.1, 1.5, 6), M.woodPost, px, py + 0.75, pz);
    add(root, new THREE.CylinderGeometry(0.08, 0.1, 1.5, 6), M.woodPost, px + 2.2, gy(px + 2.2, pz + 0.4) + 0.75, pz + 0.4);
    add(root, new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6), M.woodPost, px + 1.1, py + 1.3, pz + 0.2, Math.PI / 2, 0, Math.PI / 2 - 0.19);
    landmarkSign(lm, 4.4, 7.4, bx - 10, bz + 22, 5.4, 1.5);
    createBeacon(lm, { height: 6.4, ringR: 5.2 });
  })();

  // ==========================================================
  //  LANDMARK 06 — BLACK GOBI (lost convoy)
  // ==========================================================
  (function buildGobi() {
    const lm = LANDMARKS[5]; const bx = lm.x, bz = lm.z, by = gy(bx, bz);
    const rustMat = M.rust;
    // rusted fuel tanker
    {
      const g = new THREE.Group(); const x = bx - 3.5, z = bz + 1.5; g.position.set(x, gy(x, z), z); g.rotation.y = 0.62; root.add(g);
      add(g, boxG(2.3, 0.45, 7.0), rustMat, 0, 0.9, 0);
      // tank
      add(g, new THREE.CylinderGeometry(1.25, 1.25, 4.6, 20), rustMat, 0, 2.2, -1.0, Math.PI / 2, 0, 0);
      add(g, new THREE.SphereGeometry(1.25, 18, 10), rustMat, 0, 2.2, 1.3).scale.set(1, 1, 0.5);
      add(g, new THREE.SphereGeometry(1.25, 18, 10), rustMat, 0, 2.2, -3.3).scale.set(1, 1, 0.5);
      // cab
      add(g, boxG(2.2, 1.9, 1.9), rustMat, 0, 2.0, 2.9);
      add(g, boxG(2.1, 0.95, 0.08), M.windowDark, 0, 2.5, 3.86);
      add(g, boxG(0.08, 0.95, 1.2), M.windowDark, 1.11, 2.5, 2.9);
      add(g, boxG(0.08, 0.95, 1.2), M.windowDark, -1.11, 2.5, 2.9);
      add(g, boxG(2.0, 0.9, 0.9), rustMat, 0, 1.6, 4.05, 0.25, 0, 0);
      // wheels
      for (const [ox, oz] of [[1.1, 2.6], [-1.1, 2.6], [1.1, -1.2], [-1.1, -1.2], [1.1, -2.5], [-1.1, -2.5]]) add(g, new THREE.CylinderGeometry(0.62, 0.62, 0.42, 16), M.rubber, ox, 0.6, oz, 0, 0, Math.PI / 2);
      // ladder + rail
      add(g, boxG(0.06, 2.2, 0.06), rustMat, 1.3, 2.2, 0.6); add(g, boxG(0.06, 2.2, 0.06), rustMat, 1.3, 2.2, 0.2);
      for (let i = 0; i < 4; i++) add(g, boxG(0.06, 0.04, 0.42), rustMat, 1.3, 1.4 + i * 0.5, 0.4);
      const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
      colliders.push({ x: x - s * 1.5, z: z - c * 1.5, r: 2.5, top: gy(x, z) + 3.8 }, { x: x + s * 2.4, z: z + c * 2.4, r: 2.4, top: gy(x, z) + 3.8 });
    }
    // second wreck: pickup half buried
    {
      const x = bx + 7.5, z = bz - 6.5, y = gy(x, z);
      const g = new THREE.Group(); g.position.set(x, y - 0.25, z); g.rotation.set(0.08, 1.9, 0.13); root.add(g);
      add(g, boxG(2.0, 0.7, 4.6), rustMat, 0, 0.95, 0);
      add(g, boxG(1.85, 0.85, 1.7), rustMat, 0, 1.65, 0.35);
      add(g, boxG(1.65, 0.6, 0.06), M.windowDark, 0, 1.75, 1.22);
      add(g, boxG(1.8, 0.5, 1.8), rustMat, 0, 1.35, -1.4);
      for (const [ox, oz] of [[1.0, 1.4], [-1.0, 1.4], [1.0, -1.4], [-1.0, -1.4]]) add(g, new THREE.CylinderGeometry(0.48, 0.48, 0.34, 14), M.rubber, ox, 0.5, oz, 0, 0, Math.PI / 2);
      colliders.push({ x, z, r: 2.3, top: y + 2.2 });
    }
    // half-buried crates & tires
    for (const [ox, oz, ry, s] of [[-7, 5, 0.4, 1.2], [-8.4, 3.8, 1.1, 1.0], [4, 8, -0.5, 1.4], [2.5, 9.2, 0.2, 0.9]]) {
      const x = bx + ox, z = bz + oz;
      const b = add(root, boxG(1.2 * s, 0.7 * s, 0.8 * s), M.corrGrey, x, gy(x, z) + 0.2, z, 0, ry, 0.15);
      b.material = M.corrGrey;
    }
    // bone-like rib arcs (whale / leviathan remains) half buried
    {
      const mat = new THREE.MeshStandardMaterial({ color: 0xd9d0bd, roughness: 0.85 });
      const g = new THREE.Group(); const x = bx + 16, z = bz + 9; g.position.set(x, gy(x, z), z); g.rotation.y = -0.5; root.add(g);
      for (let i = 0; i < 7; i++) {
        const r = 2.6 - Math.abs(i - 3) * 0.32;
        const arc = add(g, new THREE.TorusGeometry(r, 0.11, 6, 16, Math.PI), mat, i * 1.35 - 4.2, 0.1, 0, 0, Math.PI / 2, 0);
        arc.scale.set(1, 1.35, 1); arc.rotation.z = 0.06;
      }
      add(g, new THREE.CylinderGeometry(0.16, 0.1, 9.5, 8), mat, 0.5, 0.25, 0.5, 0, 0.2, Math.PI / 2);
      colliders.push({ x, z, r: 3.2 });
    }
    landmarkSign(lm, 5.2, 1.8, bx - 30, bz + 4, 5.2, 1.45);
    createBeacon(lm, { height: 6.4, ringR: 5.2 });
  })();

  // ==========================================================
  //  NATURE SCATTER
  // ==========================================================
  // road grid for exclusion
  const roadGrid = new Map();
  const gk = (cx, cz) => cx * 1000 + cz;
  for (const [rx, rz, rr] of ROAD_SAMPLES) {
    const c0x = Math.floor((rx - rr - 4) / 10), c1x = Math.floor((rx + rr + 4) / 10);
    const c0z = Math.floor((rz - rr - 4) / 10), c1z = Math.floor((rz + rr + 4) / 10);
    for (let a = c0x; a <= c1x; a++) for (let b = c0z; b <= c1z; b++) roadGrid.set(gk(a, b), 1);
  }
  const nearRoad = (x, z) => roadGrid.has(gk(Math.floor(x / 10), Math.floor(z / 10)));
  const inStationPad = (x, z, m = 0) => x > -42 - 84 - m && x < -42 + 84 + m && z > 48 - 72 - m && z < 48 + 72 + m;
  const nearLandmark = (x, z, min = 20) => {
    for (const l of LANDMARKS) if (Math.hypot(x - l.x, z - l.z) < min) return true;
    return false;
  };

  // ---------- rocks ----------
  function rockGeometry(seed) {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const d = 1 + 0.2 * Math.sin(x * 3.7 + seed) + 0.14 * Math.sin(y * 5.1 + seed * 2.3) + 0.12 * Math.sin(z * 6.3 + seed * 1.7) + 0.08 * Math.sin((x + y + z) * 9.0 + seed);
      p.setXYZ(i, x * d, y * d * 0.82, z * d);
    }
    g.computeVertexNormals();
    return g;
  }
  {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0.0, flatShading: true });
    const variants = [rockGeometry(1.3), rockGeometry(4.7), rockGeometry(8.1)];
    const counts = [230, 210, 140];
    const colBase = [new THREE.Color(0x6f6a62), new THREE.Color(0x8a5c45), new THREE.Color(0x4a4642), new THREE.Color(0x9a9488)];
    for (let v = 0; v < 3; v++) {
      const inst = new THREE.InstancedMesh(variants[v], rockMat, counts[v]);
      inst.castShadow = true; inst.receiveShadow = true;
      const dummy = new THREE.Object3D(); const color = new THREE.Color();
      let placed = 0, tries = 0;
      while (placed < counts[v] && tries++ < 8000) {
        const x = rand(-900, 900), z = rand(-900, 900);
        const h = heightAt(x, z), m = masksAt(x, z);
        if (h < WATER_LEVEL - 0.2) continue;
        if (inStationPad(x, z, 8) || nearRoad(x, z) || nearLandmark(x, z, 14)) continue;
        if (m.canyonM > 0.35 && h < 6 && rng() < 0.7) continue;
        // density by biome
        let dens = 0.45 + m.mm * 0.4 + m.gb * 0.3 + m.canyonZone * 0.2 - m.gm * 0.22 - m.lakeM * 0.8;
        if (v === 2) dens += m.gb * 0.35 + m.mm * 0.25; // slabs in gobi & mountains
        if (rng() > dens) continue;
        const s = v === 0 ? 1.0 + rng() * 2.6 : v === 1 ? 0.45 + rng() * 1.15 : 0.7 + rng() * 1.6;
        const heightS = v === 2 ? s * 0.5 : s * (0.75 + rng() * 0.35);
        dummy.position.set(x, h + heightS * 0.28, z);
        dummy.rotation.set(rng() * 0.5, rng() * 6.28, rng() * 0.5);
        dummy.scale.set(s * (0.85 + rng() * 0.35), heightS, s * (0.85 + rng() * 0.35));
        dummy.updateMatrix(); inst.setMatrixAt(placed, dummy.matrix);
        // colour by biome
        let base = colBase[0];
        if (m.canyonZone > 0.35 || (m.lakeE > 1.0 && m.lakeE < 1.5)) base = colBase[1];
        else if (m.gb > 0.35) base = colBase[2];
        else if (masksAt(x, z).mm > 0.25) base = colBase[3];
        if (masksAt(x, z).gm > 0.4) base = new THREE.Color(0x77756a);
        const snow = snowAt(x, z);
        color.copy(base).multiplyScalar(0.82 + rng() * 0.36);
        if (snow > 0.4) color.lerp(new THREE.Color(0xdde6f0), (snow - 0.4) * 0.85);
        inst.setColorAt(placed, color);
        if (s > 1.9 && placed % 3 === 0 && !m.lakeM) colliders.push({ x, z, r: s * 0.72, top: h + heightS * 1.2 });
        placed++;
      }
      inst.count = placed;
      inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      root.add(inst);
    }
  }

  // ---------- trees ----------
  function buildTreeGeo(kind) {
    const geos = [];
    if (kind === 'pine') {
      geos.push(colorize(new THREE.CylinderGeometry(0.16, 0.28, 2.6, 7).translate(0, 1.3, 0), '#4b3727'));
      const tiers = [[1.75, 2.7, 3.2, '#2c4a33'], [1.4, 2.5, 4.5, '#30523a'], [1.05, 2.2, 5.7, '#34583c']];
      for (const [r, h, y, c] of tiers) {
        geos.push(colorize(new THREE.ConeGeometry(r, h, 9).translate(0, y, 0), c));
        geos.push(colorize(new THREE.ConeGeometry(r * 0.62, h * 0.56, 9).translate(0, y + h * 0.34, 0), '#dfe8f1'));
      }
    } else if (kind === 'dead') {
      geos.push(colorize(new THREE.CylinderGeometry(0.09, 0.25, 2.7, 6).translate(0, 1.35, 0), '#5d5146'));
      const br = [[0.55, 2.0, 0.1, 0.9, 0.6], [-0.5, 1.7, -0.2, -0.8, 0.5], [0.15, 2.5, 0.45, 0.4, 0.9], [-0.2, 2.2, 0.5, -0.5, 0.75], [0.1, 1.5, -0.5, 0.7, 0.55]];
      for (const [bx, by, bz, dx, dz] of br) {
        const g = new THREE.CylinderGeometry(0.025, 0.07, 1.8, 5);
        const dir = new THREE.Vector3(dx, 0.9, dz).normalize();
        g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(bx * 0.5, by, bz * 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), new THREE.Vector3(1, 1, 1)));
        geos.push(colorize(g, '#695c50'));
      }
    } else {
      geos.push(colorize(new THREE.CylinderGeometry(0.11, 0.19, 2.4, 7).translate(0, 1.2, 0), '#5a4a36'));
      geos.push(colorize(new THREE.SphereGeometry(1.15, 8, 7).scale(0.95, 2.35, 0.95).translate(0, 4.2, 0), '#5f7433'));
      geos.push(colorize(new THREE.SphereGeometry(0.8, 8, 6).scale(1, 1.6, 1).translate(0.5, 3.1, 0.3), '#6c803c'));
    }
    return mergeGeometries(geos, false);
  }
  {
    const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0 });
    const specs = [
      { kind: 'pine', count: 190, where: (x, z, m, h) => (m.mm > 0.2 && m.passM < 0.5 && snowAt(x, z) < 0.72 && h < 118) ? 0.9 : (m.gm > 0.35 && m.gm < 0.75 && h < 40 && rng() < 0.03 ? 0.1 : 0) },
      { kind: 'dead', count: 70, where: (x, z, m, h) => (m.gb > 0.25 || (m.gm > 0.3 && m.gm < 0.6) || (m.mm > 0.15 && snowAt(x, z) < 0.5)) ? 0.55 : 0.07 },
      { kind: 'poplar', count: 100, where: (x, z, m, h) => (m.gm > 0.38 && m.gb < 0.35) ? 0.9 : 0 },
    ];
    for (const sp of specs) {
      const geo = buildTreeGeo(sp.kind);
      const inst = new THREE.InstancedMesh(geo, treeMat, sp.count);
      inst.castShadow = true; inst.receiveShadow = true;
      const dummy = new THREE.Object3D(); const color = new THREE.Color();
      let placed = 0, tries = 0;
      while (placed < sp.count && tries++ < 14000) {
        const x = rand(-880, 880), z = rand(-880, 880);
        const h = heightAt(x, z), m = masksAt(x, z);
        if (h < WATER_LEVEL + 0.3) continue;
        if (inStationPad(x, z, 10) || nearRoad(x, z) || nearLandmark(x, z, 26)) continue;
        if (m.canyonM > 0.2 || m.lakeM > 0.05) continue;
        const w = sp.where(x, z, m, h);
        if (rng() > w) continue;
        const s = (sp.kind === 'pine' ? 0.75 : sp.kind === 'poplar' ? 0.8 : 0.7) + rng() * 0.6;
        dummy.position.set(x, h - 0.1, z); dummy.rotation.set((rng() - 0.5) * 0.08, rng() * 6.28, (rng() - 0.5) * 0.08); dummy.scale.set(s, s * (0.9 + rng() * 0.25), s);
        dummy.updateMatrix(); inst.setMatrixAt(placed, dummy.matrix);
        color.setRGB(1, 1, 1).multiplyScalar(0.82 + rng() * 0.3);
        if (sp.kind === 'poplar') color.setRGB(0.9 + rng() * 0.2, 0.92 + rng() * 0.16, 0.85 + rng() * 0.2);
        inst.setColorAt(placed, color);
        placed++;
      }
      inst.count = placed;
      inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      root.add(inst);
    }
  }

  // ---------- bushes ----------
  {
    const g = new THREE.IcosahedronGeometry(0.75, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const d = 1 + 0.25 * Math.sin(p.getX(i) * 7 + p.getZ(i) * 5 + p.getY(i) * 9); p.setXYZ(i, p.getX(i) * d, p.getY(i) * d * 0.7, p.getZ(i) * d); }
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
    const inst = new THREE.InstancedMesh(g, mat, 520);
    inst.castShadow = true; inst.receiveShadow = true;
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    let placed = 0, tries = 0;
    const cA = new THREE.Color(0x66703f), cB = new THREE.Color(0x8a7a45), cC = new THREE.Color(0x4d5a35), cD = new THREE.Color(0x7b6a4c);
    while (placed < 520 && tries++ < 14000) {
      const x = rand(-880, 880), z = rand(-880, 880); const h = heightAt(x, z), m = masksAt(x, z);
      if (h < WATER_LEVEL + 0.25 || inStationPad(x, z, 4) || nearRoad(x, z) || nearLandmark(x, z, 16)) continue;
      if (m.canyonM > 0.2 || m.lakeM > 0.05 || snowAt(x, z) > 0.45) continue;
      const w = 0.2 + m.gm * 0.75 + m.gb * 0.35 + m.mm * 0.1;
      if (rng() > w) continue;
      const s = 0.55 + rng() * 1.15;
      dummy.position.set(x, h + s * 0.35, z); dummy.rotation.set(0, rng() * 6.28, 0); dummy.scale.set(s * (0.8 + rng() * 0.6), s * (0.65 + rng() * 0.4), s * (0.8 + rng() * 0.6));
      dummy.updateMatrix(); inst.setMatrixAt(placed, dummy.matrix);
      if (m.gm > 0.4) col.copy(rng() < 0.6 ? cC : cA); else if (m.gb > 0.35) col.copy(rng() < 0.5 ? cB : cD); else col.copy(rng() < 0.5 ? cA : cD);
      col.multiplyScalar(0.82 + rng() * 0.32);
      inst.setColorAt(placed, col); placed++;
    }
    inst.count = placed; inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    root.add(inst);
  }

  // ---------- grass (wind animated) ----------
  let grassMat;
  {
    const g1 = new THREE.PlaneGeometry(0.95, 0.95).translate(0, 0.475, 0);
    const g2 = g1.clone().rotateY(Math.PI / 2);
    const geo = mergeGeometries([g1, g2], false);
    const gt = new THREE.CanvasTexture(TX.grass); gt.colorSpace = SRGB; gt.anisotropy = 4;
    grassMat = new THREE.MeshLambertMaterial({ map: gt, alphaTest: 0.36, side: THREE.DoubleSide, transparent: false, color: 0xffffff });
    const uTime = { value: 0 }, uWind = { value: 0.5 };
    grassMat.userData = { uTime, uWind };
    grassMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime; sh.uniforms.uWind = uWind;
      sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.33 + instanceMatrix[3].z * 0.29;
          float hh = clamp(position.y / 0.95, 0.0, 1.0);
          float sway = sin(uTime * 1.7 + ph) * 0.65 + sin(uTime * 2.9 + ph * 1.7) * 0.35;
          transformed.x += sway * hh * hh * (0.12 + uWind * 0.24);
          transformed.z += cos(uTime * 1.3 + ph * 0.8) * hh * hh * (0.05 + uWind * 0.1);
        #endif`);
      // grass planes are vertical cards: fake an upward normal so the blades catch sunlight
      sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = normalize(vec3(0.22, 0.95, 0.12));');
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize((viewMatrix * vec4(0.22, 0.95, 0.12, 0.0)).xyz);');
    };
    grassMat.customProgramCacheKey = () => 'nml-grass-v2';
    const N_GRASS = 30000;
    const inst = new THREE.InstancedMesh(geo, grassMat, N_GRASS);
    inst.receiveShadow = true; inst.castShadow = false; inst.frustumCulled = false;
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    let placed = 0, tries = 0;
    const gc1 = new THREE.Color(0xffffff), gc2 = new THREE.Color(0xc2bb84), gc3 = new THREE.Color(0x8ca86c);
    while (placed < N_GRASS && tries++ < 120000) {
      // clustered sampling in steppe + around station fringe
      const ang = rng() * Math.PI * 2, rad = Math.sqrt(rng()) * 520;
      const x = 490 + Math.cos(ang) * rad, z = -410 + Math.sin(ang) * rad * 0.95;
      if (Math.abs(x) > 930 || Math.abs(z) > 930) continue;
      const m = masksAt(x, z);
      if (m.gm < 0.34) continue;
      const h = heightAt(x, z);
      if (h < WATER_LEVEL + 0.4) continue;
      if (inStationPad(x, z, 2) || nearRoad(x, z) || nearLandmark(x, z, 15)) continue;
      if (slopeAt(x, z) > 0.55) continue;
      const s = 0.6 + rng() * 0.55;
      dummy.position.set(x, h - 0.03, z); dummy.rotation.set(0, rng() * 6.28, 0); dummy.scale.set(s, s * (0.8 + rng() * 0.5), s);
      dummy.updateMatrix(); inst.setMatrixAt(placed, dummy.matrix);
      const dry = clamp(0.5 + Math.sin(x * 0.012 + z * 0.008) * 0.35 + (rng() - 0.5) * 0.5, 0, 1);
      col.copy(gc3).lerp(gc2, dry).multiplyScalar(0.85 + rng() * 0.3);
      inst.setColorAt(placed, col); placed++;
    }
    inst.count = placed; inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    root.add(inst);
    grassMat.userData.count = placed;
  }
  function slopeAt(x, z) { const e = 2.2; return Math.hypot((heightAt(x + e, z) - heightAt(x - e, z)) / (4.4), (heightAt(x, z + e) - heightAt(x, z - e)) / (4.4)); }

  // ---------- wildflowers near steppe camp ----------
  {
    const g = new THREE.SphereGeometry(0.07, 5, 4);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const inst = new THREE.InstancedMesh(g, mat, 1700);
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    const cols = [new THREE.Color(0xf2d24b), new THREE.Color(0xe9e4f2), new THREE.Color(0xc27ad6), new THREE.Color(0xf08a4b)];
    let placed = 0, tries = 0;
    while (placed < 1700 && tries++ < 60000) {
      const a = rng() * 6.28, r = Math.sqrt(rng()) * 130;
      const x = 478 + Math.cos(a) * r, z = -404 + Math.sin(a) * r;
      if (masksAt(x, z).gm < 0.45 || nearRoad(x, z) || nearLandmark(x, z, 13)) continue;
      const h = heightAt(x, z); if (h < WATER_LEVEL + 0.4 || slopeAt(x, z) > 0.5) continue;
      // patchy distribution
      if (Math.sin(x * 0.08 + Math.sin(z * 0.05) * 2) + Math.cos(z * 0.07) < 0.2) continue;
      dummy.position.set(x, h + 0.36 + rng() * 0.12, z); dummy.scale.setScalar(0.7 + rng() * 0.9);
      dummy.updateMatrix(); inst.setMatrixAt(placed, dummy.matrix);
      inst.setColorAt(placed, cols[Math.floor(rng() * cols.length)].clone().multiplyScalar(0.8 + rng() * 0.3)); placed++;
    }
    inst.count = placed; inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    root.add(inst);
  }

  // ---------- birds (circling silhouettes) ----------
  {
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1.8, 0.15, -0.25, 0.85, 0, 0.55], 3));
    wingGeo.setIndex([0, 1, 2]); wingGeo.computeVertexNormals();
    const bm = new THREE.MeshBasicMaterial({ color: 0x1b1c20, side: THREE.DoubleSide, fog: true });
    for (let i = 0; i < 7; i++) {
      const g = new THREE.Group();
      const L = new THREE.Mesh(wingGeo, bm); const R = new THREE.Mesh(wingGeo, bm); R.scale.x = -1; g.add(L, R);
      g.userData = { cx: pick([-30, 480, 520, -480]), cz: pick([70, 260, -420, 300]), r: 45 + rng() * 70, h: 55 + rng() * 45, sp: (0.06 + rng() * 0.05) * (rng() < 0.5 ? 1 : -1), ph: rng() * 6.28, flap: 3 + rng() * 2, L, R };
      g.scale.setScalar(1.4 + rng() * 0.9);
      root.add(g); birds.push(g);
    }
  }

  // ==========================================================
  //  UPDATE
  // ==========================================================
  let tAcc = 0;
  function update(dt, time, env, carPos, wind) {
    tAcc += dt;
    const windK = 0.35 + (wind || 0.25) * 1.3;
    // beacons
    for (const id in beacons) {
      const b = beacons[id];
      const disc = b.discovered;
      const pulse = 0.75 + 0.25 * Math.sin(tAcc * 2.4 + b.phase);
      b.beam.material.uniforms.uTime.value = tAcc;
      b.beam.material.uniforms.uOpacity.value = (disc ? 0.1 : b.baseOpacity) * pulse;
      b.ring.rotation.z += dt * (disc ? 0.12 : 0.45);
      b.ring.material.opacity = (disc ? 0.18 : 0.72) * pulse;
      b.ring2.material.opacity = (disc ? 0.04 : 0.13) * pulse;
      b.ring2.scale.setScalar(1 + 0.06 * Math.sin(tAcc * 1.3 + b.phase));
      b.orb.material.emissiveIntensity = disc ? 1.1 : (2.2 + 0.9 * pulse);
      b.glow.material.opacity = (disc ? 0.25 : 0.8) * pulse;
      b.glow.scale.setScalar((disc ? 4.5 : 8.2) * (0.9 + 0.12 * pulse));
    }
    // crates
    for (const c of crates) {
      if (c.collected) continue;
      c.crystal.rotation.y += dt * 1.6;
      c.crystal.position.y = 1.55 + Math.sin(tAcc * 2.0 + c.phase) * 0.12;
      c.beam.material.uniforms.uTime.value = tAcc;
      c.beam.material.uniforms.uOpacity.value = 0.22 + 0.1 * Math.sin(tAcc * 2.5 + c.phase);
      c.glow.material.opacity = 0.65 + 0.25 * Math.sin(tAcc * 3.0 + c.phase);
    }
    // blinkers
    for (const b of blinkers) {
      const p = Math.pow(Math.max(0, Math.sin(tAcc * b.speed + b.phase)), 2.0);
      b.mat.emissiveIntensity = 0.35 + b.base * p;
      if (b.sprite) b.sprite.material.opacity = 0.12 + 0.8 * p;
    }
    // rotors / spinners / flags
    for (const r of rotors) {
      if (r.obj) r.obj.rotation[r.axis] += dt * (r.base + r.speed * windK * 2.0);
    }
    for (const s of spinners) s.obj.rotation.y += dt * s.speed * (0.6 + windK);
    for (const f of flags) {
      const pos = f.mesh.geometry.attributes.position; const base = f.base;
      if (f.simple) {
        for (let i = 0; i < pos.count; i++) {
          const y = base[i * 3 + 1];
          pos.setZ(i, Math.sin(tAcc * f.speed + f.phase + y * 10) * 0.08);
        }
      } else {
        for (let i = 0; i < pos.count; i++) {
          const x = base[i * 3], y = base[i * 3 + 1];
          const k = clamp((x + 1.2) / 2.4, 0, 1);
          pos.setZ(i, Math.sin(x * 2.6 - tAcc * f.speed * windK + y * 1.2) * f.amp * k);
          pos.setY(i, y - k * k * 0.22 * (0.4 + 0.6 * windK) + Math.sin(x * 1.7 - tAcc * f.speed * 0.7) * 0.05 * k);
        }
      }
      pos.needsUpdate = true;
      if (pos.needsUpdate) f.mesh.geometry.computeVertexNormals();
    }
    // grass wind
    if (grassMat) { grassMat.userData.uTime.value = tAcc; grassMat.userData.uWind.value = windK; }
    // birds
    for (const b of birds) {
      const u = b.userData; u.ph += dt * u.sp;
      const x = u.cx + Math.cos(u.ph) * u.r, z = u.cz + Math.sin(u.ph) * u.r * 0.75;
      const y = Math.max(heightAt(x, z) + 18, u.h) + Math.sin(tAcc * 0.4 + u.ph * 3) * 5;
      b.position.set(x, y, z);
      b.rotation.y = -u.ph + (u.sp > 0 ? 0 : Math.PI) + Math.PI / 2 * (u.sp > 0 ? 1 : 1);
      const flap = Math.sin(tAcc * u.flap + u.ph * 4) * 0.55;
      u.L.rotation.z = 0.2 + flap; u.R.rotation.z = -0.2 - flap;
    }
    // station point lights (only at night / dim)
    for (const pl of pointLights) {
      const k = env ? clamp(1.15 - (env.brightness * 0.85) * (0.25 + 0.75 * env.daylight), 0, 1) : 0;
      pl.light.intensity = pl.base * k;
    }
  }

  function setDiscovered(id, v = true) {
    const b = beacons[id]; if (!b) return;
    b.discovered = v;
  }
  function collectCrate(idx) {
    const c = crates.find((c) => c.idx === idx); if (!c || c.collected) return false;
    c.collected = true; c.group.visible = false; return true;
  }

  return {
    root, colliders, beacons, crates, pointLights, flags, rotors,
    update, setDiscovered, collectCrate,
    debug: { grassMat },
  };
}
