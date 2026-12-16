// ============================================================
//  ui.js — HUD, compass, dashboard, minimap, map, modals
// ============================================================
import { LANDMARKS, CRATES, WORLD, HALF } from './config.js';
import { clamp, formatTime } from './utils.js';

const WX_ICON = { clear: '☀', cloudy: '☁', fog: '≡', rain: '☂', snow: '❄', sandstorm: '≋' };
const $ = (id) => document.getElementById(id);

function fmtDist(m) {
  if (m >= 1000) return (m / 1000).toFixed(m >= 10000 ? 0 : 1) + ' KM';
  return Math.round(m) + ' M';
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.mapCanvas = null;
    this.discoveryOpen = false;
    this.mapOpen = false;
    this.pausedOpen = false;
    this.photoOn = false;
    this.hudHidden = false;
    this._envCache = {};
    this._lastToasts = [];
    this._dotsBuilt = false;
    this.buildProgressDots();
    this.bind();
  }

  bind() {
    $('btn-start').addEventListener('click', () => this.h.onStart && this.h.onStart(false));
    $('btn-continue').addEventListener('click', () => this.h.onStart && this.h.onStart(true));
    $('btn-resume').addEventListener('click', () => this.h.onResume && this.h.onResume());
    $('btn-mute').addEventListener('click', () => {
      const m = this.h.onToggleMute && this.h.onToggleMute();
      $('btn-mute').querySelector('.btn-label').textContent = m ? '声音：关闭' : '声音：开启';
    });
    $('btn-restart').addEventListener('click', () => this.h.onRestart && this.h.onRestart());
    $('map-close').addEventListener('click', () => this.h.onCloseMap && this.h.onCloseMap());
    $('disc-close').addEventListener('click', () => this.closeDiscovery());
    $('discovery-modal').addEventListener('click', (e) => { if (e.target.id === 'discovery-modal') this.closeDiscovery(); });
    window.addEventListener('keydown', (e) => {
      if (this.discoveryOpen && (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape')) {
        e.preventDefault(); e.stopPropagation(); this.closeDiscovery();
      }
    }, true);
  }

  setMapCanvas(c) { this.mapCanvas = c; }

  buildProgressDots() {
    const wrap = $('prog-dots'); wrap.innerHTML = '';
    for (let i = 0; i < LANDMARKS.length; i++) wrap.appendChild(document.createElement('i'));
    this._dotsBuilt = true;
  }

  // ---------------- boot / start ----------------
  setLoading(p, label) {
    $('boot-fill').style.width = Math.round(clamp(p, 0, 1) * 100) + '%';
    if (label) $('boot-label').textContent = label;
  }
  finishBoot() {
    const b = $('boot'); b.classList.add('done');
    setTimeout(() => { b.style.display = 'none'; }, 850);
  }
  showStart(hasSave, meta) {
    const el = $('start-screen');
    el.classList.remove('hidden');
    $('btn-continue').classList.toggle('hidden', !hasSave);
    if (hasSave && meta) $('continue-meta').textContent = meta;
    requestAnimationFrame(() => el.classList.add('show'));
  }
  hideStart() {
    const el = $('start-screen');
    el.classList.remove('show');
    setTimeout(() => el.classList.add('hidden'), 650);
  }
  showHUD() {
    const el = $('hud'); el.classList.remove('hidden');
    requestAnimationFrame(() => el.classList.add('show'));
  }
  hideHUD() { $('hud').classList.add('hidden'); $('hud').classList.remove('show'); }

  // ---------------- toasts ----------------
  toast(icon, title, text = '', cls = '', dur = 3400) {
    const stack = $('toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + cls;
    el.innerHTML = `<span class="t-ico">${icon}</span><span class="t-title">${title}</span>${text ? `<span class="t-text">${text}</span>` : ''}`;
    stack.appendChild(el);
    while (stack.children.length > 4) stack.removeChild(stack.firstChild);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 480); }, dur);
  }
  weatherToast(w) {
    this.toast(WX_ICON[w.id] || '☀', `天气变化 · ${w.name}`, w.en, 'weather', 4200);
  }

  // ---------------- env / objective ----------------
  updateEnv(time, weatherId, weatherName, temp, alt) {
    const ts = formatTime(time);
    const c = this._envCache;
    if (c.ts !== ts) { c.ts = ts; $('env-time').textContent = ts; }
    if (c.wx !== weatherId) {
      c.wx = weatherId; $('env-weather').textContent = weatherName; $('env-wx-icon').textContent = WX_ICON[weatherId] || '☀';
    }
    const tt = `${Math.round(temp)}°C`; if (c.tt !== tt) { c.tt = tt; $('env-temp').textContent = tt; }
    const aa = `海拔 ${Math.round(alt)}M`; if (c.aa !== aa) { c.aa = aa; $('env-alt').textContent = aa; }
  }
  updateObjective(obj) {
    if (obj) {
      if (this._envCache.obj !== obj.id) {
        this._envCache.obj = obj.id;
        $('obj-region').textContent = obj.lm.region;
        $('obj-name').textContent = obj.lm.name;
        $('obj-en').textContent = obj.lm.en;
      }
      const d = fmtDist(obj.dist);
      if (this._envCache.objd !== d) { this._envCache.objd = d; $('obj-dist').textContent = d; }
      if (this._envCache.objh !== obj.hint) { this._envCache.objh = obj.hint; $('obj-hint').textContent = obj.hint; }
      $('objective-card').style.opacity = 1;
    } else {
      if (this._envCache.obj !== 'done') {
        this._envCache.obj = 'done';
        $('obj-region').textContent = '全境测绘完成';
        $('obj-name').textContent = '自由探索';
        $('obj-en').textContent = 'FREE ROAM';
        $('obj-dist').textContent = '∞';
        $('obj-hint').textContent = '去地图边缘看看，或等待一场暴风雪';
      }
    }
  }
  setProgress(discoveredIds) {
    const dots = $('prog-dots').children;
    let n = 0;
    LANDMARKS.forEach((l, i) => {
      const on = discoveredIds.includes(l.id); if (on) n++;
      dots[i].className = on ? 'on' : '';
    });
    $('prog-text').textContent = `${String(n).padStart(2, '0')} / ${String(LANDMARKS.length).padStart(2, '0')}`;
  }

  // ---------------- compass ----------------
  drawCompass(headingDeg, markers) {
    const cv = $('compass'); if (!cv || cv.offsetParent === null) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(240, cv.clientWidth), H = 64;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, span = 62, ppd = (W * 0.5 - 26) / span;
    const norm = (d) => ((d % 360) + 360) % 360;
    const diffOf = (deg) => { let d = norm(deg - headingDeg); if (d > 180) d -= 360; return d; };

    // baseline gradient
    const bg = ctx.createLinearGradient(0, 0, W, 0);
    bg.addColorStop(0, 'rgba(8,12,17,0)'); bg.addColorStop(0.16, 'rgba(8,12,17,0.42)'); bg.addColorStop(0.84, 'rgba(8,12,17,0.42)'); bg.addColorStop(1, 'rgba(8,12,17,0)');
    ctx.fillStyle = bg; ctx.fillRect(0, 8, W, 44);
    const line = ctx.createLinearGradient(0, 0, W, 0);
    line.addColorStop(0, 'rgba(242,234,217,0)'); line.addColorStop(0.2, 'rgba(242,234,217,0.24)'); line.addColorStop(0.8, 'rgba(242,234,217,0.24)'); line.addColorStop(1, 'rgba(242,234,217,0)');
    ctx.fillStyle = line; ctx.fillRect(0, 38, W, 1);

    // ticks
    const start = Math.floor((headingDeg - span) / 5) * 5;
    for (let d = start; d <= headingDeg + span; d += 5) {
      const diff = diffOf(d); const x = cx + diff * ppd; const fade = 1 - Math.pow(Math.abs(diff) / span, 2.4);
      const dd = norm(d);
      const major = dd % 15 === 0, card = dd % 90 === 0;
      ctx.globalAlpha = clamp(fade, 0, 1);
      ctx.fillStyle = card ? '#ffb057' : 'rgba(242,234,217,0.78)';
      const th = card ? 13 : major ? 9 : 4;
      ctx.fillRect(x - 0.75, card ? 17 : 38 - th + 0, 1.5, th);
      if (card) {
        ctx.font = '600 15px "Barlow Condensed", "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = dd === 180 ? '#ffb057' : '#f2ead9';
        ctx.fillText(['N', 'E', 'S', 'W'][dd / 90], x, 11);
      } else if (major) {
        ctx.font = '500 9px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(242,234,217,0.62)';
        ctx.fillText(String(dd).padStart(3, '0'), x, 26);
      }
    }
    ctx.globalAlpha = 1;
    // center pointer
    ctx.fillStyle = '#ff7a2f';
    ctx.beginPath(); ctx.moveTo(cx, 44); ctx.lineTo(cx - 5, 52); ctx.lineTo(cx + 5, 52); ctx.closePath(); ctx.fill();
    ctx.shadowColor = 'rgba(255,122,47,0.9)'; ctx.shadowBlur = 10; ctx.fill(); ctx.shadowBlur = 0;

    // markers
    if (markers) {
      const sorted = markers.slice().sort((a, b) => Math.abs(a.bearing - headingDeg) - Math.abs(b.bearing - headingDeg));
      let lastL = -999, lastR = -999;
      for (const m of sorted) {
        let diff = norm(m.bearing - headingDeg); if (diff > 180) diff -= 360;
        const off = Math.abs(diff) > span;
        const dd = clamp(diff, -span, span);
        const x = cx + dd * ppd;
        // avoid overlapping labels on same side
        if (!off && x - lastL < 56) continue;
        lastL = x;
        ctx.globalAlpha = off ? 0.55 : (m.dim ? 0.6 : 1);
        const y = 45;
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = m.color || '#ffb057';
        if (m.discovered) { ctx.strokeStyle = m.color || '#ffb057'; ctx.lineWidth = 1.5; ctx.strokeRect(-3.5, -3.5, 7, 7); }
        else { ctx.shadowColor = m.color || '#ffb057'; ctx.shadowBlur = 8; ctx.fillRect(-3.5, -3.5, 7, 7); ctx.shadowBlur = 0; }
        ctx.restore();
        ctx.font = '500 9px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(242,234,217,0.86)';
        ctx.fillText(m.label, x, 58);
      }
      ctx.globalAlpha = 1;
    }
  }

  // ---------------- dashboard gauge ----------------
  drawGauge(s) {
    const cv = $('gauge'); if (!cv || cv.offsetParent === null) return;
    const ctx = cv.getContext('2d');
    const LW = 390, LH = 250, sc = cv.width / LW;
    ctx.setTransform(sc, 0, 0, sc, 0, 0);
    ctx.clearRect(0, 0, LW, LH);
    const kmh = Math.round(Math.abs(s.speedKmh));
    // speed number
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f5eedf';
    ctx.font = '600 108px "Barlow Condensed", sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 12;
    const spd = String(kmh).padStart(2, '0');
    ctx.fillText(spd, 22, 110);
    ctx.shadowBlur = 0;
    const sw = ctx.measureText(spd).width;
    ctx.font = '500 11px "JetBrains Mono", monospace'; ctx.fillStyle = 'rgba(242,234,217,0.62)';
    ctx.fillText('KM/H', 30, 132);
    // gear pill
    const gx = Math.round(30 + Math.max(0, sw - 78) + 6);
    const gx2 = 24 + Math.min(sw + 44, 190);
    roundRect(ctx, gx2 - 46, 86, 46, 30, 7);
    ctx.fillStyle = s.boosting ? 'rgba(255,122,47,0.22)' : 'rgba(255,255,255,0.07)'; ctx.fill();
    ctx.strokeStyle = s.boosting ? '#ff7a2f' : 'rgba(242,234,217,0.28)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = s.boosting ? '#ffb057' : '#f2ead9';
    ctx.font = '600 20px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(s.gear < 0 ? 'R' : String(s.gear), gx2 - 23, 102);
    // 4WD + surface
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '600 10px "JetBrains Mono", monospace'; ctx.fillStyle = s.handbrake ? '#ff7a2f' : '#9fe2f0';
    ctx.fillText(s.handbrake ? 'HANDBRAKE' : '4WD · LOCK', 26, 146);
    ctx.fillStyle = 'rgba(242,234,217,0.62)'; ctx.font = '500 11px "Microsoft YaHei", sans-serif';
    ctx.fillText(s.surfaceLabel || '', 26, 166);

    // tach arc
    const cx = 300, cy = 116, R = 68;
    const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22; // 140%..400% in canvas coords: start lower-left, sweep clockwise
    ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(242,234,217,0.11)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1); ctx.stroke();
    // ticks
    for (let i = 0; i <= 8; i++) {
      const t = i / 8; const a = a0 + (a1 - a0) * t;
      const r1 = R - 8, r2 = R - (i % 2 === 0 ? 16 : 12);
      ctx.strokeStyle = i >= 7 ? 'rgba(255,90,60,0.75)' : 'rgba(242,234,217,0.4)'; ctx.lineWidth = i % 2 === 0 ? 1.8 : 1;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke();
    }
    // redline arc
    const rl0 = a0 + (a1 - a0) * 0.84;
    ctx.strokeStyle = 'rgba(255,72,48,0.75)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, cy, R + 6, rl0, a1); ctx.stroke();
    // active rpm arc with segments
    const rpm = clamp(s.rpmNorm / 1.04, 0, 1);
    const segs = 40;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 0.78) / segs;
      if (t0 >= rpm) break;
      const tt = Math.min(t1, rpm);
      const aS = a0 + (a1 - a0) * t0, aE = a0 + (a1 - a0) * tt;
      ctx.strokeStyle = t0 < 0.6 ? '#f2ead9' : t0 < 0.82 ? '#ffb057' : '#ff5a36';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(cx, cy, R, aS, aE); ctx.stroke();
    }
    // needle dot
    const na = a0 + (a1 - a0) * rpm;
    ctx.shadowColor = s.rpmNorm > 0.82 ? '#ff5a36' : '#ffb057'; ctx.shadowBlur = 14;
    ctx.fillStyle = s.rpmNorm > 0.82 ? '#ff6a44' : '#ffcf8a';
    ctx.beginPath(); ctx.arc(cx + Math.cos(na) * R, cy + Math.sin(na) * R, 4.2, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    // turbo outer arc
    const b0 = -Math.PI * 0.42, b1 = -Math.PI * 0.08 + Math.PI * 2 * 0; // small outer arc top right? use lower arc
    const boostP = clamp(s.boost / 100, 0, 1);
    ctx.strokeStyle = 'rgba(159,226,240,0.15)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, R + 15, Math.PI * 0.62, Math.PI * 0.98); ctx.stroke();
    ctx.strokeStyle = s.boosting ? '#bff1fb' : 'rgba(159,226,240,0.82)'; ctx.lineWidth = 3;
    if (boostP > 0.01) { ctx.beginPath(); ctx.arc(cx, cy, R + 15, Math.PI * 0.62, Math.PI * 0.62 + (Math.PI * 0.36) * boostP); ctx.stroke(); }
    ctx.lineCap = 'butt';
    // tach center text
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2ead9'; ctx.font = '600 46px "Barlow Condensed", sans-serif';
    ctx.fillText(s.gear < 0 ? 'R' : String(s.gear), cx, cy - 4);
    ctx.fillStyle = 'rgba(242,234,217,0.55)'; ctx.font = '500 8.5px "JetBrains Mono", monospace';
    ctx.fillText('×1000 RPM', cx, cy + 28);

    // bars
    const barX = 24, barW = 200, barH = 5;
    const drawBar = (label, value, y, color, glow, warn) => {
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '500 9px "JetBrains Mono", monospace'; ctx.fillStyle = 'rgba(242,234,217,0.6)';
      ctx.fillText(label, barX, y);
      ctx.textAlign = 'right'; ctx.fillStyle = warn ? '#ff6b4a' : 'rgba(242,234,217,0.86)';
      ctx.fillText(Math.round(value) + '%', barX + barW, y);
      roundRect(ctx, barX, y + 9, barW, barH, 2.5); ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill();
      const w = Math.max(0, barW * clamp(value / 100, 0, 1));
      if (w > 1) {
        roundRect(ctx, barX, y + 9, w, barH, 2.5);
        ctx.fillStyle = color; if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 10; } ctx.fill(); ctx.shadowBlur = 0;
      }
    };
    drawBar('TURBO', s.boost, 195, s.boosting ? '#c9f4fd' : '#7fd6ea', 'rgba(127,214,234,0.7)', false);
    const low = s.fuel < 20;
    drawBar('FUEL', s.fuel, 219, low ? '#ff5a36' : '#ffbf6e', low ? 'rgba(255,90,54,0.7)' : null, low);
  }

  // ---------------- minimap ----------------
  worldToMapPx(x, z, size) { return [(x + HALF) / WORLD * size, (z + HALF) / WORLD * size]; }

  drawMinimap(state) {
    const cv = $('minimap'); if (!cv || cv.offsetParent === null) return;
    const ctx = cv.getContext('2d');
    const S = 220, sc = cv.width / S;
    ctx.setTransform(sc, 0, 0, sc, 0, 0);
    ctx.clearRect(0, 0, S, S);
    const cx = S / 2, cy = S / 2, range = state.range || 235, ppm = S / (range * 2);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, S / 2 - 1, 0, 7); ctx.clip();
    ctx.fillStyle = '#0d161d'; ctx.fillRect(0, 0, S, S);
    if (this.mapCanvas) {
      const ms = this.mapCanvas.width;
      const [mx, my] = this.worldToMapPx(state.x - range, state.z - range, ms);
      const w = 2 * range / WORLD * ms;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.mapCanvas, mx, my, w, w, 0, 0, S, S);
    }
    // darken slightly for contrast
    ctx.fillStyle = 'rgba(6,12,16,0.2)'; ctx.fillRect(0, 0, S, S);
    // subtle concentric rings
    ctx.strokeStyle = 'rgba(255,255,255,0.09)'; ctx.lineWidth = 1;
    for (const rr of [55, 100].map((v) => v / 220 * S * 0.92)) { ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 7); ctx.stroke(); }
    // trail
    if (state.trail && state.trail.length > 1) {
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(20,14,8,0.4)'; ctx.lineWidth = 4;
      ctx.beginPath();
      let started = false;
      for (const p of state.trail) {
        const lx = cx + (p[0] - state.x) * ppm, ly = cy + (p[1] - state.z) * ppm;
        if (Math.abs(lx - cx) > S || Math.abs(ly - cy) > S) { started = false; continue; }
        if (!started) { ctx.moveTo(lx, ly); started = true; } else ctx.lineTo(lx, ly);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,138,69,0.95)'; ctx.lineWidth = 2.2; ctx.stroke();
    }
    // crates nearby
    for (const c of state.crates || []) {
      if (c.collected) continue;
      const dx = (c.x - state.x) * ppm, dz = (c.z - state.z) * ppm;
      if (dx * dx + dz * dz > (S * 0.42) ** 2) continue;
      const lx = cx + dx, ly = cy + dz;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffd27a'; ctx.strokeStyle = 'rgba(20,12,4,0.8)'; ctx.lineWidth = 1.5;
      ctx.fillRect(-3.2, -3.2, 6.4, 6.4); ctx.strokeRect(-3.2, -3.2, 6.4, 6.4); ctx.restore();
    }
    // landmarks
    for (const l of state.landmarks || []) {
      const dx = (l.x - state.x) * ppm, dz = (l.z - state.z) * ppm;
      let lx = cx + dx, ly = cy + dz;
      let off = false;
      const lim = S / 2 - 10;
      if (Math.hypot(dx, dz) > lim) {
        lx = cx + dx / Math.hypot(dx, dz) * lim; ly = cy + dz / Math.hypot(dx, dz) * lim; off = true;
      }
      const r = 8.2;
      ctx.globalAlpha = off ? 0.75 : 1;
      ctx.beginPath(); ctx.arc(lx, ly, r, 0, 7);
      if (l.discovered) {
        ctx.fillStyle = l.accent; ctx.shadowColor = l.accent; ctx.shadowBlur = 8; ctx.fill(); ctx.shadowBlur = 0;
        ctx.fillStyle = '#17100a'; ctx.font = '700 10px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(l.index, lx, ly + 0.5);
      } else {
        ctx.fillStyle = 'rgba(8,12,17,0.82)'; ctx.fill();
        ctx.strokeStyle = l.accent; ctx.lineWidth = 1.5; ctx.setLineDash([2.5, 2]); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = l.accent; ctx.font = '700 11px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('?', lx, ly + 0.5);
      }
      ctx.globalAlpha = 1;
    }
    // player arrow
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-state.heading);
    // heading h: forward world (sin h, cos h) -> screen (sin h, cos h). rotate by -h maps (0,1)?? draw explicit polygon instead
    ctx.restore();
    const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
    const rxv = -fz, rzv = fx; // perpendicular screen vector
    const tipX = cx + fx * 10, tipY = cy + fz * 10;
    const b1x = cx - fx * 6 + rxv * 5.5, b1y = cy - fz * 6 + rzv * 5.5;
    const b2x = cx - fx * 6 - rxv * 5.5, b2y = cy - fz * 6 - rzv * 5.5;
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 6;
    ctx.fillStyle = '#fff6e8'; ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.lineTo(b1x, b1y); ctx.lineTo(cx - fx * 2, cy - fz * 2); ctx.lineTo(b2x, b2y); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0; ctx.strokeStyle = '#ff7a2f'; ctx.lineWidth = 1.6; ctx.stroke();
    // field-of-view wedge
    ctx.restore();
    // rim
    ctx.strokeStyle = 'rgba(242,234,217,0.22)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, S / 2 - 2, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,176,87,0.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, S / 2 - 2, -Math.PI / 2 - 0.28, -Math.PI / 2 + 0.28); ctx.stroke();
  }

  // ---------------- scan prompt ----------------
  showScan(name, en, progress, accent) {
    const el = $('scan-prompt');
    el.classList.remove('hidden');
    if (this._envCache.scanName !== name) { this._envCache.scanName = name; $('scan-name').textContent = name; $('scan-en').textContent = en; }
    const pct = Math.round(progress * 100);
    $('scan-pct').textContent = pct + '%';
    $('scan-fill').style.width = pct + '%';
    if (accent) { $('scan-prompt').style.borderColor = accent + '66'; $('scan-pct').style.color = accent; $('scan-fill').style.background = `linear-gradient(90deg, ${accent}, #ffffff)`; }
  }
  hideScan() { $('scan-prompt').classList.add('hidden'); this._envCache.scanName = null; }

  setBoundary(v) { $('boundary-warn').classList.toggle('hidden', !v); }

  // ---------------- intro caption ----------------
  showIntro(day, timeStr, lm) {
    const el = $('intro-caption');
    $('intro-day').textContent = `第 ${String(day).padStart(2, '0')} 天`;
    $('intro-title').textContent = lm.name;
    $('intro-sub').textContent = `${lm.region} · ${timeStr} · ${lm.en}`;
    el.classList.add('hidden'); void el.offsetWidth; el.classList.remove('hidden');
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(this._introT); this._introT = setTimeout(() => el.classList.add('hidden'), 5700);
  }

  // ---------------- discovery modal ----------------
  showDiscovery(lm, info) {
    this.discoveryOpen = true;
    const card = $('disc-card');
    card.style.setProperty('--accent', lm.accent);
    $('disc-num').innerHTML = `${lm.index}<span>/06</span>`;
    $('disc-name').textContent = lm.name;
    $('disc-en').textContent = lm.en;
    const alt = Math.round(2900 + info.alt * 12.5);
    $('disc-meta').textContent = `${lm.region} · 海拔 ${alt}M · N 38°${(10 + info.seed * 7).toFixed(0)}′ E 94°${(5 + info.seed * 9).toFixed(0)}′`;
    $('disc-desc').textContent = lm.desc;
    $('disc-note').textContent = lm.note;
    $('disc-progress-text').textContent = `地标 ${info.lmCount} / 6 · 补给箱 ${info.crateCount} / 12`;
    $('discovery-modal').classList.remove('hidden');
  }
  closeDiscovery() {
    if (!this.discoveryOpen) return;
    this.discoveryOpen = false;
    $('discovery-modal').classList.add('hidden');
    if (this._discCb) { const cb = this._discCb; this._discCb = null; cb(); }
    if (this.h.onDiscoveryClosed) this.h.onDiscoveryClosed();
  }
  onDiscoveryClosedOnce(cb) { this._discCb = cb; }

  // ---------------- map overlay ----------------
  buildMapSide(state) {
    const list = $('map-list'); list.innerHTML = '';
    for (const l of state.landmarks) {
      const li = document.createElement('li');
      li.className = l.discovered ? 'done' : '';
      li.style.setProperty('--lm-accent', l.accent);
      const bear = l.bearing !== undefined ? bearingLabel(l.bearing) : '';
      li.innerHTML = `<span class="li-num">${l.discovered ? l.index : '?'}</span>
        <span class="li-body"><span class="li-name">${l.discovered ? l.name : '未测绘坐标'}</span><span class="li-sub">${l.discovered ? l.en : l.region + ' · UNKNOWN'}</span></span>
        <span class="li-right">${l.discovered ? fmtDist(l.dist) : (l.regionHint || '需实地测绘')}</span>`;
      list.appendChild(li);
    }
    const done = state.landmarks.filter((l) => l.discovered).length;
    $('map-stat-lm').textContent = `${done} / 6`;
    $('map-stat-crates').textContent = `${state.crateCount} / 12`;
    $('map-stat-dist').textContent = (state.odometer / 1000).toFixed(1);
  }

  drawMap(state) {
    const cv = $('map-canvas'); if (!cv) return;
    const ctx = cv.getContext('2d'); const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0b1218'; ctx.fillRect(0, 0, W, H);
    const pad = 46, S = W - pad * 2;
    ctx.save();
    roundRect(ctx, pad, pad, S, S, 10); ctx.clip();
    if (this.mapCanvas) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(this.mapCanvas, pad, pad, S, S); }
    // atmospheric wash
    const wash = ctx.createLinearGradient(0, 0, W, H);
    wash.addColorStop(0, 'rgba(8,14,20,0.12)'); wash.addColorStop(1, 'rgba(8,14,20,0.38)');
    ctx.fillStyle = wash; ctx.fillRect(pad, pad, S, S);
    const P = (x, z) => [pad + (x + HALF) / WORLD * S, pad + (z + HALF) / WORLD * S];
    // grid
    ctx.strokeStyle = 'rgba(242,234,217,0.11)'; ctx.lineWidth = 1;
    ctx.font = '500 13px "JetBrains Mono", monospace'; ctx.fillStyle = 'rgba(242,234,217,0.45)'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    for (let i = 0; i <= 4; i++) {
      const t = pad + S * i / 4;
      ctx.beginPath(); ctx.moveTo(t, pad); ctx.lineTo(t, pad + S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pad, t); ctx.lineTo(pad + S, t); ctx.stroke();
      if (i < 4) { ctx.fillText(String.fromCharCode(65 + i), t + 8, pad + 8); ctx.fillText(String(i + 1), pad + 8, t + 8); }
    }
    // trail
    if (state.trail && state.trail.length > 1) {
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(10,8,6,0.5)'; ctx.lineWidth = 7; ctx.beginPath();
      state.trail.forEach((p, i) => { const [x, y] = P(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
      ctx.strokeStyle = '#ff8a45'; ctx.lineWidth = 3.2; ctx.shadowColor = 'rgba(255,138,69,0.7)'; ctx.shadowBlur = 10; ctx.stroke(); ctx.shadowBlur = 0;
    }
    // crates (only nearby or discovered? show found ones as dim check, others hidden)
    for (const c of state.crates) {
      const [x, y] = P(c.x, c.z);
      if (c.collected) {
        ctx.strokeStyle = 'rgba(255,210,122,0.65)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x - 1, y + 4); ctx.lineTo(x + 6, y - 5); ctx.stroke();
      } else if (state.showCrateHints && c.near) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#ffd27a'; ctx.shadowColor = '#ffd27a'; ctx.shadowBlur = 8; ctx.fillRect(-4, -4, 8, 8); ctx.restore();
      }
    }
    // landmarks
    for (const l of state.landmarks) {
      const [x, y] = P(l.x, l.z);
      if (l.discovered) {
        ctx.beginPath(); ctx.arc(x, y, 15, 0, 7); ctx.fillStyle = 'rgba(8,12,17,0.85)'; ctx.fill();
        ctx.strokeStyle = l.accent; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, 19, 0, 7); ctx.strokeStyle = l.accent + '55'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = l.accent; ctx.font = '700 16px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(l.index, x, y + 1);
        // label
        const tx = clamp(x + 26, pad + 6, pad + S - 150), ty = clamp(y - 10, pad + 12, pad + S - 16);
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.font = '700 21px "Microsoft YaHei", sans-serif';
        ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(5,8,12,0.8)'; ctx.strokeText(l.name, tx, ty - 8);
        ctx.fillStyle = '#f7f0e2'; ctx.fillText(l.name, tx, ty - 8);
        ctx.font = '500 11px "JetBrains Mono", monospace'; ctx.fillStyle = l.accent; ctx.fillText(l.en, tx, ty + 12);
      } else {
        ctx.save(); ctx.translate(x, y);
        ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a) * 17, Math.sin(a) * 17); } ctx.closePath();
        ctx.fillStyle = 'rgba(8,12,17,0.75)'; ctx.fill();
        ctx.strokeStyle = 'rgba(242,234,217,0.55)'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.8; ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(242,234,217,0.8)'; ctx.font = '700 18px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', 0, 1);
        ctx.restore();
        const tx = clamp(x + 24, pad + 6, pad + S - 150), ty = clamp(y - 4, pad + 12, pad + S - 16);
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '600 15px "Microsoft YaHei", sans-serif';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,8,12,0.75)'; ctx.strokeText('未知坐标', tx, ty - 5); ctx.fillStyle = 'rgba(242,234,217,0.72)'; ctx.fillText('未知坐标', tx, ty - 5);
        ctx.font = '500 10px "JetBrains Mono", monospace'; ctx.fillStyle = 'rgba(255,176,87,0.8)'; ctx.fillText(l.region + ' · UNKNOWN', tx, ty + 12);
      }
    }
    // player
    {
      const [x, y] = P(state.x, state.z); const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
      ctx.beginPath(); ctx.arc(x, y, 26, 0, 7); ctx.strokeStyle = 'rgba(255,122,47,0.32)'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]); ctx.stroke(); ctx.setLineDash([]);
      ctx.save(); ctx.translate(x, y);
      ctx.shadowColor = '#ff7a2f'; ctx.shadowBlur = 18;
      ctx.fillStyle = '#ff7a2f'; ctx.beginPath(); ctx.moveTo(fx * 15, fz * 15); ctx.lineTo(-fz * 9 - fx * 8, fx * 9 - fz * 8); ctx.lineTo(-fx * 3, -fz * 3); ctx.lineTo(fz * 9 - fx * 8, -fx * 9 - fz * 8); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; ctx.strokeStyle = '#fff3df'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    // border
    ctx.strokeStyle = 'rgba(242,234,217,0.25)'; ctx.lineWidth = 2; roundRect(ctx, pad, pad, S, S, 10); ctx.stroke();
    // outer coords
    ctx.font = '500 13px "JetBrains Mono", monospace'; ctx.fillStyle = 'rgba(242,234,217,0.5)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
      const t = pad + S * i / 4;
      ctx.fillText(`${Math.round(-HALF + WORLD * i / 4)}`, t, pad - 22);
      ctx.save(); ctx.translate(pad - 24, t); ctx.fillText(`${Math.round(-HALF + WORLD * i / 4)}`, 0, 0); ctx.restore();
    }
    // compass rose top-right
    ctx.save(); ctx.translate(pad + S - 58, pad + 58);
    ctx.fillStyle = 'rgba(8,12,17,0.65)'; ctx.beginPath(); ctx.arc(0, 0, 34, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(242,234,217,0.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 34, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffb057'; ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(7, 0); ctx.lineTo(0, -6); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(242,234,217,0.6)'; ctx.beginPath(); ctx.moveTo(0, 24); ctx.lineTo(6, 0); ctx.lineTo(0, 6); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2ead9'; ctx.font = '700 12px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('N', 0, -40 + 34 + 6);
    ctx.restore();
  }

  openMap(state) {
    this.buildMapSide(state); this.drawMap(state);
    $('map-overlay').classList.remove('hidden');
    this.mapOpen = true;
  }
  closeMap() { $('map-overlay').classList.add('hidden'); this.mapOpen = false; }

  // ---------------- pause ----------------
  openPause() { $('pause-overlay').classList.remove('hidden'); this.pausedOpen = true; }
  closePause() { $('pause-overlay').classList.add('hidden'); this.pausedOpen = false; }

  // ---------------- photo / HUD visibility ----------------
  setPhotoMode(on) {
    this.photoOn = on;
    $('photo-hud').classList.toggle('hidden', !on);
    const hud = $('hud');
    if (on) {
      hud.classList.add('photo');
    } else {
      hud.classList.remove('photo');
    }
  }
  toggleHud() {
    this.hudHidden = !this.hudHidden;
    const hud = $('hud');
    if (this.hudHidden) hud.style.opacity = '0';
    else hud.style.opacity = '';
  }
  setHudVisible(v) { $('hud').style.opacity = v ? '' : '0'; }
}

export function bearingLabel(b) {
  const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  return dirs[Math.round(((b % 360) + 360) % 360 / 45) % 8];
}
