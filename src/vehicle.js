// ============================================================
//  vehicle.js — expedition 4x4: procedural model + physics
// ============================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt, normalAt, surfaceAt, surfaceDef, SURF } from './worldgen.js';
import { clamp, lerp, damp, dampAngle, makeCanvas, canvasTexture } from './utils.js';

export const WHEEL_R = 0.525;
const TRACK = 1.80, WHEELBASE = 2.88;
const WHEEL_POS = [
  { name: 'FL', x: TRACK / 2, z: 1.44, front: true },
  { name: 'FR', x: -TRACK / 2, z: 1.44, front: true },
  { name: 'RL', x: TRACK / 2, z: -1.44, front: false },
  { name: 'RR', x: -TRACK / 2, z: -1.44, front: false },
];

// ---------------- materials ----------------
function makeMaterials() {
  return {
    paint: new THREE.MeshPhysicalMaterial({ color: 0xc94716, metalness: 0.45, roughness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.16 }),
    paintDark: new THREE.MeshPhysicalMaterial({ color: 0x8f3110, metalness: 0.45, roughness: 0.4, clearcoat: 0.5 }),
    cream: new THREE.MeshStandardMaterial({ color: 0xe6dcc4, metalness: 0.15, roughness: 0.55 }),
    black: new THREE.MeshStandardMaterial({ color: 0x101114, metalness: 0.25, roughness: 0.72 }),
    plastic: new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: 0.1, roughness: 0.9 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x0c0d0e, metalness: 0.0, roughness: 0.96 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8b9197, metalness: 0.92, roughness: 0.32 }),
    gunmetal: new THREE.MeshStandardMaterial({ color: 0x454a50, metalness: 0.85, roughness: 0.42 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: 0x282b2f, metalness: 0.8, roughness: 0.5 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0a1218, metalness: 0.85, roughness: 0.06, transparent: true, opacity: 0.82, clearcoat: 1.0 }),
    livery: new THREE.MeshStandardMaterial({ color: 0xf1e7cf, metalness: 0.3, roughness: 0.45 }),
    olive: new THREE.MeshStandardMaterial({ color: 0x4c5234, metalness: 0.3, roughness: 0.65 }),
    tarp: new THREE.MeshStandardMaterial({ color: 0xb7a482, metalness: 0.0, roughness: 0.95 }),
    lens: new THREE.MeshStandardMaterial({ color: 0xfff6e2, emissive: 0xffe9bd, emissiveIntensity: 0.35, roughness: 0.15, metalness: 0.1 }),
    tail: new THREE.MeshStandardMaterial({ color: 0x3a0606, emissive: 0xff1d0a, emissiveIntensity: 0.7, roughness: 0.3 }),
    amber: new THREE.MeshStandardMaterial({ color: 0x4a2603, emissive: 0xff8a1a, emissiveIntensity: 0.4, roughness: 0.35 }),
    reverse: new THREE.MeshStandardMaterial({ color: 0xdddddd, emissive: 0xffffff, emissiveIntensity: 0.0, roughness: 0.3 }),
    flame: new THREE.MeshBasicMaterial({ color: 0xffa63a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    flameCore: new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
  };
}

function sideDecalTexture() {
  const c = makeCanvas(1024, 256), ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 1024, 256);
  // cream expedition stripe with slash ends
  ctx.fillStyle = '#efe4cb';
  ctx.beginPath();
  ctx.moveTo(58, 128); ctx.lineTo(86, 104); ctx.lineTo(760, 104); ctx.lineTo(778, 128); ctx.lineTo(748, 152); ctx.lineTo(86, 152); ctx.closePath();
  ctx.fill();
  // thin secondary line
  ctx.fillStyle = 'rgba(239,228,203,0.9)';
  ctx.beginPath(); ctx.moveTo(100, 166); ctx.lineTo(698, 166); ctx.lineTo(688, 178); ctx.lineTo(100, 178); ctx.closePath(); ctx.fill();
  // big 07
  ctx.fillStyle = '#f3ead6';
  ctx.font = '700 168px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.fillText('07', 858, 124);
  // small labels above stripe
  ctx.fillStyle = '#f3ead6';
  ctx.font = '600 25px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText("NO MAN'S LAND  ·  EXPEDITION", 104, 78);
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(243,234,214,0.82)';
  ctx.fillText('4×4  ·  HIGH ALTITUDE UNIT', 104, 212);
  return canvasTexture(c, { clampEdge: true, aniso: 8 });
}

function plateTexture() {
  const c = makeCanvas(512, 128), ctx = c.getContext('2d');
  ctx.fillStyle = '#e9e4d2'; ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#1b1d20'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, 502, 118);
  ctx.fillStyle = '#1b1d20'; ctx.font = '700 84px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('无人区 · 07', 256, 66);
  return canvasTexture(c, { clampEdge: true });
}

// ---------------- wheel geometry (shared) ----------------
function buildWheelAssets() {
  // tire + tread lugs, axis along X
  const base = new THREE.TorusGeometry(0.36, 0.165, 14, 32);
  base.rotateY(Math.PI / 2);
  const parts = [base];
  const LUGS = 24;
  for (let i = 0; i < LUGS; i++) {
    const a = (i / LUGS) * Math.PI * 2;
    const g = new THREE.BoxGeometry(0.21, 0.05, 0.075);
    g.translate(0, 0.0, 0);
    // radial direction (0, cos a, sin a)
    const m = new THREE.Matrix4().makeRotationX(a);
    g.applyMatrix4(m);
    g.translate(0, Math.cos(a) * 0.525, Math.sin(a) * 0.525);
    // alternate lugs slightly offset left/right for chevron tread
    parts.push(g);
  }
  const tireGeo = mergeGeometries(parts, false);

  // rim
  const rimParts = [];
  const barrel = new THREE.CylinderGeometry(0.305, 0.305, 0.165, 28, 1, false);
  barrel.rotateZ(Math.PI / 2);
  rimParts.push(barrel);
  const lip = new THREE.TorusGeometry(0.302, 0.022, 8, 28); lip.rotateY(Math.PI / 2);
  rimParts.push(lip);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const g = new THREE.BoxGeometry(0.19, 0.065, 0.25);
    g.applyMatrix4(new THREE.Matrix4().makeRotationX(a));
    g.translate(0, Math.cos(a) * 0.15, Math.sin(a) * 0.15);
    rimParts.push(g);
  }
  const hub = new THREE.CylinderGeometry(0.085, 0.095, 0.2, 16); hub.rotateZ(Math.PI / 2);
  rimParts.push(hub);
  const rimGeo = mergeGeometries(rimParts, false);

  // beadlock ring (accent)
  const ring = new THREE.TorusGeometry(0.31, 0.03, 8, 30); ring.rotateY(Math.PI / 2);
  return { tireGeo, rimGeo, ring };
}

// ---------------- helper for boxes ----------------
function addMesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function rbox(w, h, d, r = 0.04, seg = 2) { return new RoundedBoxGeometry(w, h, d, seg, r); }
function tube(parent, mat, a, b, radius = 0.035, seg = 8) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const g = new THREE.CylinderGeometry(radius, radius, len, seg);
  const m = new THREE.Mesh(g, mat);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  m.castShadow = true;
  parent.add(m);
  return m;
}

// ============================================================
export class Vehicle {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'vehicle';
    scene.add(this.root);
    this.body = new THREE.Group(); // body pivot for dynamic squat / roll
    this.root.add(this.body);

    this.mats = makeMaterials();
    this.wheelAssets = buildWheelAssets();
    this.wheels = [];

    this._buildBody();
    this._buildWheels();
    this._buildLights();

    // ---- state ----
    this.pos = new THREE.Vector3(0, 12, 100);
    this.heading = 0;
    this.vx = 0; this.vz = 0; this.vy = 0;
    this.speedF = 0; this.lateralSlip = 0;
    this.steer = 0; this.steerInput = 0;
    this.airborne = false; this.airTime = 0;
    this.boost = 100; this.boosting = false;
    this.fuel = 100; this.hull = 100;
    this.throttle = 0; this.braking = 0; this.handbrake = false;
    this.rpmNorm = 0.15; this.gear = 1;
    this.wheelSpin = 0; this.wheelSpinRear = 0;
    this.bodyPitch = 0; this.bodyRoll = 0;
    this.bounce = 0; this.bounceVel = 0;
    this.smoothNormal = new THREE.Vector3(0, 1, 0);
    this.accelLong = 0; this.prevSpeedF = 0;
    this.impact = 0; this.landImpact = 0; this.surfaceType = SURF.ROCK;
    this.surfaceDef = surfaceDef(this.surfaceType);
    this.throttleSmoothed = 0;
    this.airPitch = 0;
    this.lastSafe = { x: 0, z: 0, heading: 0 };
    this.safeTimer = 0;
    this._tmpV = new THREE.Vector3();
    this._tmpV2 = new THREE.Vector3();
    this._groundedWheelY = [WHEEL_R, WHEEL_R, WHEEL_R, WHEEL_R];
    this.tiltImpulse = 0;
    this.colliderList = [];
    this.particleSystem = null;
    this.env = null;
    this.weather = null;
    this.events = { landed: null, hit: null };

    // particle timers
    this.dustAcc = 0; this.exhaustAcc = 0; this.sprayAcc = 0;
    this.flagTime = 0;
    this.lightK = 0;
  }

  // ----------------------------------------------------------
  _buildBody() {
    const M = this.mats, B = this.body;

    // chassis rails / skid plates
    addMesh(B, new THREE.BoxGeometry(0.12, 0.14, 4.25), M.darkSteel, 0.52, 0.5, 0);
    addMesh(B, new THREE.BoxGeometry(0.12, 0.14, 4.25), M.darkSteel, -0.52, 0.5, 0);
    const skid = addMesh(B, new THREE.BoxGeometry(1.5, 0.05, 0.95), M.steel, 0, 0.47, 1.72); skid.rotation.x = 0.28;
    addMesh(B, new THREE.BoxGeometry(1.2, 0.22, 0.35), M.gunmetal, 0, 0.52, 0); // transfer case
    addMesh(B, rbox(0.3, 0.24, 1.4, 0.04), M.darkSteel, 0.18, 0.5, 1.3); // fuel tank / armour
    // axles
    addMesh(B, new THREE.CylinderGeometry(0.06, 0.06, 1.85, 10).rotateZ(Math.PI / 2), M.darkSteel, 0, 0.53, 1.44);
    addMesh(B, new THREE.CylinderGeometry(0.06, 0.06, 1.85, 10).rotateZ(Math.PI / 2), M.darkSteel, 0, 0.53, -1.44);
    addMesh(B, new THREE.SphereGeometry(0.15, 10, 8), M.gunmetal, -0.22, 0.54, 1.44);
    addMesh(B, new THREE.SphereGeometry(0.14, 10, 8), M.gunmetal, 0.22, 0.54, -1.44);

    // lower body shell
    addMesh(B, rbox(1.84, 0.66, 4.4, 0.085, 4), M.paint, 0, 0.89, 0);
    // beltline shoulder
    addMesh(B, rbox(1.88, 0.1, 4.3, 0.04, 2), M.paint, 0, 1.205, -0.02);
    // hood
    const hood = addMesh(B, rbox(1.70, 0.11, 1.32, 0.055, 3), M.paint, 0, 1.235, 1.42);
    hood.rotation.x = -0.025;
    // hood vents
    for (let i = 0; i < 4; i++) addMesh(B, new THREE.BoxGeometry(0.52, 0.02, 0.055), M.black, 0, 1.298, 1.18 + i * 0.09);
    addMesh(B, rbox(0.5, 0.045, 0.35, 0.03), M.paintDark, 0, 1.305, 1.72); // scoop

    // fender flares
    for (const sx of [1, -1]) {
      for (const sz of [1.44, -1.44]) {
        const fl = addMesh(B, rbox(0.3, 0.24, 1.34, 0.07, 3), M.plastic, sx * 0.97, 0.985, sz);
        fl.rotation.z = sx * 0.06;
      }
      // rock sliders
      addMesh(B, rbox(0.22, 0.07, 2.25, 0.025), M.darkSteel, sx * 1.01, 0.53, -0.02);
      addMesh(B, new THREE.BoxGeometry(0.035, 0.035, 1.9), M.steel, sx * 1.085, 0.56, -0.02);
    }

    // greenhouse
    addMesh(B, rbox(1.70, 0.64, 2.5, 0.07, 3), M.glass, 0, 1.535, -0.32);
    addMesh(B, rbox(1.74, 0.1, 2.42, 0.05, 3), M.paint, 0, 1.875, -0.34);
    addMesh(B, rbox(1.82, 0.11, 2.46, 0.045, 2), M.plastic, 0, 1.925, -0.34); // roof edge trim
    // pillars
    for (const sx of [1, -1]) {
      addMesh(B, rbox(0.09, 0.66, 0.12, 0.025), M.paint, sx * 0.825, 1.535, 0.9);
      addMesh(B, rbox(0.085, 0.66, 0.105, 0.025), M.paint, sx * 0.83, 1.535, 0.12);
      addMesh(B, rbox(0.085, 0.66, 0.105, 0.025), M.paint, sx * 0.83, 1.535, -0.72);
      addMesh(B, rbox(0.1, 0.66, 0.17, 0.025), M.paint, sx * 0.825, 1.535, -1.52);
      // door mirror
      addMesh(B, new THREE.BoxGeometry(0.2, 0.045, 0.06), M.black, sx * 0.98, 1.38, 0.82);
      addMesh(B, rbox(0.1, 0.18, 0.22, 0.03), M.black, sx * 1.07, 1.45, 0.82);
      addMesh(B, new THREE.BoxGeometry(0.02, 0.12, 0.16), M.glass, sx * 1.023, 1.45, 0.82);
      // door handles
      addMesh(B, new THREE.BoxGeometry(0.03, 0.045, 0.17), M.black, sx * 0.925, 1.16, 0.25);
      addMesh(B, new THREE.BoxGeometry(0.03, 0.045, 0.17), M.black, sx * 0.925, 1.16, -0.72);
      // mud flaps
      addMesh(B, new THREE.BoxGeometry(0.34, 0.4, 0.035), M.plastic, sx * 0.93, 0.52, 0.8);
      addMesh(B, new THREE.BoxGeometry(0.34, 0.38, 0.035), M.plastic, sx * 0.93, 0.5, -2.03);
      // side indicator
      addMesh(B, new THREE.BoxGeometry(0.03, 0.05, 0.12), M.amber, sx * 0.928, 1.1, 1.92);
    }

    // livery decal planes
    const decalMat = new THREE.MeshStandardMaterial({ map: sideDecalTexture(), transparent: true, roughness: 0.55, metalness: 0.15, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const dL = addMesh(B, new THREE.PlaneGeometry(2.62, 0.655), decalMat, 0.934, 1.04, -0.08);
    dL.rotation.y = Math.PI / 2; dL.castShadow = false;
    const dR = addMesh(B, new THREE.PlaneGeometry(2.62, 0.655), decalMat, -0.934, 1.04, -0.08);
    dR.rotation.y = -Math.PI / 2; dR.castShadow = false;

    // ---- front fascia ----
    addMesh(B, rbox(2.0, 0.24, 0.24, 0.06), M.darkSteel, 0, 0.68, 2.24); // bumper
    addMesh(B, rbox(1.94, 0.18, 0.14, 0.05), M.darkSteel, 0, 0.9, 2.2);
    addMesh(B, new THREE.BoxGeometry(1.02, 0.32, 0.06), M.black, 0, 1.04, 2.21); // grille recess
    for (let i = 0; i < 4; i++) addMesh(B, new THREE.BoxGeometry(0.96, 0.035, 0.03), M.steel, 0, 0.93 + i * 0.07, 2.245);
    // headlights
    for (const sx of [1, -1]) {
      const bez = addMesh(B, new THREE.CylinderGeometry(0.165, 0.17, 0.06, 24).rotateX(Math.PI / 2), M.darkSteel, sx * 0.7, 1.045, 2.215);
      const lens = addMesh(B, new THREE.CylinderGeometry(0.132, 0.132, 0.04, 24).rotateX(Math.PI / 2), M.lens, sx * 0.7, 1.045, 2.245);
      lens.castShadow = false;
      addMesh(B, new THREE.BoxGeometry(0.2, 0.055, 0.03), M.amber, sx * 0.7, 0.89, 2.25);
      // fog lamp
      addMesh(B, new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16).rotateX(Math.PI / 2), M.lens, sx * 0.68, 0.68, 2.36).castShadow = false;
    }
    // bull bar
    tube(B, M.darkSteel, [-0.82, 0.86, 2.38], [-0.82, 1.18, 2.38], 0.042);
    tube(B, M.darkSteel, [0.82, 0.86, 2.38], [0.82, 1.18, 2.38], 0.042);
    tube(B, M.darkSteel, [-0.86, 1.18, 2.38], [0.86, 1.18, 2.38], 0.045);
    tube(B, M.darkSteel, [-0.86, 0.99, 2.42], [0.86, 0.99, 2.42], 0.035);
    tube(B, M.darkSteel, [-0.86, 1.18, 2.38], [-0.95, 0.88, 2.24], 0.038);
    tube(B, M.darkSteel, [0.86, 1.18, 2.38], [0.95, 0.88, 2.24], 0.038);
    // winch
    const winch = addMesh(B, new THREE.CylinderGeometry(0.105, 0.105, 0.46, 16).rotateZ(Math.PI / 2), M.gunmetal, 0, 0.98, 2.3);
    addMesh(B, new THREE.BoxGeometry(0.07, 0.17, 0.2), M.steel, 0.26, 0.98, 2.3);
    addMesh(B, new THREE.BoxGeometry(0.07, 0.17, 0.2), M.steel, -0.26, 0.98, 2.3);
    tube(B, M.steel, [-0.1, 0.99, 2.37], [0.02, 1.12, 2.39], 0.015); // winch hook line
    addMesh(B, new THREE.BoxGeometry(0.08, 0.08, 0.12), M.paint, 0.02, 1.13, 2.39);
    // tow hooks
    addMesh(B, new THREE.BoxGeometry(0.08, 0.1, 0.12), M.paint, 0.62, 0.62, 2.36);
    addMesh(B, new THREE.BoxGeometry(0.08, 0.1, 0.12), M.paint, -0.62, 0.62, 2.36);

    // snorkel on right A pillar
    tube(B, M.plastic, [-0.885, 0.95, 0.62], [-0.885, 1.95, 0.78], 0.062, 10);
    addMesh(B, rbox(0.16, 0.14, 0.26, 0.05), M.plastic, -0.885, 1.99, 0.83);
    addMesh(B, new THREE.BoxGeometry(0.12, 0.07, 0.08), M.black, -0.885, 2.03, 0.97);

    // ---- roof rack ----
    const rackY = 2.01;
    addMesh(B, rbox(1.56, 0.035, 2.28, 0.02), M.darkSteel, 0, rackY, -0.34);
    for (const sx of [1, -1]) {
      tube(B, M.darkSteel, [sx * 0.79, rackY + 0.04, -1.48], [sx * 0.79, rackY + 0.12, 0.86], 0.032);
      tube(B, M.darkSteel, [sx * 0.79, rackY + 0.12, 0.86], [sx * 0.79, rackY + 0.04, 0.86], 0.032);
      tube(B, M.darkSteel, [sx * 0.79, rackY + 0.12, 0.86], [sx * 0.79, rackY + 0.12, -1.48], 0.032);
      tube(B, M.darkSteel, [sx * 0.79, rackY + 0.12, -1.48], [sx * 0.79, rackY + 0.04, -1.48], 0.032);
    }
    for (const z of [-1.42, -0.86, -0.3, 0.28, 0.82]) tube(B, M.darkSteel, [-0.79, rackY + 0.12, z], [0.79, rackY + 0.12, z], 0.026);
    // roof cargo: rugged case, jerrycans, rolled tarp, traction boards
    addMesh(B, rbox(0.72, 0.3, 0.52, 0.05), M.olive, -0.36, rackY + 0.2, -0.95);
    addMesh(B, new THREE.BoxGeometry(0.74, 0.035, 0.08), M.black, -0.36, rackY + 0.3, -0.95);
    // rolled tarp
    const tarp = addMesh(B, new THREE.CylinderGeometry(0.135, 0.135, 1.1, 14).rotateZ(Math.PI / 2), M.tarp, 0.01, rackY + 0.23, -0.25);
    addMesh(B, new THREE.TorusGeometry(0.138, 0.018, 6, 14).rotateY(Math.PI / 2), M.black, -0.3, rackY + 0.23, -0.25);
    addMesh(B, new THREE.TorusGeometry(0.138, 0.018, 6, 14).rotateY(Math.PI / 2), M.black, 0.31, rackY + 0.23, -0.25);
    // jerry cans (left rear)
    for (const z of [0.22, 0.5]) {
      addMesh(B, rbox(0.3, 0.42, 0.2, 0.04), M.paintDark, 0.55, rackY + 0.28, z);
      addMesh(B, new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10), M.black, 0.55, rackY + 0.52, z - 0.05);
      addMesh(B, new THREE.BoxGeometry(0.24, 0.03, 0.05), M.black, 0.55, rackY + 0.5, z + 0.04);
    }
    // traction boards on right side
    for (const dy of [0, 0.045]) {
      const board = addMesh(B, rbox(0.34, 0.035, 1.02, 0.015), M.paint, -0.59, rackY + 0.17 + dy, 0.22);
      board.rotation.y = 0.02;
    }
    // LED light bar
    addMesh(B, rbox(1.34, 0.11, 0.12, 0.03), M.black, 0, rackY + 0.18, 0.86);
    const led = addMesh(B, new THREE.BoxGeometry(1.24, 0.055, 0.02), M.lens, 0, rackY + 0.18, 0.925);
    led.castShadow = false;
    for (const sx of [0.32, -0.32]) addMesh(B, new THREE.BoxGeometry(0.02, 0.1, 0.14), M.darkSteel, sx, rackY + 0.1, 0.86);

    // shovel on left side of rack
    tube(B, M.darkSteel, [0.85, rackY + 0.2, -1.25], [0.85, rackY + 0.2, 0.05], 0.022);
    addMesh(B, rbox(0.2, 0.05, 0.3, 0.02), M.steel, 0.85, rackY + 0.2, 0.18);

    // ---- rear ----
    addMesh(B, rbox(1.86, 0.52, 0.12, 0.05), M.paint, 0, 0.99, -2.19); // tailgate
    addMesh(B, rbox(2.0, 0.22, 0.2, 0.06), M.darkSteel, 0, 0.66, -2.28);
    for (const sx of [1, -1]) {
      addMesh(B, rbox(0.13, 0.27, 0.06, 0.02), M.tail, sx * 0.85, 1.05, -2.245).castShadow = false;
      addMesh(B, new THREE.BoxGeometry(0.13, 0.07, 0.055), M.amber, sx * 0.85, 0.88, -2.245).castShadow = false;
      addMesh(B, new THREE.BoxGeometry(0.11, 0.09, 0.055), M.reverse, sx * 0.72, 0.9, -2.245).castShadow = false;
    }
    const plate = addMesh(B, new THREE.PlaneGeometry(0.58, 0.145), new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.6 }), 0.0, 0.69, -2.385);
    plate.rotation.y = Math.PI; plate.castShadow = false;
    // rear ladder (right side)
    tube(B, M.darkSteel, [-0.78, 1.0, -2.3], [-0.78, 1.96, -2.24], 0.026);
    tube(B, M.darkSteel, [-0.6, 1.0, -2.3], [-0.6, 1.96, -2.24], 0.026);
    for (let i = 0; i < 5; i++) tube(B, M.darkSteel, [-0.78, 1.1 + i * 0.2, -2.3 + i * 0.012], [-0.6, 1.1 + i * 0.2, -2.3 + i * 0.012], 0.018);
    // exhausts
    addMesh(B, new THREE.CylinderGeometry(0.05, 0.055, 0.42, 10).rotateX(Math.PI / 2), M.steel, 0.48, 0.5, -2.28);
    addMesh(B, new THREE.CylinderGeometry(0.05, 0.055, 0.32, 10).rotateX(Math.PI / 2), M.steel, 0.64, 0.5, -2.24);
    // hitch
    addMesh(B, new THREE.BoxGeometry(0.16, 0.14, 0.22), M.darkSteel, 0, 0.55, -2.42);
    addMesh(B, new THREE.SphereGeometry(0.055, 10, 8), M.steel, 0, 0.55, -2.55);

    // spare wheel on rear door
    const spare = new THREE.Group();
    const st = new THREE.Mesh(this.wheelAssets.tireGeo, M.rubber); st.castShadow = true; spare.add(st);
    const sr = new THREE.Mesh(this.wheelAssets.rimGeo, M.gunmetal); spare.add(sr);
    const sring = new THREE.Mesh(this.wheelAssets.ring, M.gunmetal); spare.add(sring);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0.02, 1.34, -2.42);
    spare.scale.setScalar(0.92);
    B.add(spare);

    // antenna + flag
    this.antenna = new THREE.Group();
    this.antenna.position.set(0.74, 1.94, -1.72);
    this.antenna.rotation.x = -0.14;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 2.5, 6), M.darkSteel);
    pole.position.y = 1.25; pole.castShadow = true; this.antenna.add(pole);
    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.26, 4, 1), new THREE.MeshStandardMaterial({ color: 0xff7a24, side: THREE.DoubleSide, roughness: 0.8, emissive: 0x662200, emissiveIntensity: 0.2 }));
    this.flag.position.set(0.22, 2.32, 0);
    this.flag.castShadow = true;
    this.antenna.add(this.flag);
    B.add(this.antenna);

    // driver silhouette (visible through glass)
    addMesh(B, rbox(0.4, 0.48, 0.28, 0.09), new THREE.MeshStandardMaterial({ color: 0x263849, roughness: 0.9 }), 0.4, 1.4, 0.28).castShadow = false;
    addMesh(B, new THREE.SphereGeometry(0.125, 14, 10), new THREE.MeshStandardMaterial({ color: 0xc79874, roughness: 0.8 }), 0.4, 1.72, 0.3).castShadow = false;
    addMesh(B, new THREE.SphereGeometry(0.132, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.9 }), 0.4, 1.75, 0.31).castShadow = false;
    const wheel = addMesh(B, new THREE.TorusGeometry(0.16, 0.026, 8, 20), M.black, 0.4, 1.44, 0.72);
    wheel.rotation.x = -0.35; wheel.castShadow = false;

    // boost flames at exhaust tips
    this.flames = [];
    for (const [fx, fz, s] of [[0.48, -2.52, 0.9], [0.64, -2.45, 0.7]]) {
      const fg = new THREE.Group();
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.75, 10, 1, true).rotateX(-Math.PI / 2), M.flame);
      outer.position.z = -0.36; fg.add(outer);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.45, 8, 1, true).rotateX(-Math.PI / 2), M.flameCore);
      inner.position.z = -0.22; fg.add(inner);
      fg.position.set(fx, 0.5, fz);
      fg.scale.setScalar(s);
      fg.visible = false;
      B.add(fg);
      this.flames.push(fg);
    }
  }

  // ----------------------------------------------------------
  _buildWheels() {
    const M = this.mats, A = this.wheelAssets;
    for (const w of WHEEL_POS) {
      const pivot = new THREE.Group(); // handles position & steering
      pivot.position.set(w.x, WHEEL_R, w.z);
      const spin = new THREE.Group(); // handles rolling
      const tire = new THREE.Mesh(A.tireGeo, M.rubber); tire.castShadow = true; tire.receiveShadow = true;
      const rim = new THREE.Mesh(A.rimGeo, M.gunmetal); rim.castShadow = true;
      const ring = new THREE.Mesh(A.ring, M.gunmetal);
      spin.add(tire, rim, ring);
      pivot.add(spin);
      this.root.add(pivot);
      this.wheels.push({ ...w, pivot, spin, y: WHEEL_R, targetY: WHEEL_R });
    }
  }

  _buildLights() {
    const B = this.body;
    this.headLights = [];
    const targets = [[0.6, 0.25, 15], [-0.6, 0.25, 15], [0, 0.3, 19]];
    const spots = [
      { pos: [0.7, 1.04, 2.3], ang: 0.46, dist: 95, inten: 240, color: 0xffe9c4, target: targets[0] },
      { pos: [-0.7, 1.04, 2.3], ang: 0.46, dist: 95, inten: 240, color: 0xffe9c4, target: targets[1] },
      { pos: [0, 2.2, 0.95], ang: 0.6, dist: 120, inten: 420, color: 0xfff1d8, target: targets[2] },
    ];
    for (const s of spots) {
      const light = new THREE.SpotLight(s.color, 0, s.dist, s.ang, 0.55, 1.35);
      light.position.set(...s.pos);
      const tgt = new THREE.Object3D(); tgt.position.set(...s.target);
      B.add(tgt); B.add(light);
      light.target = tgt;
      light.castShadow = false;
      this.headLights.push({ light, base: s.inten });
    }
  }

  // ----------------------------------------------------------
  reset(x, z, heading = 0) {
    const h = heightAt(x, z);
    this.pos.set(x, h, z);
    this.heading = heading;
    this.vx = this.vz = this.vy = 0;
    this.speedF = 0; this.lateralSlip = 0;
    this.steer = 0; this.airborne = false; this.airTime = 0;
    this.bodyPitch = this.bodyRoll = 0; this.bounce = 0; this.bounceVel = 0;
    this.boost = 100; this.fuel = 100; this.hull = 100;
    this.impact = 0; this.landImpact = 0;
    this.smoothNormal.set(0, 1, 0);
    normalAt(x, z, this.smoothNormal);
    this.lastSafe = { x, z, heading };
    this.wheelHeights = null; this._terrainSlope = null; this._groundedFrames = 0; this.groundVy = 0;
    this._fwd = { x: Math.sin(heading), z: Math.cos(heading) };
    this._right = { x: -Math.cos(heading), z: Math.sin(heading) };
    this._syncRoot(0.016, true);
  }

  respawnAt(x, z, heading) {
    this.reset(x, z, heading);
    this.events.teleported = true;
  }

  get forward() { return { x: Math.sin(this.heading), z: Math.cos(this.heading) }; }
  get speedKmh() { return Math.abs(this.speedF) * 3.6; }
  get boostPct() { return this.boost; }

  /**
   * input: { throttle, brake, steer, handbrake, boost } raw key states
   * env: atmosphere env, weather: interpolated weather params
   */
  update(dt, input, env, weather) {
    this.env = env; this.weather = weather;
    dt = Math.min(dt, 0.05);
    const h = this.heading;
    let fx = Math.sin(h), fz = Math.cos(h);
    let rx = -Math.cos(h), rz = Math.sin(h);

    const prevVf = this.vx * fx + this.vz * fz;
    let vf = prevVf;
    let vl = this.vx * rx + this.vz * rz;

    const surfTypeNow = surfaceAt(this.pos.x, this.pos.z, heightAt(this.pos.x, this.pos.z));
    const surf = surfaceDef(surfTypeNow);
    this.surfaceType = surfTypeNow; this.surfaceDef = surf;

    const grounded = !this.airborne;
    let grip = surf.grip * weather.grip;
    if (this.fuel <= 0) grip *= 1;
    const throttle = this.fuel > 0 ? input.throttle : 0;
    const brake = input.brake;
    const hand = input.handbrake ? 1 : 0;

    // steering angle
    const maxSteer = lerp(0.6, 0.15, clamp(Math.abs(vf) / 42, 0, 1));
    const steerTarget = input.steer * maxSteer;
    const steerRate = input.steer !== 0 ? 3.4 : 4.8;
    this.steer += clamp(steerTarget - this.steer, -steerRate * dt, steerRate * dt);
    this.steerInput = input.steer;

    // engine / brakes
    let accel = 0, braking = 0;
    const maxFwd = 47;
    const canBoost = input.boost && throttle > 0.1 && this.boost > 0.5 && vf > 0.5 && grounded;
    this.boosting = canBoost;
    if (canBoost) this.boost = Math.max(0, this.boost - 26 * dt);
    else this.boost = Math.min(100, this.boost + 5.5 * dt);

    if (throttle > 0) {
      if (vf < -1.0) { braking += 15; }
      else {
        const aMax = 10.8 * (1 - Math.pow(clamp(vf / maxFwd, 0, 1), 1.55)) + (vf < 9 ? 3.2 * (1 - vf / 9) : 0);
        accel += aMax * (0.55 + 0.45 * clamp(grip, 0, 1.2)) * throttle;
        if (canBoost) accel += 8.2 * (1 - Math.pow(clamp(vf / 54, 0, 1), 2)) * throttle;
      }
    }
    if (brake > 0) {
      if (vf > 1.0) { braking += 17; }
      else { // reverse
        const revA = 8.6 * (1 - clamp(-vf / 13, 0, 1));
        accel -= revA * (0.55 + 0.45 * clamp(grip, 0, 1.2)) * brake;
      }
    }
    if (hand) braking += 5.5;

    // slope gravity along forward
    const hF2 = heightAt(this.pos.x + fx * 2.6, this.pos.z + fz * 2.6);
    const hB2 = heightAt(this.pos.x - fx * 2.6, this.pos.z - fz * 2.6);
    const gradeF = (hF2 - hB2) / 5.2;
    const gravity = grounded ? 9.81 * Math.sin(Math.atan(gradeF)) * 0.92 : 0;
    let steepPenalty = 0;
    if (grounded && gradeF > 0.62 && vf > 0) steepPenalty = (gradeF - 0.62) * 14;
    const rr = (throttle > 0 || vf < -0.5 ? 0.42 : 1.15) * surf.drag + (surfTypeNow === SURF.WATER ? 0.85 : 0) + steepPenalty + (hand ? 3.0 : 0);
    const aero = 0.00112 * vf * Math.abs(vf) + (surfTypeNow === SURF.WATER ? 0.0016 * vf * Math.abs(vf) : 0);
    if (this.fuel <= 0) {
      // out of fuel: only coasting & brakes
    }

    let nvf = vf + (accel - gravity - braking * Math.sign(vf) - rr * Math.sign(vf) - aero) * dt;
    if (!grounded) nvf = vf - 0.0012 * vf * Math.abs(vf) * dt;
    // stop friction from flipping direction
    if (vf > 0.02 && nvf < 0 && accel <= 0.01) nvf = 0;
    if (vf < -0.02 && nvf > 0 && accel >= -0.01) nvf = 0;
    if (Math.abs(nvf) < 0.03 && Math.abs(accel) < 0.2) nvf = 0;
    vf = nvf;

    // lateral grip
    const latGrip = grounded ? ((hand ? 1.45 : 8.8) * clamp(grip, 0.3, 1.2) * (1 - 0.22 * clamp(Math.abs(vf) / 50, 0, 1))) : 0.25;
    vl *= Math.exp(-latGrip * dt);
    if (hand) vl *= Math.exp(-0.5 * dt);

    // yaw
    let omega = 0;
    if (grounded) {
      omega = (vf / WHEELBASE) * Math.tan(this.steer) * (hand ? 1.35 : 1.0) * (0.9 + 0.1 * clamp(grip, 0, 1.2));
      if (Math.abs(vf) < 0.4) omega *= Math.abs(vf) / 0.4;
    } else {
      omega = input.steer * 0.85;
    }
    const newHeading = h + omega * dt;

    // recompose world velocity using old heading, integrate
    this.vx = fx * vf + rx * vl;
    this.vz = fz * vf + rz * vl;
    this.pos.x += this.vx * dt;
    this.pos.z += this.vz * dt;
    this.heading = newHeading;

    // collisions & bounds
    this._collide(dt);

    this.speedF = vf; this.lateralSlip = vl; this.yawRate = omega;
    this.throttle = throttle; this.braking = brake; this.handbrake = !!hand;
    this._lastInput = input;

    // vertical motion
    this._vertical(dt, env);

    // recompute forward after heading change for visuals
    fx = Math.sin(this.heading); fz = Math.cos(this.heading);
    rx = -Math.cos(this.heading); rz = Math.sin(this.heading);
    this._fwd = { x: fx, z: fz }; this._right = { x: rx, z: rz };

    // dynamic body attitude
    const accelLong = (vf - this.prevSpeedF) / Math.max(dt, 0.001);
    this.accelLong = lerp(this.accelLong, accelLong, 1 - Math.exp(-7 * dt));
    this.prevSpeedF = vf;
    const pitchT = clamp(-this.accelLong * 0.0042, -0.07, 0.075);
    const rollT = clamp(omega * vf * 0.0042 + vl * 0.0015, -0.095, 0.095);
    this.bodyPitch = damp(this.bodyPitch, pitchT, 6.5, dt);
    this.bodyRoll = damp(this.bodyRoll, rollT, 6.5, dt);
    // landing spring
    this.bounceVel += (-70 * this.bounce - 10 * this.bounceVel) * dt;
    this.bounce += this.bounceVel * dt;
    this.bounce = clamp(this.bounce, -0.16, 0.1);
    this.bodyPitch += clamp(-this.bounce * 0.25, -0.05, 0.05);

    // fake gear / rpm
    const speeds = [0, 7, 13, 20, 28, 36, 58];
    let g = 1;
    for (let i = 1; i < speeds.length - 1; i++) if (Math.abs(vf) >= speeds[i]) g = i + 1;
    const lo = speeds[g - 1], hi = speeds[g];
    const inGear = clamp((Math.abs(vf) - lo) / (hi - lo), 0, 1);
    const targetRpm = clamp(0.16 + inGear * 0.68 + throttle * 0.16 + (canBoost ? 0.08 : 0), 0.1, 1.05) - (Math.abs(vf) < 0.4 ? 0.0 : 0.04);
    this.rpmNorm = damp(this.rpmNorm, targetRpm, 7, dt);
    this.gear = vf < -0.5 ? -1 : g;

    // wheel spin
    const spinDelta = (vf / WHEEL_R) * dt;
    this.wheelSpin += spinDelta;
    const wheelSlip = (throttle > 0.2 ? 1 : 0) * (1 - clamp(grip, 0, 1)) * (1 - clamp(Math.abs(vf) / 14, 0, 1)) * 8;
    this.wheelSpinRear += (hand ? 0 : spinDelta + wheelSlip * dt);

    this.impact = Math.max(0, this.impact - dt * 16);
    this._syncRoot(dt, false);
    this._emitParticles(dt, env, weather, surf, surfTypeNow, grounded, wheelSlip, dt);
  }

  _collide(dt) {
    const R = 1.28;
    let impact = 0;
    const cols = this.colliderList;
    const y = this.pos.y;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (c.top !== undefined && y > c.top) continue;
      const dx = this.pos.x - c.x, dz = this.pos.z - c.z;
      const minD = c.r + R;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD) {
        const d = Math.sqrt(d2) || 0.001;
        const nx = dx / d, nz = dz / d;
        const push = minD - d;
        this.pos.x += nx * push; this.pos.z += nz * push;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          const e = c.bounce ?? 0.22;
          this.vx -= (1 + e) * vn * nx; this.vz -= (1 + e) * vn * nz;
          // scrub tangent slightly
          this.vx *= 0.9; this.vz *= 0.9;
          impact = Math.max(impact, -vn);
        }
      }
    }
    // world bounds
    const LIM = 994;
    if (this.pos.x > LIM) { this.pos.x = LIM; if (this.vx > 0) { impact = Math.max(impact, this.vx); this.vx *= -0.25; } }
    if (this.pos.x < -LIM) { this.pos.x = -LIM; if (this.vx < 0) { impact = Math.max(impact, -this.vx); this.vx *= -0.25; } }
    if (this.pos.z > LIM) { this.pos.z = LIM; if (this.vz > 0) { impact = Math.max(impact, this.vz); this.vz *= -0.25; } }
    if (this.pos.z < -LIM) { this.pos.z = -LIM; if (this.vz < 0) { impact = Math.max(impact, -this.vz); this.vz *= -0.25; } }
    if (impact > 0.6) {
      this.impact = Math.max(this.impact, impact);
      this.hull = Math.max(0, this.hull - Math.max(0, impact - 3) * 0.9);
      if (this.events.hit) this.events.hit(impact);
    }
  }

  _vertical(dt, env) {
    const p = this.pos, hd = this.heading;
    const fx = Math.sin(hd), fz = Math.cos(hd);
    const lx = Math.cos(hd), lz = -Math.sin(hd); // local +X (left) in world
    const hw = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const w = WHEEL_POS[i];
      hw[i] = heightAt(p.x + lx * w.x + fx * w.z, p.z + lz * w.x + fz * w.z);
    }
    this.wheelHeights = hw;
    const groundY = (hw[0] + hw[1] + hw[2] + hw[3]) / 4;
    // ground normal from wheel heights
    const hLeft = (hw[0] + hw[2]) / 2, hRight = (hw[1] + hw[3]) / 2;
    const hFront = (hw[0] + hw[1]) / 2, hRear = (hw[2] + hw[3]) / 2;
    const gx = -(hLeft - hRight) / TRACK; // dh/dx left positive
    const gz = -(hFront - hRear) / WHEELBASE;
    const gnx = gx, gny = 1, gnz = gz;
    const gl = Math.hypot(gnx, gny, gnz);
    const terrainN = this._tmpV.set(gnx / gl, gny / gl, gnz / gl);
    this._terrainSlope = { gx, gz };

    if (!this.airborne) {
      const predicted = p.y; // current y before snap
      if (groundY < predicted - 0.34 - Math.max(0, Math.abs(this.speedF)) * dt * 0.12 && Math.abs(this.speedF) > 8.5 && this._groundedFrames > 3) {
        // take off
        this.airborne = true; this.airTime = 0;
        this.vy = clamp(this.groundVy || 0, -1.5, 11) + Math.min(3, Math.max(0, (predicted - groundY)) * 1.1);
        this.landImpact = 0;
      } else {
        const newGroundY = groundY;
        const dY = newGroundY - p.y;
        this.groundVy = lerp(this.groundVy || 0, clamp(dY / Math.max(dt, 0.001), -14, 14), 0.55);
        p.y = newGroundY;
        this._groundedFrames = (this._groundedFrames || 0) + 1;
        this.smoothNormal.lerp(terrainN, 1 - Math.exp(-9 * dt)).normalize();
      }
    }
    if (this.airborne) {
      this.airTime += dt;
      let grounded = false;
      if (this.airTime > 0.03) {
        this.vy -= 23 * dt;
        p.y += this.vy * dt;
        // reduce horizontal speed slightly in air
        if (p.y <= groundY) {
          p.y = groundY; grounded = true;
        }
      }
      if (grounded) {
        this.airborne = false; this._groundedFrames = 0; this.groundVy = this.vy;
        const imp = Math.max(0, -this.vy);
        this.landImpact = imp;
        this.bounceVel -= Math.min(imp, 16) * 0.11;
        this.hull = Math.max(0, this.hull - Math.max(0, imp - 9) * 0.8);
        if (this.events.landed) this.events.landed(imp);
        this.vy = 0;
        this.smoothNormal.copy(terrainN);
      } else {
        // air attitude: nose follows vertical velocity, gently returns level
        const airP = clamp(-this.vy * 0.022, -0.28, 0.32);
        this.airPitch = damp(this.airPitch, airP, 2.2, dt);
        this.smoothNormal.lerp(this._tmpV.set(0, 1, 0), 1 - Math.exp(-1.5 * dt)).normalize();
      }
    }
  }

  _syncRoot(dt, snap) {
    // orientation
    const hd = this.heading;
    const f = this._tmpV.set(Math.sin(hd), 0, Math.cos(hd));
    const n = this.smoothNormal;
    const f2 = this._tmpV2.copy(f).addScaledVector(n, -f.dot(n)).normalize();
    const xAxis = new THREE.Vector3().crossVectors(n, f2).normalize();
    const m = new THREE.Matrix4().makeBasis(xAxis, n, f2);
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    if (this.airborne) {
      const eq = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.airPitch, hd, 0, 'YXZ'));
      q.slerp(eq, 0.55);
    }
    this.root.quaternion.copy(q);
    this.root.position.copy(this.pos);

    // body pivot
    this.body.position.y = this.bounce * 0.9;
    this.body.rotation.x = this.bodyPitch;
    this.body.rotation.z = this.bodyRoll;

    // wheels: suspension travel against local ground
    const lx = Math.cos(hd), lz = -Math.sin(hd);
    const fx = Math.sin(hd), fz = Math.cos(hd);
    const gxs = this._terrainSlope ? this._terrainSlope.gx : 0;
    const gzs = this._terrainSlope ? this._terrainSlope.gz : 0;
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      let ty = WHEEL_R;
      if (!this.airborne && this.wheelHeights) {
        const planeAt = this.pos.y - (gxs * w.x + gzs * w.z) * 1.0; // ground height predicted by plane
        const off = clamp(this.wheelHeights[i] - planeAt, -0.19, 0.2);
        ty = WHEEL_R + off;
      } else {
        ty = WHEEL_R - 0.16;
      }
      w.y = snap ? ty : damp(w.y, ty, 26, dt);
      w.pivot.position.y = w.y;
      if (w.front) w.pivot.rotation.y = this.steer;
      w.spin.rotation.x = w.front ? this.wheelSpin : this.wheelSpinRear;
    }

    // flag flutter
    this.flagTime += dt * 4;
    this.flag.rotation.y = Math.sin(this.flagTime * 1.7) * 0.35 + 0.25;
    this.flag.rotation.z = Math.sin(this.flagTime * 2.3) * 0.08;
    this.flag.scale.x = 0.82 + Math.abs(Math.sin(this.flagTime * 2.9)) * 0.3;
    this.antenna.rotation.z = Math.sin(this.flagTime * 0.5) * 0.04 + (this.env ? this.env.fogColor.g * 0 : 0);
  }

  // visual lights & flame update, called after physics
  updateLights(dt, env, weather) {
    const e = env.sunElev;
    const dark = Math.max(1 - THREE.MathUtils.smoothstep(e, 0.02, 0.3), clamp((1 - env.brightness) * 1.25 - 0.15, 0, 0.7));
    this.lightK = damp(this.lightK, dark, 3.5, dt);
    for (const h of this.headLights) h.light.intensity = h.base * this.lightK;
    this.mats.lens.emissiveIntensity = 0.35 + this.lightK * 4.5;
    const brakingOn = this.braking > 0.1 && this.speedF > -0.5;
    this.mats.tail.emissiveIntensity = 0.6 + this.lightK * 1.8 + (brakingOn ? 4.2 : 0);
    this.mats.reverse.emissiveIntensity = this.speedF < -0.6 ? 3.5 : 0;
    this.mats.amber.emissiveIntensity = 0.4 + this.lightK * 1.2;
    const t = performance.now() * 0.001;
    for (const fg of this.flames) {
      fg.visible = this.boosting;
      if (this.boosting) {
        const s = 0.8 + 0.35 * Math.random() + Math.sin(t * 40) * 0.08;
        fg.scale.set(s, s, s * (0.9 + Math.random() * 0.4));
      }
    }
  }

  _emitParticles(dt, env, weather, surf, surfType, grounded, wheelSlip, rawDt) {
    const P = this.particleSystem;
    if (!P) return;
    const shade = 0.42 + 0.58 * env.brightness;
    const tr = env.tint ? env.tint[0] : 1, tg = env.tint ? env.tint[1] : 1, tb = env.tint ? env.tint[2] : 1;
    const cr = surf.dust[0] * shade * tr, cg = surf.dust[1] * shade * tg, cb = surf.dust[2] * shade * tb;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const rx = -Math.cos(this.heading), rz = Math.sin(this.heading);
    const speed = Math.abs(this.speedF);
    const spN = clamp(speed / 30, 0, 1.4);
    const isWater = surfType === SURF.WATER;

    // dust from rear wheels on loose ground
    if (grounded) {
      const loose = surfType === SURF.SNOW || surfType === SURF.GOBI || surfType === SURF.STEPPE || surfType === SURF.CANYON || surfType === SURF.ROCK || surfType === SURF.SALT;
      const slipK = Math.abs(this.lateralSlip) * 0.55 + wheelSlip * 0.8;
      let rate = 0;
      if (speed > 3.5) rate = loose ? (4 + spN * 22 + slipK * 16) : 0;
      if (this.throttle > 0.3 && speed < 12 && slipK > 0.4) rate += 12;
      this.dustAcc += rate * rawDt;
      let guard = 0;
      while (this.dustAcc >= 1 && guard++ < 8) {
        this.dustAcc -= 1;
        const side = Math.random() < 0.5 ? 1 : -1;
        const wx = this.pos.x + rx * side * 0.85 - fx * 1.5;
        const wz = this.pos.z + rz * side * 0.85 - fz * 1.5;
        const wy = heightAt(wx, wz) + 0.15;
        const back = -0.8 - Math.random() * 2.2 - spN * 3;
        const spread = (Math.random() - 0.5) * 2.2;
        P.spawn({
          x: wx + (Math.random() - 0.5) * 0.4, y: wy, z: wz + (Math.random() - 0.5) * 0.4,
          vx: fx * back + rx * (spread + this.lateralSlip * 0.35) + this.vx * 0.18,
          vy: 0.8 + Math.random() * 1.4 + spN * 0.8,
          vz: fz * back + rz * (spread + this.lateralSlip * 0.35) + this.vz * 0.18,
          life: 1.1 + Math.random() * 1.5, s0: 0.35 + Math.random() * 0.3, s1: 2.0 + spN * 2.6 + Math.random() * 1.2,
          a0: (loose ? 0.26 : 0.1) + spN * 0.14, r: cr, g: cg, b: cb, drag: 0.9, grav: 0.25, fadeIn: 0.08,
        });
      }
    }

    // water spray / rooster tails
    if (grounded && isWater && speed > 2.5) {
      this.sprayAcc += (speed * 2.6 + 6) * rawDt;
      let guard = 0;
      while (this.sprayAcc >= 1 && guard++ < 8) {
        this.sprayAcc -= 1;
        const side = Math.random() < 0.5 ? 1 : -1;
        const wx = this.pos.x + rx * side * 0.95 + fx * (Math.random() < 0.5 ? 1.5 : -1.5);
        const wz = this.pos.z + rz * side * 0.95 + fz * (Math.random() < 0.5 ? 1.5 : -1.5);
        const out = side * (2.2 + Math.random() * 2.5);
        P.spawn({
          x: wx, y: 2.3, z: wz,
          vx: this.vx * 0.45 + rx * out + fx * (1.5 + Math.random() * 2),
          vy: 2.2 + Math.random() * 3.2 + speed * 0.06,
          vz: this.vz * 0.45 + rz * out + fz * (1.5 + Math.random() * 2),
          life: 0.55 + Math.random() * 0.5, s0: 0.25, s1: 0.9 + Math.random() * 0.6,
          a0: 0.55, r: 0.82 * shade + 0.12, g: 0.9 * shade + 0.1, b: 0.97 * shade + 0.08, drag: 0.8, grav: -7.5, fadeIn: 0.03,
        });
      }
    }

    // snow powder kicked up at speed
    if (grounded && surfType === SURF.SNOW && speed > 5) {
      this.dustAcc += speed * 0.55 * rawDt;
      let guard = 0;
      while (this.dustAcc >= 1 && guard++ < 6) {
        this.dustAcc -= 1;
        const side = Math.random() < 0.5 ? 1 : -1;
        P.spawn({
          x: this.pos.x + rx * side * 0.9 - fx * 1.55, y: this.pos.y + 0.2, z: this.pos.z + rz * side * 0.9 - fz * 1.55,
          vx: this.vx * 0.25 - fx * (1 + Math.random() * 2) + rx * side * (0.6 + Math.random()), vy: 1.2 + Math.random() * 2.0,
          vz: this.vz * 0.25 - fz * (1 + Math.random() * 2) + rz * side * (0.6 + Math.random()),
          life: 0.7 + Math.random() * 0.7, s0: 0.2, s1: 1.1 + Math.random() * 0.8, a0: 0.5,
          r: 0.9 * shade + 0.08, g: 0.94 * shade + 0.06, b: 1.0, drag: 1.2, grav: 0.6, fadeIn: 0.05,
        });
      }
    }

    // exhaust puffs
    this.exhaustAcc += rawDt;
    const exhaustRate = this.boosting ? 0.025 : (this.throttle > 0.15 ? 0.065 : 0.16);
    while (this.exhaustAcc >= exhaustRate) {
      this.exhaustAcc -= exhaustRate;
      const ex = this.pos.x - fx * 2.45 + rx * 0.55 + fx * 0.0, ez = this.pos.z - fz * 2.45 + rz * 0.55;
      P.spawn({
        x: ex, y: this.pos.y + 0.55 + (Math.random() - 0.5) * 0.1, z: ez,
        vx: this.vx * 0.35 - fx * 1.4 + (Math.random() - 0.5) * 0.4, vy: 0.7 + Math.random() * 0.5, vz: this.vz * 0.35 - fz * 1.4 + (Math.random() - 0.5) * 0.4,
        life: 0.7 + Math.random() * 0.5, s0: 0.14, s1: 0.75 + (this.boosting ? 0.5 : 0),
        a0: this.boosting ? 0.34 : 0.14, r: 0.5 * shade, g: 0.5 * shade, b: 0.52 * shade, drag: 1.4, grav: 0.5, fadeIn: 0.08,
      });
    }
  }

  // called externally on landing burst (also used by main for splash)
  landingBurst(imp) {
    const P = this.particleSystem; if (!P) return;
    const env = this.env; if (!env) return;
    const surf = this.surfaceDef;
    const n = Math.min(26, 8 + Math.floor(imp * 1.6));
    const shade = 0.45 + 0.55 * env.brightness;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 1.6;
      const c = this.surfaceType === SURF.WATER ? [0.82, 0.92, 1.0] : surf.dust;
      P.spawn({
        x: this.pos.x + Math.cos(a) * r, y: this.pos.y + 0.15, z: this.pos.z + Math.sin(a) * r,
        vx: Math.cos(a) * (1.5 + Math.random() * 2.5), vy: 1.0 + Math.random() * 2.2, vz: Math.sin(a) * (1.5 + Math.random() * 2.5),
        life: 0.8 + Math.random() * 0.9, s0: 0.4, s1: 1.8 + Math.random() * 1.6,
        a0: 0.42, r: c[0] * shade, g: c[1] * shade, b: c[2] * shade, drag: 1.2, grav: 0.5, fadeIn: 0.04,
      });
    }
  }
}
