import * as THREE from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// frame-rate independent damping
export const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
export const angleDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const dampAngle = (a, b, lambda, dt) => a + angleDiff(a, b) * (1 - Math.exp(-lambda * dt));

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function canvasTexture(canvas, { srgb = true, repeat = null, aniso = 4, clampEdge = false } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat[0], repeat[1]); }
  if (clampEdge) { tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; }
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

// soft radial glow sprite texture
export function makeGlowTexture(size = 128, inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.55)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvasTexture(c, { srgb: false });
}

export function makeTextTexture(text, {
  w = 1024, h = 256, bg = 'rgba(0,0,0,0)', color = '#f2ede2', font = '700 120px "Barlow Condensed", "Microsoft YaHei", sans-serif',
  align = 'center', baseline = 'middle', letterSpacing = '0px', stroke = null, sub = null, subFont = '500 36px "JetBrains Mono", monospace', subColor = '#ffb057', padX = 0,
} = {}) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  if (bg !== 'none') { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
  ctx.textAlign = align; ctx.textBaseline = baseline;
  try { ctx.letterSpacing = letterSpacing; } catch (e) { /* older canvas */ }
  ctx.font = font;
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 4; ctx.strokeText(text, align === 'center' ? w / 2 : padX, sub ? h * 0.42 : h / 2); }
  ctx.fillStyle = color;
  ctx.fillText(text, align === 'center' ? w / 2 : padX, sub ? h * 0.42 : h / 2);
  if (sub) {
    ctx.font = subFont; ctx.fillStyle = subColor;
    ctx.fillText(sub, align === 'center' ? w / 2 : padX, h * 0.78);
  }
  return canvasTexture(c, { clampEdge: true });
}

// small deterministic hash noise for shader-like effects on CPU
export function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function formatTime(hours) {
  const h = ((hours % 24) + 24) % 24;
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
    }
  });
}
