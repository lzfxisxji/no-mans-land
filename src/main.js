// ============================================================
//  无人之境 · NO MAN'S LAND — main game
// ============================================================
import * as THREE from 'three';
import { LANDMARKS, LANDMARK_BY_ID, CRATES, START, WATER_LEVEL, WEATHER_BY_ID } from './config.js';
import { heightAt, masksAt, surfaceAt, surfaceDef } from './worldgen.js';
import { buildTerrain, buildRoads, createWater, createMapCanvas } from './terrain.js';
import { Atmosphere } from './sky.js';
import { WeatherSystem } from './weather.js';
import { buildWorld } from './world.js';
import { Vehicle, WHEEL_R } from './vehicle.js';
import { Particles } from './particles.js';
import { PostFX } from './effects.js';
import { GameAudio } from './audio.js';
import { UI, bearingLabel } from './ui.js';
import { clamp, lerp, damp, dampAngle, smoothstep, formatTime, makeCanvas, canvasTexture } from './utils.js';

const SAVE_KEY = 'nml_save_v3';
const $ = (id) => document.getElementById(id);
const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
const rad2deg = 180 / Math.PI;
const norm360 = (d) => ((d % 360) + 360) % 360;
const bearingOf = (dx, dz) => norm360(Math.atan2(dx, -dz) * rad2deg);
const screenShake = { v: 0, land: 0 };

// ------------------------------------------------------------
//  globals
// ------------------------------------------------------------
let renderer, scene, camera, atmo, weather, terrain, water, world, vehicle, particles, postfx, audio, ui, mapCanvas;
let mode = 'boot';
const keys = Object.create(null);
const key = (c) => !!keys[c];
let camMode = 0;
let cameraOrbitYaw = 0, cameraOrbitPitch = 0.22, cameraZoom = 9.4, cameraAutoTimer = 0;
let dragging = false, dragMoved = false, lastPX = 0, lastPY = 0;
const chase = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 57 };
const photo = { yaw: 0, pitch: 0.32, dist: 9.5, lift: 0, fov: 45 };
const focusVec = new THREE.Vector3();
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
let lastNow = 0;

const game = {
  started: false, day: 1, playTime: 0, odometer: 0, trail: [], trailAcc: 0,
  discovered: new Set(['station']), collected: new Set(),
  scan: { id: null, prog: 0, tick: 0 },
  modalOpen: false, mapOpen: false, paused: false, photo: { on: false },
  fade: 0, fadeTarget: 0, saveTimer: 0, boundary: false, lowFuelWarn: 0, step: 0,
  allDoneToast: false,
  landmarks: [], // ui state
};
let saveCache = null;

// ============================================================
//  INIT
// ============================================================
async function init() {
  ui = new UI({
    onStart: (resume) => beginGame(resume),
    onResume: () => closePause(),
    onToggleMute: () => { audio.setMuted(!audio.muted); return audio.muted; },
    onRestart: () => { restartExpedition(); },
    onCloseMap: () => closeMap(),
    onDiscoveryClosed: () => onDiscoveryClosed(),
  });
  ui.setLoading(0.02, '正在校准坐标与气压…');
  await nextFrame();

  const canvas = $('scene');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false, alpha: false });
  const DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(DPR);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x0a0f15, 1);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.15, 9500);
  camera.position.set(START.x + 12, 18, START.z + 12);

  atmo = new Atmosphere(scene, renderer);
  atmo.time = 17.2;

  ui.setLoading(0.05, '正在抬升山脉与峡谷…');
  await nextFrame();
  terrain = await buildTerrain(scene, (p) => {
    ui.setLoading(0.05 + p * 0.5, p < 0.35 ? '正在堆叠雪山与高原…' : p < 0.7 ? '正在雕刻赤岩峡谷…' : '正在铺展戈壁与草甸…');
  });

  ui.setLoading(0.58, '正在引水成湖…');
  await nextFrame();
  water = createWater(scene);

  ui.setLoading(0.63, '正在搭建第七观测站与无人区地标…');
  await nextFrame(); await nextFrame();
  world = buildWorld(scene);

  ui.setLoading(0.82, '正在铺设通往地平线的车辙…');
  await nextFrame();
  buildRoads(scene);

  ui.setLoading(0.87, '正在调校远征越野车…');
  await nextFrame();
  vehicle = new Vehicle(scene);
  particles = new Particles(scene, 460);
  vehicle.particleSystem = particles;
  vehicle.colliderList = world.colliders;

  ui.setLoading(0.92, '正在绘制无人区测绘图…');
  await nextFrame();
  mapCanvas = createMapCanvas(512);
  ui.setMapCanvas(mapCanvas);

  weather = new WeatherSystem(scene, (w) => {
    if (game.started) ui.weatherToast(w);
  });
  weather.onLightning = () => { if (game.started) { audio.thunder(); screenShake.v = Math.max(screenShake.v, 0.15); } };
  weather.setWeather('clear', true, false);
  audio = new GameAudio();
  postfx = new PostFX(renderer, scene, camera);

  // events
  vehicle.events.hit = (imp) => {
    screenShake.v = Math.min(1.1, screenShake.v + imp * 0.05);
    audio.hit(imp);
    ui.toast('✕', '车体受损', `撞击强度 ${imp.toFixed(1)} · 补给箱可修复车体`, 'weather', 2200);
  };
  vehicle.events.landed = (imp) => {
    screenShake.land = Math.min(1.2, imp * 0.07);
    vehicle.landingBurst(imp);
    if (imp > 3) audio.hit(imp * 0.45);
  };
  vehicle.reset(START.x, START.z, START.heading);
  world.setDiscovered('station', true);
  game.discovered = new Set(['station']);
  ui.setProgress([...game.discovered]);

  bindInput();
  window.addEventListener('resize', onResize);

  ui.setLoading(0.98, '正在唤醒风、雪与光线…');
  await nextFrame();
  setupTitle();
  mode = 'title';
  lastNow = performance.now();
  requestAnimationFrame(loop);

  ui.setLoading(1, '准备就绪');
  await new Promise((r) => setTimeout(r, 450));
  ui.finishBoot();
  saveCache = loadSave();
  setTimeout(() => {
    if (mode !== 'title') return;
    const meta = saveCache ? `地标 ${saveCache.discovered.length}/6 · 补给 ${saveCache.collected.length}/12 · 第 ${saveCache.day} 天` : '';
    ui.showStart(!!saveCache, meta);
  }, 520);

  // debug / automation handle
  window.__NML__ = { game, vehicle, atmo, weather, world, terrain, camera, scene, renderer, effects: postfx, postfx, ui, audio, particles, beginGame, teleport, setTime: (t) => { atmo.time = t; }, setWeather: (id) => weather.setWeather(id, true, false), startPhoto, exitPhoto, openMap, closeMap, openPause, closePause, openDiscovery: (lm) => completeDiscovery(lm), keys, chase, particles, heightAt, V3: new THREE.Vector3(), resetView: () => { camMode = 0; cameraOrbitYaw = 0; cameraOrbitPitch = 0.22; cameraZoom = 9.4; cameraAutoTimer = 0; screenShake.v = 0; screenShake.land = 0; chase.fov = 57; camera.fov = 57; camera.updateProjectionMatrix(); }, step: (dt) => stepGame(dt === undefined ? 1 / 60 : dt, performance.now() * 0.001), get state() { return { mode, camMode, game }; } };
}

// ============================================================
//  INPUT
// ============================================================
function bindInput() {
  const canvas = $('scene');
  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    onKeyDown(e.code, e);
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; dragging = false; });

  canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'playing' || game.modalOpen || game.mapOpen || game.paused) return;
    dragging = true; dragMoved = false; lastPX = e.clientX; lastPY = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastPX, dy = e.clientY - lastPY; lastPX = e.clientX; lastPY = e.clientY;
    if (Math.abs(dx) + Math.abs(dy) > 1) dragMoved = true;
    if (game.photo.on) {
      photo.yaw -= dx * 0.005;
      photo.pitch = clamp(photo.pitch + dy * 0.004, -0.25, 1.15);
    } else {
      cameraOrbitYaw -= dx * 0.0055;
      cameraOrbitPitch = clamp(cameraOrbitPitch + dy * 0.0035, 0.04, 0.9);
      cameraAutoTimer = 2.6;
    }
  });
  const endDrag = (e) => { dragging = false; };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (e) => {
    if (mode !== 'playing' || game.modalOpen || game.mapOpen || game.paused) return;
    e.preventDefault();
    if (game.photo.on) photo.dist = clamp(photo.dist + e.deltaY * 0.012, 3.6, 34);
    else cameraZoom = clamp(cameraZoom + e.deltaY * 0.008, 5.8, 16);
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

function onKeyDown(code, e) {
  if (mode !== 'playing' || !game.started) return;
  if (game.modalOpen) return; // UI handles it
  if (game.mapOpen) {
    if (code === 'KeyM' || code === 'Escape') closeMap();
    return;
  }
  if (game.paused) {
    if (code === 'Escape' || code === 'KeyP') closePause();
    return;
  }
  if (game.photo.on) {
    if (code === 'KeyP' || code === 'Escape') exitPhoto();
    return;
  }
  switch (code) {
    case 'Escape': openPause(); break;
    case 'KeyM': openMap(); break;
    case 'KeyC': camMode = (camMode + 1) % 3; cameraOrbitYaw = 0; cameraAutoTimer = 0; audio.click(); ui.toast('◉', ['追尾视角', '车头视角', '航拍视角'][camMode], ['CHASE CAM', 'HOOD CAM', 'DRONE CAM'][camMode], '', 1600); break;
    case 'KeyP': startPhoto(); break;
    case 'KeyR': rescue(); break;
    case 'KeyG': weather.cycle(); break;
    case 'KeyH': ui.toggleHud(); break;
    default: break;
  }
}

function onResize() {
  if (!renderer) return;
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(w, h);
  if (postfx) postfx.setSize(w, h, renderer.getPixelRatio());
}

// ============================================================
//  SAVE / LOAD
// ============================================================
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY); if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || s.v !== 3 || !Array.isArray(s.discovered)) return null;
    if (!isFinite(s.x) || !isFinite(s.z)) return null;
    return s;
  } catch (e) { return null; }
}
function saveGame() {
  if (!game.started) return;
  try {
    const s = {
      v: 3, discovered: [...game.discovered], collected: [...game.collected],
      time: atmo.time, day: game.day, x: vehicle.pos.x, z: vehicle.pos.z, heading: vehicle.heading,
      fuel: vehicle.fuel, hull: vehicle.hull, odometer: game.odometer, trail: game.trail.slice(-240),
      weather: weather.targetId, playTime: game.playTime, savedAt: Date.now(),
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch (e) { /* storage unavailable */ }
}
function applySave(s) {
  resetWorldForNewGame();
  game.discovered = new Set(s.discovered.filter((id) => LANDMARK_BY_ID[id]));
  game.discovered.add('station');
  game.collected = new Set(s.collected || []);
  game.day = s.day || 1; game.odometer = s.odometer || 0; game.playTime = s.playTime || 0;
  atmo.time = isFinite(s.time) ? ((s.time % 24) + 24) % 24 : 17.2;
  weather.setWeather(s.weather && WEATHER_BY_ID[s.weather] ? s.weather : 'clear', true, false);
  for (const lm of LANDMARKS) world.setDiscovered(lm.id, game.discovered.has(lm.id));
  for (const c of world.crates) {
    if (game.collected.has(c.idx)) { c.collected = true; c.group.visible = false; }
  }
  vehicle.reset(s.x, s.z, isFinite(s.heading) ? s.heading : 0);
  if (isFinite(s.fuel)) vehicle.fuel = clamp(s.fuel, 5, 100);
  if (isFinite(s.hull)) vehicle.hull = clamp(s.hull, 15, 100);
  game.trail = Array.isArray(s.trail) ? s.trail.slice(-240) : [];
  ui.setProgress([...game.discovered]);
}
function resetWorldForNewGame() {
  for (const lm of LANDMARKS) world.setDiscovered(lm.id, lm.id === 'station');
  for (const c of world.crates) { c.collected = false; c.group.visible = true; }
  for (const b of Object.values(world.beacons)) { /* visuals read discovered flag */ }
}
function startNewGame() {
  resetWorldForNewGame();
  game.discovered = new Set(['station']);
  game.collected = new Set();
  game.day = 1; game.odometer = 0; game.playTime = 0; game.trail = [];
  atmo.time = 17.2;
  weather.setWeather('clear', true, false);
  vehicle.reset(START.x, START.z, START.heading);
  ui.setProgress([...game.discovered]);
}

// ============================================================
//  GAME FLOW
// ============================================================
function setupTitle() {
  // nothing else; title camera handles itself
}
function beginGame(resume) {
  if (game.started) return;
  audio.init();
  audio.startMusic();
  audio.click();
  ui.hideStart();
  if (resume && saveCache) applySave(saveCache); else startNewGame();
  game.started = true;
  game.scan = { id: null, prog: 0, tick: 0 };
  game.modalOpen = game.mapOpen = game.paused = false; game.photo.on = false;
  mode = 'playing';
  camMode = 0; cameraOrbitYaw = 0; cameraOrbitPitch = 0.22; cameraZoom = 9.4; cameraAutoTimer = 0;
  chase.pos.copy(camera.position);
  chase.look.copy(vehicle.pos).add(tmpV.set(0, 1.5, 0));
  chase.fov = 57; camera.fov = 57; camera.updateProjectionMatrix();
  game.fade = 1; game.fadeTarget = 0;
  game.trail = [[vehicle.pos.x, vehicle.pos.z]]; game.trailAcc = 0;
  game.lowFuelWarn = 0; game.allDoneToast = false; game.step = 0;
  ui.setPhotoMode(false);
  $('hud').classList.remove('photo');
  if (ui.hudHidden) ui.toggleHud();
  ui.hideScan();
  ui.showHUD();
  setTimeout(() => {
    if (mode !== 'playing') return;
    ui.showIntro(game.day, formatTime(atmo.time), LANDMARK_BY_ID['station']);
  }, 850);
  saveGame();
}
function restartExpedition() {
  closePause();
  startNewGame();
  game.scan = { id: null, prog: 0, tick: 0 };
  ui.hideScan(); ui.setPhotoMode(false);
  chase.pos.copy(camera.position);
  game.fade = 1; game.fadeTarget = 0;
  game.playTime = 0; game.saveTimer = 0;
  saveGame();
  ui.toast('✦', '新的远征已开始', '第 01 天 · 第七观测站', 'weather', 3000);
  setTimeout(() => { if (mode === 'playing') ui.showIntro(game.day, formatTime(atmo.time), LANDMARK_BY_ID['station']); }, 500);
}
function openPause() {
  if (game.paused || game.modalOpen || game.mapOpen || game.photo.on) return;
  game.paused = true;
  ui.openPause(); audio.click();
}
function closePause() {
  if (!game.paused) return;
  game.paused = false; ui.closePause(); saveGame();
}
function openMap() {
  if (game.mapOpen || game.modalOpen || game.paused || game.photo.on) return;
  game.mapOpen = true; ui.openMap(buildMapState()); audio.click();
}
function closeMap() {
  if (!game.mapOpen) return;
  game.mapOpen = false; ui.closeMap(); audio.click();
}
function startPhoto() {
  if (game.photo.on) return;
  game.photo.on = true;
  game.photoBefore = { pos: camera.position.clone(), fov: camera.fov };
  photo.yaw = cameraOrbitYaw; photo.pitch = clamp(cameraOrbitPitch + 0.06, 0.02, 0.75); photo.dist = cameraZoom * 1.05; photo.lift = 0; photo.fov = 42;
  ui.setPhotoMode(true); audio.click();
}
function exitPhoto() {
  if (!game.photo.on) return;
  game.photo.on = false;
  ui.setPhotoMode(false);
  chase.pos.copy(camera.position);
  chase.look.copy(vehicle.pos).add(tmpV.set(0, 1.5, 0));
  chase.fov = 57;
  audio.click();
}

function completeDiscovery(lm) {
  game.discovered.add(lm.id);
  world.setDiscovered(lm.id, true);
  game.scan.id = null; game.scan.prog = 0;
  ui.hideScan(); ui.setProgress([...game.discovered]);
  game.modalOpen = true;
  audio.chime();
  const idx = LANDMARKS.indexOf(lm) + 1;
  ui.showDiscovery(lm, { alt: heightAt(lm.x, lm.z), seed: idx, lmCount: game.discovered.size, crateCount: game.collected.size });
  game.fadeTarget = 0;
  saveGame();
}
function onDiscoveryClosed() {
  game.modalOpen = false;
  saveGame();
  if (game.discovered.size >= LANDMARKS.length && !game.allDoneToast) {
    game.allDoneToast = true;
    setTimeout(() => {
      ui.toast('✦', '全境测绘完成', '六处地标已全部记录 · 无人区属于你了', 'good', 5200);
    }, 400);
  }
}

function nearestDiscoveredLm() {
  let best = null, bd = 1e9;
  for (const lm of LANDMARKS) {
    if (!game.discovered.has(lm.id)) continue;
    const d = Math.hypot(vehicle.pos.x - lm.x, vehicle.pos.z - lm.z);
    if (d < bd) { bd = d; best = lm; }
  }
  return best || LANDMARK_BY_ID['station'];
}
function isSpotFree(x, z) {
  if (Math.abs(x) > 960 || Math.abs(z) > 960) return false;
  if (heightAt(x, z) < WATER_LEVEL + 0.35) return false;
  for (const c of world.colliders) if (Math.hypot(x - c.x, z - c.z) < c.r + 2.4) return false;
  return true;
}
function rescue() {
  const lm = nearestDiscoveredLm();
  if (lm.id === 'station') {
    vehicle.respawnAt(START.x, START.z, START.heading);
  } else {
    const baseAng = Math.atan2(-lm.x, -lm.z);
    let spot = null;
    for (let r = 24; r <= 46 && !spot; r += 8) {
      for (let k = 0; k < 16; k++) {
        const a = baseAng + (k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.4);
        const x = lm.x + Math.sin(a) * r, z = lm.z + Math.cos(a) * r;
        if (isSpotFree(x, z)) { spot = { x, z }; break; }
      }
    }
    if (!spot) spot = { x: lm.x + 12, z: lm.z + 12 };
    const hd = Math.atan2(lm.x - spot.x, lm.z - spot.z);
    vehicle.respawnAt(spot.x, spot.z, hd);
  }
  vehicle.fuel = Math.max(vehicle.fuel, 38);
  vehicle.hull = Math.min(100, vehicle.hull + 30);
  vehicle.boost = 100;
  cameraOrbitYaw = 0; cameraOrbitPitch = 0.22; cameraZoom = 9.4;
  chase.pos.copy(camera.position); chase.look.copy(vehicle.pos).add(tmpV.set(0, 1.5, 0));
  game.trail.push([vehicle.pos.x, vehicle.pos.z]);
  ui.toast('⚑', '救援已抵达', `已返回 ${lm.name} · 燃油补充至 38%`, 'weather', 3200);
  audio.warn();
  saveGame();
}

// teleport helper for debugging / automation
function teleport(x, z, heading = vehicle.heading) {
  vehicle.reset(x, z, heading);
  const fx = Math.sin(vehicle.heading), fz = Math.cos(vehicle.heading);
  // snap the chase camera behind the new heading so the view doesn't swing across the map
  chase.pos.copy(vehicle.pos).add(tmpV.set(-fx * 10.4, 5.2, -fz * 10.4));
  chase.look.copy(vehicle.pos).add(tmpV2.set(fx * 5.5, 1.6, fz * 5.5));
  chase.fov = 57;
  cameraOrbitYaw = 0;
  game.scan.id = null; game.scan.prog = 0; ui.hideScan();
  game.trail.push([x, z]);
}

// ============================================================
//  CAMERA
// ============================================================
function updateTitleCamera(dt, t) {
  const h = vehicle.heading;
  const fx = Math.sin(h), fz = Math.cos(h);
  const rx = Math.cos(h), rz = -Math.sin(h); // local +X (left)
  const rgt = { x: -rx, z: -rz }; // car's right
  // slow orbit around the parked car
  const ang = Math.sin(t * 0.075) * 0.24 + 0.05;
  let ox = -fx * 9.6 + rgt.x * 3.4, oz = -fz * 9.6 + rgt.z * 3.4;
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const oxr = ox * ca - oz * sa, ozr = ox * sa + oz * ca;
  const height = 2.55 + Math.sin(t * 0.11) * 0.45;
  const cx = vehicle.pos.x + oxr, cz = vehicle.pos.z + ozr;
  camera.position.set(cx, Math.max(vehicle.pos.y + height, heightAt(cx, cz) + 1.3), cz);
  const lookX = vehicle.pos.x + fx * 9.5 - rgt.x * (3.4 + Math.sin(t * 0.06 + 1) * 0.9);
  const lookZ = vehicle.pos.z + fz * 9.5 - rgt.z * (3.4 + Math.sin(t * 0.06 + 1) * 0.9);
  camera.lookAt(lookX, vehicle.pos.y + 2.6 + Math.sin(t * 0.09) * 0.25, lookZ);
  camera.fov = 40; camera.updateProjectionMatrix();
}

function updateGameCamera(dt, env) {
  if (game.photo.on) {
    // cinematic orbit camera, frozen world
    const liftInput = (key('KeyW') || key('ArrowUp') ? 1 : 0) - (key('KeyS') || key('ArrowDown') ? 1 : 0);
    photo.lift = clamp(photo.lift + liftInput * dt * 4.5, -0.5, 18);
    const cy = photo.pitch;
    const hd = vehicle.heading + Math.PI + photo.yaw;
    const hdDist = Math.cos(cy) * photo.dist;
    const tx = vehicle.pos.x, ty = vehicle.pos.y + 1.1 + Math.sin(cy) * photo.dist * 0.55 + photo.lift * 0.6, tz = vehicle.pos.z;
    let px = tx + Math.sin(hd) * hdDist, pz = tz + Math.cos(hd) * hdDist;
    let py = ty + Math.sin(cy) * photo.dist + photo.lift;
    py = Math.max(py, heightAt(px, pz) + 0.7);
    camera.position.lerp(tmpV.set(px, py, pz), 1 - Math.exp(-6 * dt));
    const gy = heightAt(camera.position.x, camera.position.z) + 0.6; if (camera.position.y < gy) camera.position.y = gy;
    camera.lookAt(tx, vehicle.pos.y + 1.15, tz);
    camera.fov = damp(camera.fov, lerp(46, 26, clamp((photo.dist - 4) / 28, 0, 1)), 5, dt);
    camera.updateProjectionMatrix();
    return;
  }
  const h = vehicle.heading;
  const fx = Math.sin(h), fz = Math.cos(h);
  const speedN = clamp(Math.abs(vehicle.speedF) / 46, 0, 1.25);

  if (camMode === 1) {
    // hood cam
    vehicle.root.updateMatrixWorld(true);
    camera.position.set(0, 1.82, 0.88).applyMatrix4(vehicle.body.matrixWorld);
    camera.position.x += Math.sin(performance.now() * 0.043) * 0.006 * speedN;
    camera.position.y += Math.sin(performance.now() * 0.057) * 0.005 * speedN;
    const look = new THREE.Vector3(0, 1.72, 16).applyMatrix4(vehicle.body.matrixWorld);
    camera.lookAt(look);
    camera.fov = damp(camera.fov, 68 + speedN * 9 + (vehicle.boosting ? 4 : 0), 4, dt);
    camera.updateProjectionMatrix();
    chase.pos.copy(camera.position); chase.look.copy(look);
    screenShake.v = Math.max(0, screenShake.v - dt * 2.3);
    return;
  }

  // chase / drone
  const drone = camMode === 2;
  if (cameraAutoTimer > 0) cameraAutoTimer -= dt;
  else if (!dragging) { cameraOrbitYaw = dampAngle(cameraOrbitYaw, 0, 1.4, dt); cameraOrbitPitch = damp(cameraOrbitPitch, drone ? 0.5 : 0.22, 1.0, dt); }
  const yawOff = cameraOrbitYaw + (drone ? 0.62 : 0);
  const dist = (drone ? 19.5 : lerp(8.8, 10.6, clamp(speedN, 0, 1))) * (cameraZoom / 9.4);
  const height = drone ? 8.2 + cameraOrbitPitch * 4.0 : 2.45 + cameraOrbitPitch * 5.3;
  const camYaw = h + Math.PI + yawOff;
  const tx = vehicle.pos.x, ty = vehicle.pos.y + 1.65, tz = vehicle.pos.z;
  let dx = tx + Math.sin(camYaw) * dist, dz = tz + Math.cos(camYaw) * dist, dy = ty + height;
  const gmin = heightAt(dx, dz) + 1.15; if (dy < gmin) dy = gmin;
  if (!game.photo.on) chase.pos.lerp(tmpV.set(dx, dy, dz), 1 - Math.exp(-(drone ? 3.2 : 5.4) * dt));
  const g2 = heightAt(chase.pos.x, chase.pos.z) + 0.95; if (chase.pos.y < g2) chase.pos.y = g2;
  const ahead = drone ? 0.5 : lerp(3.0, 7.4, clamp(speedN, 0, 1));
  const lookTX = tx + fx * ahead, lookTY = vehicle.pos.y + (drone ? 1.0 : 1.6), lookTZ = tz + fz * ahead;
  chase.look.lerp(tmpV2.set(lookTX, lookTY, lookTZ), 1 - Math.exp(-7.5 * dt));

  // shake
  screenShake.v = Math.max(0, screenShake.v - dt * 2.2);
  screenShake.land = Math.max(0, screenShake.land - dt * 2.6);
  const t = performance.now() * 0.001;
  const roughK = vehicle.airborne ? 0 : (vehicle.surfaceType === 3 || vehicle.surfaceType === 1 || vehicle.surfaceType === 7 ? 0.8 : vehicle.surfaceType === 4 ? 0.55 : 0.32);
  const vib = (speedN * 0.016 + speedN * roughK * 0.024) * (drone ? 0.3 : 1);
  const amp = (vib + screenShake.v * 0.28 + screenShake.land * 0.22) * (drone ? 0.5 : 1);
  camera.position.set(
    chase.pos.x + Math.sin(t * 37.1) * amp,
    chase.pos.y + Math.sin(t * 43.7 + 1.3) * amp * 0.9,
    chase.pos.z + Math.sin(t * 31.3 + 2.1) * amp
  );
  camera.lookAt(chase.look.x + Math.sin(t * 29.1) * amp * 0.5, chase.look.y + Math.sin(t * 34.3) * amp * 0.4, chase.look.z);
  const targetFov = (drone ? 48 : 57) + speedN * 11 + (vehicle.boosting ? 5 : 0) + (vehicle.airborne ? 2 : 0);
  chase.fov = damp(chase.fov, targetFov, 3.5, dt);
  camera.fov = chase.fov;
  camera.updateProjectionMatrix();
}

function updateWaterFX(dt, env) {
  if (!water) return;
  const p = vehicle.pos;
  const nearLake = Math.hypot(p.x - 60, p.z - 600) < 760;
  const nearCanyon = p.x > -790 && p.x < -300 && p.z > 40 && p.z < 910;
  water.visible = nearLake || nearCanyon;
  if (!water.visible) return;
  const u = water.material.uniforms;
  u.uTime.value += dt;
  u.uWind.value = weather.params.wind;
  if (u.uSunDir) {
    if (env.sunElev > -0.03) u.uSunDir.value.copy(env.sunDir); else u.uSunDir.value.copy(env.moonDir);
    const sc = env.sunElev > -0.03 ? 1 : 0.32;
    u.uSunColor.value.copy(atmo.uniforms.uSunColor.value).multiplyScalar(sc);
    u.uDeepColor.value.setRGB(lerp(0.004, 0.012, env.daylight), lerp(0.016, 0.075, env.daylight), lerp(0.028, 0.095, env.daylight));
    u.color.value.setRGB(lerp(0.42, 0.88, env.daylight), lerp(0.5, 0.93, env.daylight), lerp(0.62, 0.97, env.daylight));
    u.uSkyTint.value.copy(env.horizon).multiplyScalar(0.35);
  }
}

function updateBackdropTint(env) {
  const mat = terrain && terrain.backdrop && terrain.backdrop.material;
  if (!mat) return;
  const day = env.daylight, g = env.golden, night = env.night;
  // MeshBasicMaterial: colour acts as a light multiplier for the distant ranges
  const k = 0.085 + 0.915 * day * (0.62 + 0.38 * env.brightness);
  const r = k * (1 + g * 0.38 + night * 0.02);
  const gg = k * (1 + g * 0.10 + night * 0.04) + night * 0.012;
  const b = k * (1 - g * 0.10) + night * 0.03;
  mat.color.setRGB(r, gg, b);
}

function updatePost(dt, env, speedKmh) {
  const u = postfx.u;
  game.fade = damp(game.fade, game.fadeTarget, 2.4, dt);
  const speedN = clamp(speedKmh / 155, 0, 1.2);
  const photoOn = game.photo.on;
  u.uSpeed.value = photoOn ? 0 : clamp(speedN * 1.15 + (vehicle.boosting ? 0.18 : 0), 0, 1.25);
  u.uVignette.value = damp(u.uVignette.value, photoOn ? 0.34 : 0.58, 4, dt);
  u.uLetterbox.value = damp(u.uLetterbox.value, photoOn ? 0.088 : 0, 5.5, dt);
  u.uFade.value = clamp(game.fade, 0, 1);
  u.uFadeColor.value.set('#05090d');
  u.uFlash.value = weather.flash * 0.5;
  u.uWet.value = damp(u.uWet.value, clamp(weather.params.rain * 0.85, 0, 1), 1.2, dt);
  u.uWarmth.value = env.golden;
  u.uGrain.value = photoOn ? 0.025 : 0.036;
  u.uCA.value = photoOn ? 0.22 : 0.36;
  postfx.bloomPass.strength = damp(postfx.bloomPass.strength, 0.28 + env.night * 0.18 + env.golden * 0.07 + (photoOn ? 0.04 : 0), 2.5, dt);
  // keep fade uniform synced to blockout during boot->title? nothing
}

// ============================================================
//  GAMEPLAY UPDATE
// ============================================================
function updateGameplay(simDt, dt, env) {
  // fuel consumption
  const burn = 0.03 + vehicle.throttle * 0.10 + (vehicle.boosting ? 0.15 : 0);
  vehicle.fuel = Math.max(0, vehicle.fuel - burn * simDt);
  if (vehicle.fuel < 15 && game.lowFuelWarn <= 0) {
    game.lowFuelWarn = 24;
    ui.toast('⛽', '燃油不足', '寻找补给箱，或按 R 呼叫救援', 'weather', 3600);
  }
  game.lowFuelWarn -= simDt;

  // odometer & trail
  const dist = Math.abs(vehicle.speedF) * simDt;
  game.odometer += dist; game.trailAcc += dist;
  if (game.trailAcc > 7.5) {
    game.trailAcc = 0; game.trail.push([vehicle.pos.x, vehicle.pos.z]);
    if (game.trail.length > 1500) game.trail.shift();
  }
  game.playTime += simDt;
  game.saveTimer += simDt;
  if (game.saveTimer > 7) { game.saveTimer = 0; saveGame(); }

  // crates
  for (const c of world.crates) {
    if (game.collected.has(c.idx)) continue;
    const dx = vehicle.pos.x - c.x, dz = vehicle.pos.z - c.z;
    if (dx * dx + dz * dz < 4.9 * 4.9 && Math.abs(vehicle.pos.y - c.baseY) < 6) {
      if (world.collectCrate(c.idx)) {
        game.collected.add(c.idx);
        vehicle.fuel = Math.min(100, vehicle.fuel + 30);
        vehicle.hull = Math.min(100, vehicle.hull + 22);
        vehicle.boost = 100;
        audio.pickup();
        ui.toast('▣', `补给箱 ${game.collected.size} / ${CRATES.length}`, '+30 燃油 · +22 车体 · 涡轮已充满', 'good', 3000);
        if (game.collected.size === CRATES.length) setTimeout(() => ui.toast('✦', '全部补给已回收', '无人区的每个角落都被你翻了一遍', 'good', 4200), 700);
        saveGame();
      }
    }
  }

  // scanning
  let target = null;
  for (const lm of LANDMARKS) {
    if (game.discovered.has(lm.id)) continue;
    const d = Math.hypot(vehicle.pos.x - lm.x, vehicle.pos.z - lm.z);
    if (d < lm.radius * 0.84) { target = lm; break; }
  }
  if (target) {
    if (game.scan.id !== target.id) { game.scan.id = target.id; game.scan.prog = 0; game.scan.tick = 0; }
    const speedK = clamp(Math.abs(vehicle.speedF) / 34, 0, 1);
    const rate = 0.33 + 0.24 * (1 - speedK) - (vehicle.airborne ? 0.2 : 0);
    game.scan.prog += rate * simDt;
    game.scan.tick -= simDt;
    if (game.scan.tick <= 0) { game.scan.tick = 0.32; audio.scanTick(); }
    ui.showScan(target.name, target.en, clamp(game.scan.prog, 0, 1), target.accent);
    if (game.scan.prog >= 1) { completeDiscovery(target); return; }
  } else if (game.scan.id) {
    game.scan.prog -= simDt * 0.3;
    if (game.scan.prog <= 0) { game.scan.id = null; ui.hideScan(); }
    else { const lm = LANDMARK_BY_ID[game.scan.id]; ui.showScan(lm.name, lm.en, game.scan.prog, lm.accent); }
  }

  // boundary
  const edge = Math.max(Math.abs(vehicle.pos.x), Math.abs(vehicle.pos.z));
  const b = edge > 962;
  if (b !== game.boundary) { game.boundary = b; ui.setBoundary(b); }
}

function buildMapState() {
  const px = vehicle.pos.x, pz = vehicle.pos.z;
  const lms = LANDMARKS.map((lm) => ({
    ...lm, discovered: game.discovered.has(lm.id),
    dist: Math.hypot(lm.x - px, lm.z - pz), bearing: bearingOf(lm.x - px, lm.z - pz),
  }));
  return {
    x: px, z: pz, heading: vehicle.heading, discovered: [...game.discovered],
    landmarks: lms, crates: world.crates.map((c) => ({ x: c.x, z: c.z, collected: game.collected.has(c.idx), near: Math.hypot(c.x - px, c.z - pz) < 120 })),
    trail: game.trail, odometer: game.odometer, crateCount: game.collected.size, showCrateHints: true,
  };
}

function updateHUD(env, dt) {
  if (game.photo.on || game.mapOpen) return;
  const px = vehicle.pos.x, pz = vehicle.pos.z;
  const f = { x: Math.sin(vehicle.heading), z: Math.cos(vehicle.heading) };
  const headingDeg = bearingOf(f.x, f.z);

  // objective + markers
  let nearest = null, nd = 1e9;
  for (const lm of LANDMARKS) {
    if (game.discovered.has(lm.id)) continue;
    const d = Math.hypot(lm.x - px, lm.z - pz);
    if (d < nd) { nd = d; nearest = lm; }
  }
  const markers = [];
  for (const lm of LANDMARKS) {
    const d = Math.hypot(lm.x - px, lm.z - pz);
    if (lm.id === 'station' && game.discovered.has('station') && d > 140) continue;
    const b = bearingOf(lm.x - px, lm.z - pz);
    const disc = game.discovered.has(lm.id);
    markers.push({ bearing: b, color: lm.accent, discovered: disc, dim: disc && lm.id !== 'station', label: disc ? lm.name + '' : fmtComp(d), index: lm.index });
  }
  ui.drawCompass(headingDeg, markers);

  if (nearest) {
    const hint = `向${bearingLabel(bearingOf(nearest.x - px, nearest.z - pz))}方向前进 · ${nearest.tagline}`;
    ui.updateObjective({ id: nearest.id, lm: nearest, dist: nd, hint });
  } else {
    ui.updateObjective(null);
  }

  // env
  const base = 5 + 8 * Math.sin((atmo.time - 9) / 12 * Math.PI);
  let temp = base + weather.params.temp;
  const m = masksAt(px, pz);
  if (m.mm > 0.35) temp -= 5;
  if (m.lakeE < 1.15) temp -= 1.5;
  if (m.gb > 0.45) temp += 1.5;
  const alt = 2900 + vehicle.pos.y * 12.5;
  ui.updateEnv(atmo.time, weather.targetId, WEATHER_BY_ID[weather.targetId].name, temp, alt);

  // gauge
  ui.drawGauge({
    speedKmh: vehicle.speedKmh, rpmNorm: vehicle.rpmNorm, gear: vehicle.gear, boost: vehicle.boost, fuel: vehicle.fuel,
    handbrake: vehicle.handbrake, boosting: vehicle.boosting, surfaceLabel: vehicle.surfaceDef.label,
  });

  // minimap
  const lmState = LANDMARKS.map((lm) => ({ x: lm.x, z: lm.z, accent: lm.accent, discovered: game.discovered.has(lm.id), index: lm.index }));
  ui.drawMinimap({ x: px, z: pz, heading: vehicle.heading, range: 225, trail: game.trail, landmarks: lmState, crates: world.crates.map((c) => ({ x: c.x, z: c.z, collected: game.collected.has(c.idx) })) });

  const cs = `X ${String(Math.round(px)).padStart(4, '0')} · Z ${String(Math.round(pz)).padStart(4, '0')}`;
  if (ui._envCache.coord !== cs) { ui._envCache.coord = cs; $('coord-text').textContent = cs; }
  const reg = surfaceDef(surfaceAt(px, pz, vehicle.pos.y)).short;
  if (ui._envCache.reg !== reg) { ui._envCache.reg = reg; $('mm-region').textContent = reg; }
}
function fmtComp(m) { return m >= 1000 ? (m / 1000).toFixed(1) + 'k' : Math.round(m) + 'm'; }

// ============================================================
//  MAIN LOOP
// ============================================================
let fpsAvg = 60;
function loop(now) {
  requestAnimationFrame(loop);
  if (mode === 'boot') { lastNow = now; return; }
  if (window.__MANUAL__) { lastNow = now; return; }
  let dt = (now - lastNow) / 1000; lastNow = now;
  if (!isFinite(dt) || dt <= 0) dt = 0.016;
  dt = Math.min(dt, 0.05);
  stepGame(dt, performance.now() * 0.001);
}
function stepGame(dt, t) {
  focusVec.set(vehicle.pos.x, vehicle.pos.y, vehicle.pos.z);

  if (mode === 'title') {
    weather.update(0, camera.position, vehicle.pos, 0);
    const env = atmo.update(dt, atmo.time, weather.params, focusVec);
    weather.setEnvLight(env);
    updateBackdropTint(env);
    updateTitleCamera(dt, t);
    vehicle.updateLights(dt, env, weather.params);
    world.update(dt, t, env, vehicle.pos, weather.params.wind);
    updateWaterFX(dt, env);
    camera.updateMatrixWorld();
    terrain.updateVisibility(camera.position.x, camera.position.z, 920);
    updatePost(dt, env, 0);
    postfx.u.uLetterbox.value = 0;
    postfx.render(dt);
    return;
  }

  // ---- playing ----
  const overPaused = game.modalOpen || game.mapOpen || game.paused;
  const frozen = overPaused || game.photo.on;
  const simRun = !frozen;
  const simDt = simRun ? dt : 0;
  const input = {
    throttle: key('KeyW') || key('ArrowUp') ? 1 : 0,
    brake: key('KeyS') || key('ArrowDown') ? 1 : 0,
    steer: (key('KeyA') || key('ArrowLeft') ? 1 : 0) - (key('KeyD') || key('ArrowRight') ? 1 : 0),
    handbrake: !!key('Space'),
    boost: !!(key('ShiftLeft') || key('ShiftRight')),
  };

  if (simRun) {
    const tf = key('KeyT') ? 7 : 1;
    atmo.time += simDt * atmo.timeScale * tf;
    if (atmo.time >= 24) {
      atmo.time -= 24; game.day++;
      ui.toast('☀', `第 ${String(game.day).padStart(2, '0')} 天`, '新的黎明 · A NEW DAWN', 'weather', 4000);
    }
    weather.update(simDt, camera.position, vehicle.pos, 1);
  } else {
    weather.update(0, camera.position, vehicle.pos, 0);
  }
  const env = atmo.update(dt, atmo.time, weather.params, focusVec);
  weather.setEnvLight(env);
  updateBackdropTint(env);

  if (simRun) {
    vehicle.update(simDt, input, env, weather.params);
    updateGameplay(simDt, dt, env);
  }
  vehicle.updateLights(dt, env, weather.params);
  if (simRun) particles.update(simDt);
  const worldDt = overPaused ? 0 : dt;
  world.update(worldDt, t, env, vehicle.pos, weather.params.wind);

  updateGameCamera(dt, env);
  camera.updateMatrixWorld();
  updateWaterFX(overPaused ? 0 : dt, env);
  terrain.updateVisibility(camera.position.x, camera.position.z, 900);
  updatePost(dt, env, simRun ? vehicle.speedKmh : 0);
  if (game.started) updateHUD(env, dt);

  audio.update(dt, {
    active: simRun, rpm: vehicle.rpmNorm, throttle: simRun ? vehicle.throttle : 0, speed: simRun ? vehicle.speedKmh : 0,
    boosting: vehicle.boosting && simRun, grounded: !vehicle.airborne, surfaceRough: vehicle.surfaceType === 1 || vehicle.surfaceType === 7 ? 1 : vehicle.surfaceType === 3 || vehicle.surfaceType === 4 ? 0.6 : 0.3,
    weather: weather.params,
  });

  if (window.__PRE_RENDER__) window.__PRE_RENDER__(dt);
  postfx.render(dt);
}

// start
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { init().catch(onInitError); });
else init().catch(onInitError);

function onInitError(err) {
  console.error('[NML] init failed', err);
  const label = $('boot-label');
  if (label) {
    label.textContent = '初始化失败：' + (err && err.message ? err.message : err) + ' — 请刷新或更换支持 WebGL2 的浏览器';
    label.style.color = '#ff8f6b';
  }
  window.__NML_ERROR__ = String(err && err.stack || err);
}
