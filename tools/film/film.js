// ============================================================
//  film.js — page-side trailer engine (overlay DOM, virtual timers,
//  deterministic stepping, autopilot, camera override hooks)
// ============================================================
(function () {
  const $ = (id) => document.getElementById(id);
  const NML = () => window.__NML__;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // ----------------------------------------------------------
  //  overlay DOM
  // ----------------------------------------------------------
  const HTML = `
  <div id="film"><div id="film-inner">
    <div id="film-vig"></div>
    <div id="film-dim"></div>
    <div id="ft-title"><div class="tt-wrap">
      <div class="tt-kicker" id="tt-kicker">OPEN-WORLD OVERLAND EXPEDITION</div>
      <div class="tt-cn" id="tt-cn">无人之境</div>
      <div class="tt-en" id="tt-en">NO MAN'S <em>LAND</em></div>
      <div class="tt-rule" id="tt-rule"></div>
      <div class="tt-sub" id="tt-sub">开放世界越野探险<i></i>真实车辆物理<i></i>程序化荒原</div>
    </div></div>
    <div id="ft-chapter">
      <div class="ch-no" id="ch-no">01</div>
      <div class="ch-body">
        <div class="ch-label" id="ch-label">CHAPTER 01 / 05</div>
        <div class="ch-cn" id="ch-cn">启程</div>
        <div class="ch-en" id="ch-en">THE DEPARTURE</div>
      </div>
    </div>
    <div id="ft-cap">
      <div class="cap-bar" id="cap-bar"></div>
      <div>
        <div class="cap-no" id="cap-no">01 / 06</div>
        <div class="cap-cn" id="cap-cn">第七观测站</div>
        <div class="cap-en" id="cap-en">STATION 07</div>
        <div class="cap-meta" id="cap-meta">站区台地 · 海拔 3050M</div>
      </div>
    </div>
    <div id="ft-tag">
      <div class="tg-ico" id="tg-ico">☀</div>
      <div><div class="tg-title"><span id="tg-title">晴朗</span><em id="tg-en">CLEAR</em></div><div class="tg-sub" id="tg-sub">06:42 · 3°C · 抓地力 100%</div></div>
    </div>
    <div id="ft-quote"><div class="q-main" id="q-main"></div><div class="q-sub" id="q-sub"></div><div class="q-line" id="q-line"></div></div>
    <div id="ft-stats"></div>
    <div id="ft-end">
      <div class="en-kicker">NO MAN'S LAND · OPEN-WORLD OVERLAND EXPEDITION</div>
      <div class="en-cn">无人之境</div>
      <div class="en-en">NO MAN'S <em>LAND</em></div>
      <div class="en-rule"></div>
      <div class="en-tag1" id="en-tag1">引擎发动之前，世界只是地图。</div>
      <div class="en-tag2" id="en-tag2">现在，引擎已经发动。</div>
      <div class="en-chips">
        <span><b>06</b> 处地标</span><span><b>12</b> 个补给箱</span><span><b>06</b> 种天气</span><span><b>01</b> 片无人区</span>
      </div>
      <div class="en-credits">THREE.JS · WEBGL2 · <b>100% 程序化生成</b> · 本片画面全部为游戏实时渲染录制</div>
      <div class="en-foot">A REAL-TIME IN-ENGINE TRAILER</div>
    </div>
    <div id="ft-side"></div>
    <div id="fbar-top" class="fbar"></div>
    <div id="fbar-bot" class="fbar"><span class="fbar-note">无人之境 · NO MAN'S LAND — <b>实机录制</b> IN-ENGINE FOOTAGE · 1920×1080 · 60FPS</span></div>
    <div id="film-flash"></div>
    <div id="film-shade"></div>
  </div></div>`;

  function buildOverlay() {
    if ($('film')) return;
    const host = $('app') || document.body;
    host.insertAdjacentHTML('beforeend', HTML);
    fit();
  }
  function fit() {
    const inner = $('film-inner'); if (!inner) return;
    inner.style.transform = `scale(${window.innerWidth / 1920})`;
  }

  // ----------------------------------------------------------
  //  virtual timers (toast / modal / intro lifetime driven by film time)
  // ----------------------------------------------------------
  const VT = { now: 0, q: [], next: 1, on: false };
  function installTimers() {
    if (VT.on) return; VT.on = true; VT.now = 0; VT.q = [];
    window.setTimeout = (fn, ms = 0, ...args) => { const id = VT.next++; VT.q.push({ id, at: VT.now + Math.max(0, ms) / 1000, fn, args, on: true }); return id; };
    window.clearTimeout = (id) => { for (const e of VT.q) if (e.id === id) e.on = false; };
  }
  function vtTick(dt) {
    VT.now += dt;
    if (!VT.q.length) return;
    for (let pass = 0; pass < 4; pass++) {
      let fired = false;
      for (let i = 0; i < VT.q.length; i++) {
        const e = VT.q[i];
        if (e.on && e.at <= VT.now + 1e-9) { e.on = false; VT.q.splice(i, 1); i--; try { e.fn(...e.args); } catch (err) { console.warn('[VT]', err); } fired = true; }
      }
      if (!fired) break;
    }
    VT.q = VT.q.filter((e) => e.on);
  }

  // ----------------------------------------------------------
  //  overlay primitives
  // ----------------------------------------------------------
  const cache = {};
  function setText(id, txt) { if (cache[id] !== txt) { cache[id] = txt; const el = $(id); if (el) el.textContent = txt; } }
  function setSt(id, st) { const el = $(id); if (!el) return; if (st.o !== undefined) el.style.opacity = st.o; if (st.x !== undefined || st.y !== undefined) el.style.transform = `translate(${st.x || 0}px, ${st.y || 0}px)${st.s !== undefined ? ` scale(${st.s})` : ''}`; else if (st.s !== undefined) el.style.transform = `scale(${st.s})`; if (st.ls !== undefined) el.style.letterSpacing = st.ls; if (st.clip !== undefined) el.style.clipPath = st.clip; if (st.blur !== undefined) el.style.filter = st.blur > 0.02 ? `blur(${st.blur}px)` : 'none'; }

  const ov = {
    reset() {
      for (const id of ['ft-title', 'ft-chapter', 'ft-cap', 'ft-tag', 'ft-quote', 'ft-stats', 'ft-end', 'ft-side']) { const el = $(id); if (el) el.style.opacity = 0; }
      $('ft-title').style.transform = ''; $('ft-title').style.filter = '';
      $('film-flash').style.opacity = 0; $('film-shade').style.opacity = 0; $('film-dim').style.opacity = 0;
      $('fbar-top').style.height = '0px'; $('fbar-bot').style.height = '0px';
    },
    bars(h, o = 1) { $('fbar-top').style.height = h + 'px'; $('fbar-bot').style.height = h + 'px'; $('fbar-top').style.opacity = o; $('fbar-bot').style.opacity = o; },
    shade(op, color) { const el = $('film-shade'); el.style.opacity = clamp(op, 0, 1); if (color) el.style.background = color; },
    dim(op) { $('film-dim').style.opacity = clamp(op, 0, 1); },
    flash(op, color) { const el = $('film-flash'); el.style.opacity = clamp(op, 0, 1); if (color) el.style.background = color; },
    vig(op) { $('film-vig').style.opacity = clamp(op, 0, 1); },
    title(p) {
      p = p || {};
      const el = $('ft-title'); el.style.opacity = p.o ?? 0;
      if (p.y !== undefined || p.s !== undefined) el.style.transform = `translateY(${p.y ?? 0}px) scale(${p.s ?? 1})`;
      if (p.blur !== undefined) el.style.filter = p.blur > 0.02 ? `blur(${p.blur}px)` : 'none';
      setSt('tt-kicker', { o: p.kick ?? 1 }); setSt('tt-cn', { o: p.cn ?? 1, ls: p.cnLs, y: p.cnY ?? 0 });
      setSt('tt-en', { o: p.en ?? 1, ls: p.enLs, y: p.enY ?? 0 });
      const rule = $('tt-rule'); if (rule) { rule.style.opacity = p.rule ?? 1; rule.style.width = (p.ruleW ?? 420) + 'px'; }
      setSt('tt-sub', { o: p.sub ?? 1, y: p.subY ?? 0 });
    },
    chapter(p) {
      p = p || {}; const el = $('ft-chapter'); el.style.opacity = p.o ?? 0;
      el.style.transform = `translate(${p.x ?? 0}px, ${p.y ?? 0}px)`;
      const bar = $('cap-bar');
      setText('ch-no', p.no ?? '01'); setText('ch-label', p.label ?? 'CHAPTER 01 / 05'); setText('ch-cn', p.cn ?? ''); setText('ch-en', p.en ?? '');
      setSt('ch-no', { x: p.noX ?? 0, o: p.noO ?? 1 }); setSt('ch-cn', { ls: p.cnLs, x: p.cnX ?? 0, o: p.cnO ?? 1 }); setSt('ch-en', { o: p.enO ?? 1, x: p.enX ?? 0 }); setSt('ch-label', { o: p.labO ?? 1 });
      el.style.clipPath = p.clip ?? 'none';
    },
    caption(p) {
      p = p || {}; const el = $('ft-cap'); el.style.opacity = p.o ?? 0;
      el.style.transform = `translate(${p.x ?? 0}px, ${p.y ?? 0}px)`;
      setText('cap-no', p.no ?? '01 / 06'); setText('cap-cn', p.cn ?? ''); setText('cap-en', p.en ?? ''); setText('cap-meta', p.meta ?? '');
      const bar = $('cap-bar'); bar.style.height = (p.barH ?? 100) + '%'; bar.style.background = p.accent || 'var(--amber)'; bar.style.boxShadow = `0 0 16px ${p.accent || '#ffb057'}`;
      setSt('cap-no', { o: p.noO ?? 1 }); setSt('cap-cn', { o: p.cnO ?? 1, ls: p.cnLs, x: p.cnX ?? 0 }); setSt('cap-en', { o: p.enO ?? 1, x: p.enX ?? 0 }); setSt('cap-meta', { o: p.metaO ?? 1 });
    },
    tag(p) {
      p = p || {}; const el = $('ft-tag'); el.style.opacity = p.o ?? 0;
      el.style.transform = `translate(${p.x ?? 0}px, ${p.y ?? 0}px)`;
      setText('tg-ico', p.ico ?? '☀'); setText('tg-title', p.title ?? ''); setText('tg-en', p.en ?? ''); setText('tg-sub', p.sub ?? '');
      if (p.accent) { $('tg-ico').style.color = p.accent; $('tg-ico').style.borderColor = p.accent + '66'; }
    },
    quote(p) {
      p = p || {}; const el = $('ft-quote'); el.style.opacity = p.o ?? 0;
      el.style.transform = `translateY(${p.y ?? 0}px)`;
      setText('q-main', p.main ?? ''); setText('q-sub', p.sub ?? '');
      $('q-line').style.width = (p.lineW ?? 0) + 'px'; $('q-line').style.opacity = p.lineO ?? 1;
      setSt('q-main', { ls: p.mainLs, o: p.mainO ?? 1 }); setSt('q-sub', { o: p.subO ?? 1 });
    },
    stats(p) {
      p = p || {}; const el = $('ft-stats'); el.style.opacity = p.o ?? 0;
      el.style.transform = `translateY(${p.y ?? 0}px)`;
      const items = p.items || [];
      const key = items.map((it) => it.num + '|' + it.unit + '|' + it.lab + '|' + it.en).join('~');
      if (cache.__stats !== key) {
        cache.__stats = key;
        el.innerHTML = items.map((it) => `<div class="st-item"><div class="st-num">${it.num}${it.unit ? `<span>${it.unit}</span>` : ''}</div><div class="st-lab">${it.lab}</div><div class="st-en">${it.en || ''}</div></div>`).join('<div class="st-sep"></div>');
      }
      Array.from(el.children).forEach((c, i) => { c.style.opacity = p.itemK ? clamp((p.itemK - i * 0.5), 0, 1) : 1; });
    },
    end(p) {
      p = p || {}; const el = $('ft-end'); el.style.opacity = p.o ?? 0;
      if (p.y !== undefined || p.s !== undefined) el.style.transform = `translateY(${p.y ?? 0}px) scale(${p.s ?? 1})`;
      if (p.clip !== undefined) el.style.clipPath = p.clip;
      const kids = el.children;
      const ks = p.kids || [1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
      for (let i = 0; i < kids.length; i++) kids[i].style.opacity = ks[i] ?? 1;
    },
    side(text, o) { const el = $('ft-side'); setText('ft-side', text || ''); el.style.opacity = o ?? 0; },
  };

  // ----------------------------------------------------------
  //  engine state
  // ----------------------------------------------------------
  const F = {
    ov, S: null, camFn: null, t: 0, dur: 1, dt: 1 / 60, timeline: [], playhead: 0, clock: 0, scale: 1,
    define(shots) { this.timeline = shots; },
    totalDur() { return this.timeline.reduce((a, s) => a + s.dur, 0); },
    shotStart(i) { let a = 0; for (let k = 0; k < i; k++) a += this.timeline[k].dur; return a; },
  };

  // ----------------------------------------------------------
  //  helpers exposed to the timeline
  // ----------------------------------------------------------
  const U = {
    clamp, lerp, sstep, wrapA,
    eio: (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    eo: (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3),
    eo5: (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 5),
    ei: (t) => Math.pow(clamp(t, 0, 1), 3),
    linear: (t) => clamp(t, 0, 1),
    // 0→1→0 envelope with fade-in fi and fade-out fo around window [a,b]
    win(t, a, b, fi = 0.5, fo = 0.5) { return Math.min(sstep(a, a + fi, t), 1 - sstep(b - fo, b, t)); },
    // deterministic pseudo noise
    n1(x) { const s = Math.sin(x * 127.1 + 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; },
    nS(x, freq = 1) { return Math.sin(x * freq) * 0.6 + Math.sin(x * freq * 2.31 + 1.7) * 0.28 + Math.sin(x * freq * 4.7 + 0.4) * 0.12; },
  };

  // ----------------------------------------------------------
  //  keys / autopilot
  // ----------------------------------------------------------
  const KEY_NAMES = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'ShiftLeft', 'KeyT'];
  function clearKeys() { const K = NML().keys; for (const k of KEY_NAMES) K[k] = false; }
  function drive(S, t, o) {
    const K = NML().keys, v = NML().vehicle;
    const path = o.path || [];
    if (!path.length) return null;
    if (S.wp === undefined) S.wp = o.wp0 || 0;
    const last = path.length - 1;
    let d, dx, dz, wp;
    for (let guard = 0; guard < 4; guard++) {
      wp = path[Math.min(S.wp, last)];
      dx = wp[0] - v.pos.x; dz = wp[1] - v.pos.z; d = Math.hypot(dx, dz);
      const reach = Array.isArray(o.reach) ? (o.reach[Math.min(S.wp, last)] || 16) : (o.reach || 16);
      if (d < reach && S.wp < last) { S.wp++; continue; }
      break;
    }
    const desired = Math.atan2(dx, dz);
    const err = wrapA(desired - v.heading);
    const vf = v.speedF;
    let cruise = typeof o.cruise === 'function' ? o.cruise(t, S, d) : (o.cruise ?? 20);
    const anchor = Array.isArray(o.anchor) ? o.anchor[Math.min(S.wp, last)] : (o.anchor || 0);
    if (v.pos && anchor) { /* reserved */ }
    const aerr = Math.abs(err);
    if (aerr > 0.9) cruise = Math.min(cruise, 7);
    else if (aerr > 0.5) cruise = Math.min(cruise, 15);
    else if (aerr > 0.25) cruise = Math.min(cruise, 26);
    if (S.wp === last) {
      const stop = o.stop || 0;
      if (d < stop) cruise = 0;
      else if (o.endSlow && d < stop + (o.endSlow || 20)) cruise = Math.min(cruise, 4 + d * 0.35);
    }
    // steering: digital with deadband proportional to speed
    const gain = o.k || 2.6;
    const st = clamp(err * gain, -1, 1);
    const db = 0.05;
    K.KeyA = st > db; K.KeyD = st < -db;
    K.KeyW = vf < cruise - 0.3;
    K.KeyS = vf > cruise + 1.0;
    K.ShiftLeft = !!o.boost && cruise > 18 && vf < cruise - 1;
    K.Space = !!o.handbrake;
    return { err, d, wp: S.wp };
  }

  // ----------------------------------------------------------
  //  camera
  // ----------------------------------------------------------
  // snap the game's internal chase camera to the vehicle (needed before a 'game' cam shot)
  function snapChase() {
    const g = NML(), v = g.vehicle, c = g.camera;
    const h = v.heading, fx = Math.sin(h), fz = Math.cos(h);
    g.chase.pos.set(v.pos.x - fx * 10.4, v.pos.y + 5.2, v.pos.z - fz * 10.4);
    g.chase.look.set(v.pos.x + fx * 5.5, v.pos.y + 1.6, v.pos.z + fz * 5.5);
  }

  function preRender(dt) {
    const g = NML(), c = g.camera;
    if (F.camFn) {
      const S = F.S, t = F.t;
      const r = F.camFn(S, t);
      if (r) {
        const tAbs = F.clock;
        const sh = r.sh || 0;
        let px = r.px, py = r.py, pz = r.pz;
        if (sh) {
          px += U.nS(tAbs * 1.3, 2.1) * sh; py += U.nS(tAbs * 1.7 + 3, 2.6) * sh * 0.8; pz += U.nS(tAbs * 1.1 + 7, 2.3) * sh;
        }
        c.position.set(px, py, pz);
        c.lookAt(r.lx + (sh ? U.nS(tAbs * 1.9 + 11, 2.4) * sh * 0.6 : 0), r.ly, r.lz);
        if (r.roll) c.rotateZ(r.roll);
        c.fov = r.fov || 40; c.updateProjectionMatrix();
        c.updateMatrixWorld();
      }
    }
  }

  // ----------------------------------------------------------
  //  shot enter / frame
  // ----------------------------------------------------------
  function prepGame(shot) {
    const g = NML(), s = shot.setup || {}, game = g.game, ui = g.ui;
    // close any overlay states
    if (game.photo.on) g.exitPhoto();
    if (game.mapOpen) g.closeMap();
    if (game.paused) g.closePause();
    if (ui.discoveryOpen) ui.closeDiscovery();
    game.modalOpen = false; game.mapOpen = false; game.paused = false;
    // toasts & intro cleanup
    const toasts = $('toasts'); if (toasts) toasts.innerHTML = '';
    $('intro-caption').classList.add('hidden');
    $('boundary-warn').classList.add('hidden');
    $('scan-prompt').classList.add('hidden');
    ui.hideScan();
    // discovered / collected state
    const disc = s.discovered || ['station', 'mirror', 'canyon', 'snow', 'steppe', 'gobi'];
    game.discovered = new Set(disc);
    for (const lm of ['station', 'mirror', 'canyon', 'snow', 'steppe', 'gobi']) g.world.setDiscovered(lm, disc.includes(lm));
    ui.setProgress([...game.discovered]);
    const col = s.collected || [];
    game.collected = new Set(col);
    for (const c of g.world.crates) {
      const want = col.includes(c.idx);
      if (want && !c.collected) { c.collected = true; c.group.visible = false; }
      if (!want && c.collected) { c.collected = false; c.group.visible = true; }
    }
    // time & weather
    g.setTime(s.time ?? 15.5);
    g.setWeather(s.weather || 'clear');
    // vehicle
    g.teleport(s.x ?? 18, s.z ?? 118, s.heading ?? -2.48);
    g.vehicle.fuel = 100; g.vehicle.hull = 100; g.vehicle.boost = 100;
    g.vehicle.vx = 0; g.vehicle.vz = 0; g.vehicle.vy = 0;
    if (s.speed) { const h = g.vehicle.heading; g.vehicle.vx = Math.sin(h) * s.speed; g.vehicle.vz = Math.cos(h) * s.speed; }
    // HUD
    const hud = $('hud');
    if (s.hud === false) { hud.classList.add('hidden'); hud.classList.remove('show'); }
    else { hud.classList.remove('hidden'); hud.classList.add('show'); }
    hud.classList.remove('photo');
    if (s.photoHud) ui.setPhotoMode(true);
    // view
    g.resetView();
    // timers / overlay
    VT.now = 0; VT.q = [];
    cache.__stats = null;
    F.ov.reset();
    // extras
    if (shot.pre) shot.pre(F.S, g);
  }

  F.enter = async function (i) {
    buildOverlay(); installTimers();
    window.__MANUAL__ = true;
    window.__PRE_RENDER__ = preRender;
    const shot = this.timeline[i];
    const g = NML();
    F.S = { i, shot, dur: shot.dur, t: 0, wp: 0, st: {}, acc: 0, frame: 0 };
    F.t = 0; F.dur = shot.dur; F.camFn = null;
    F.dt = 1 / (shot.fps || F.fps || 60);
    prepGame(shot);
    // warm-up: let weather/time/camera settle without recording
    const warm = shot.warm ?? 0.5;
    const nWarm = Math.round(warm * (shot.fps || F.fps || 60));
    for (let k = 0; k < nWarm; k++) {
      clearKeys();
      if (Math.abs(g.atmo.time - (shot.setup.time ?? 15.5)) > 0.0001) g.setTime(shot.setup.time ?? 15.5);
      if (shot.warmInput) shot.warmInput(F.S, k / 60, g);
      g.step(1 / (shot.fps || F.fps || 60));
    }
    if (shot.afterWarm) shot.afterWarm(F.S, g);
    if (shot.cam === 'game' || !shot.cam) snapChase();
    F.camFn = (shot.cam && shot.cam !== 'game') ? shot.cam : null;
    F.clock = 0;
    fit();
    return true;
  };

  F.frame = function (t) {
    const S = F.S, shot = S.shot, g = NML();
    F.t = t; S.t = t; F.clock += F.dt;
    clearKeys();
    const K = g.keys;
    if (shot.input) {
      const inp = shot.input(t, S, g);
      if (inp) { if (inp.throttle) K.KeyW = true; if (inp.brake) K.KeyS = true; if (inp.steer > 0.1) K.KeyA = true; if (inp.steer < -0.1) K.KeyD = true; if (inp.handbrake) K.Space = true; if (inp.boost) K.ShiftLeft = true; }
    }
    if (shot.drive) { const r = drive(S, t, shot.drive); if (r) S.st.auto = r; }
    if (shot.beforeStep) shot.beforeStep(t, S, g, F);
    g.step(F.dt);
    vtTick(F.dt);
    if (shot.afterStep) shot.afterStep(t, S, g, F, F.dt);
    // per-frame overlay
    for (const id of ['ft-title', 'ft-chapter', 'ft-cap', 'ft-tag', 'ft-quote', 'ft-stats', 'ft-end', 'ft-side']) { const el = $(id); if (el) el.style.opacity = 0; }
    if (shot.cine) F.ov.bars(shot.barH ?? 92); else F.ov.bars(0);
    F.ov.shade(0); F.ov.flash(0);
    if (shot.overlay) shot.overlay(t, S, F, U);
    S.frame++;
    return true;
  };

  // state snapshot for logging
  F.info = function () {
    const g = NML(), v = g.vehicle, c = g.camera;
    return {
      t: +F.t.toFixed(2), x: +v.pos.x.toFixed(1), y: +v.pos.y.toFixed(1), z: +v.pos.z.toFixed(1), kmh: +v.speedKmh.toFixed(0),
      cam: [+c.position.x.toFixed(1), +c.position.y.toFixed(1), +c.position.z.toFixed(1)], fov: +c.fov.toFixed(0), heading: +v.heading.toFixed(2),
    };
  };

  window.FILM = F; window.FU = U; window.FOV = ov;
})();
