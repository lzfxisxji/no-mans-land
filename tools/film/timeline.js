// ============================================================
//  timeline.js — 《无人之境》trailer shot list + overlay choreography
//  (design: ~107 s, 1920x1080 @ 60fps, music section boundaries in sync with shot cuts)
// ============================================================
(function () {
  const F = window.FILM, U = window.FU;
  const NML = () => window.__NML__;
  const { clamp, lerp, sstep, eio, eo, eo5, ei, win, nS } = U;
  const HGT = (x, z) => window.__NML__.heightAt(x, z);

  // ---------- camera builders ----------
  function fol(S, t, o) {
    const v = NML().vehicle, u = clamp(t / S.dur, 0, 1), k = (o.ease || eio)(u);
    const a = v.heading + Math.PI + lerp(o.a ?? 0, o.a2 ?? o.a ?? 0, k);
    const r = lerp(o.r ?? 9, o.r2 ?? o.r ?? 9, k);
    const h = lerp(o.h ?? 3, o.h2 ?? o.h ?? 3, k);
    const px = v.pos.x + Math.sin(a) * r, pz = v.pos.z + Math.cos(a) * r;
    let py = v.pos.y + h;
    const gy = HGT(px, pz) + (o.minH ?? 0.55); if (py < gy) py = gy;
    const lead = o.lead ?? 0;
    const fxx = Math.sin(v.heading), fzz = Math.cos(v.heading);
    return {
      px, py, pz,
      lx: v.pos.x + fxx * lead + (o.lookX ?? 0), ly: v.pos.y + (o.lookY ?? 1.4), lz: v.pos.z + fzz * lead + (o.lookZ ?? 0),
      fov: lerp(o.fov ?? 40, o.fov2 ?? o.fov ?? 40, k), roll: o.roll ?? 0, sh: o.sh ?? 0.02,
    };
  }
  function wcam(o) {
    return (S, t) => {
      const u = clamp(t / S.dur, 0, 1), k = (o.ease || eio)(u);
      const p = typeof o.p === 'function' ? o.p(k, S) : o.p;
      const l = typeof o.l === 'function' ? o.l(k, S) : o.l;
      return { px: p[0], py: p[1], pz: p[2], lx: l[0], ly: l[1], lz: l[2], fov: lerp(o.fov ?? 38, o.fov2 ?? o.fov ?? 38, k), roll: o.roll ?? 0, sh: o.sh ?? 0.012 };
    };
  }
  const V2 = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }, applyMatrix4(m) { const e = m.elements, x = this.x, y = this.y, z = this.z; this.x = e[0] * x + e[4] * y + e[8] * z + e[12]; this.y = e[1] * x + e[5] * y + e[9] * z + e[13]; this.z = e[2] * x + e[6] * y + e[10] * z + e[14]; return this; } };
  function bodyCam(off, look, fov = 58, sh = 0.012) {
    return (S, t) => {
      const v = NML().vehicle; v.root.updateMatrixWorld(true);
      const p = NML().V3.set(off[0], off[1], off[2]).applyMatrix4(v.body.matrixWorld);
      const l = V2.set(look[0], look[1], look[2]).applyMatrix4(v.body.matrixWorld);
      return { px: p.x, py: p.y, pz: p.z, lx: l.x, ly: l.y, lz: l.z, fov: typeof fov === 'function' ? fov(t, S) : fov, sh };
    };
  }
  // cut helpers
  const cutIn = (t, dur, fin, fo) => Math.max(1 - sstep(0, fin, t), sstep(dur - fo, dur, t));

  const SHOTS = [];

  // ============================================================
  //  COLD OPEN — 8.0 s of accelerating flash cuts
  // ============================================================
  SHOTS.push({
    id: 'te1-lake', dur: 1.35,
    setup: { x: 292, z: 452, heading: 1.2, time: 18.08, hud: false },
    cam: wcam({ p: (k) => [303.5 - 2.6 * k, 3.15 + 0.5 * k, 470 - 1.4 * k], l: [291, 2.95, 448], fov: 33, sh: 0.008 }),
    overlay(t, S, F, U) { F.ov.bars(84); F.ov.shade(cutIn(t, S.dur, 0.24, 0.14)); },
  });
  SHOTS.push({
    id: 'te2-night', dur: 0.85,
    setup: { x: 46, z: 136, heading: -2.3, time: 22.4, hud: false },
    cam: wcam({ p: (k) => [39.2 - k * 0.7, HGT(39.2, 130) + 1.15, 130 - k * 0.5], l: [46, HGT(46, 136) + 1.5, 136], fov: 35, sh: 0.01 }),
    overlay(t, S, F, U) { F.ov.bars(84); F.ov.shade(cutIn(t, S.dur, 0.02, 0.1)); F.ov.flash(Math.max(0, 0.22 * (1 - t * 12))); },
  });
  SHOTS.push({
    id: 'te3-sand', dur: 0.8,
    setup: { x: 462, z: 232, heading: 1.16, time: 13.2, weather: 'sandstorm', hud: false, speed: 15 },
    input: () => ({ throttle: 1, boost: true }),
    cam: (S, t) => fol(S, t, { a: 2.45, a2: 2.2, r: 7.6, h: 1.15, fov: 38, lookY: 1.25, sh: 0.045 }),
    overlay(t, S, F, U) { F.ov.bars(84); F.ov.shade(cutIn(t, S.dur, 0.07, 0.1)); },
  });
  SHOTS.push({
    id: 'te4-rain', dur: 0.8,
    setup: { x: 258, z: 470, heading: 1.3, time: 16.4, weather: 'rain', hud: false, speed: 12 },
    input: () => ({ throttle: 1 }),
    cam: (S, t) => fol(S, t, { a: 0.55, r: 8.2, h: 1.25, fov: 40, lookY: 1.3, lead: 2, sh: 0.035 }),
    overlay(t, S, F, U) { F.ov.bars(84); F.ov.shade(cutIn(t, S.dur, 0.07, 0.1)); F.ov.flash(Math.max(0, 0.42 * (1 - Math.abs(t - 0.34) * 10))); },
  });
  SHOTS.push({
    id: 'te5-snow', dur: 0.8,
    setup: { x: -538, z: -429, heading: -2.33, time: 10.2, weather: 'snow', hud: false, speed: 10 },
    input: () => ({ throttle: 1 }),
    cam: (S, t) => fol(S, t, { a: 0.55, a2: 0.85, r: 8.2, h: 2.1, fov: 38, lookY: 1.4, lead: 2, sh: 0.03 }),
    overlay(t, S, F, U) { F.ov.bars(84); F.ov.shade(cutIn(t, S.dur, 0.07, 0.1)); },
  });
  SHOTS.push({
    id: 'te6-canyon', dur: 0.8,
    drive: { path: [[-511, 520], [-493, 468], [-487, 440]], cruise: 21, reach: 14 },
    setup: { x: -514, z: 538, heading: 2.84, time: 17.2, hud: false },
    cam: (S, t) => fol(S, t, { a: 1.95, a2: 1.75, r: 7.8, h: 1.05, fov: 35, lookY: 1.2, lead: 1.2, sh: 0.04 }),
    overlay(t, S, F, U) { F.ov.bars(84); F.ov.shade(cutIn(t, S.dur, 0.07, 0.1)); },
  });
  SHOTS.push({
    id: 'te7-steppe', dur: 0.7,
    setup: { x: 424, z: -348, heading: 2.42, time: 16.5, hud: false, speed: 20 },
    input: () => ({ throttle: 1, boost: true }),
    cam: (S, t) => fol(S, t, { a: 0.18, a2: 0.32, r: 7.6, h: 1.2, fov: 40, lookY: 1.3, lead: 2.5, sh: 0.035 }),
    overlay(t, S, F, U) { F.ov.bars(84); F.ov.shade(cutIn(t, S.dur, 0.07, 0.1)); },
  });
  SHOTS.push({
    id: 'te8-gobi', dur: 0.75,
    setup: { x: 438, z: 210, heading: 1.13, time: 16.9, hud: false, speed: 19 },
    input: () => ({ throttle: 1, boost: true }),
    cam: (S, t) => fol(S, t, { a: 0.3, a2: 0.55, r: 8, h: 2.6, h2: 1.7, fov: 42, lookY: 1.3, lead: 2.5, sh: 0.035 }),
    overlay(t, S, F, U) { F.ov.bars(84); F.ov.shade(cutIn(t, S.dur, 0.07, 0.1)); },
  });
  SHOTS.push({
    id: 'te9-hero', dur: 1.05,
    setup: { x: 18, z: 118, heading: -2.48, time: 17.2, hud: false },
    cam: (S, t) => {
      const v = NML().vehicle, k = clamp(t / S.dur, 0, 1);
      const h = v.heading, fx = Math.sin(h), fz = Math.cos(h), rgt = { x: Math.cos(h), z: -Math.sin(h) };
      const ox = -fx * 9.4 + rgt.x * 3.5, oz = -fz * 9.4 + rgt.z * 3.5;
      const ang = 0.06 + k * 0.05, ca = Math.cos(ang), sa = Math.sin(ang);
      const px = v.pos.x + ox * ca - oz * sa, pz = v.pos.z + ox * sa + oz * ca;
      return { px, py: v.pos.y + 2.3 + k * 0.3, pz, lx: v.pos.x + fx * 9.5 - rgt.x * 3.2, ly: v.pos.y + 2.5, lz: v.pos.z + fz * 9.5 - rgt.z * 3.2, fov: 39, sh: 0.01 };
    },
    overlay(t, S, F, U) { F.ov.bars(84); F.ov.shade(Math.max(1 - sstep(0, 0.06, t), sstep(S.dur - 0.38, S.dur, t))); },
  });

  // ============================================================
  //  TITLE CARD — 7.0 s
  // ============================================================
  SHOTS.push({
    id: 'title', dur: 7.0,
    setup: { x: 292, z: 452, heading: 1.2, time: 18.34, hud: false },
    cam: wcam({ p: (k) => [318 - 10 * k, 6.4 + 2.6 * k, 418 - 8 * k], l: [262, 3.2, 520], fov: 38, sh: 0.006, ease: (u) => u }),
    overlay(t, S, F, U) {
      const o = win(t, 0.5, 5.15, 0.55, 0.45);
      F.ov.bars(0);
      const dark = win(t, 0.0, 5.3, 0.7, 0.6);
      F.ov.shade(1 - sstep(0, 0.5, t));
      F.ov.dim(dark * 0.5);
      const p = clamp((t - 0.55) / 4.4, 0, 1);
      F.ov.title({
        o, y: (1 - eo(clamp((t - 0.55) / 0.9, 0, 1))) * 46, s: 1 + (1 - eo(clamp((t - 0.55) / 1.5, 0, 1))) * 0.07, blur: 0,
        kick: sstep(0.75, 1.3, t) * (1 - sstep(4.5, 5.1, t)),
        cn: 1, cnLs: lerp(0.3, 0.1, eo(clamp((t - 0.55) / 1.4, 0, 1))) + 'em',
        en: sstep(0.95, 1.5, t) * (1 - sstep(4.5, 5.1, t)), enLs: lerp(0.3, 0.56, eo(clamp((t - 0.9) / 1.6, 0, 1))) + 'em', enY: (1 - eo(clamp((t - 0.9) / 0.9, 0, 1))) * 24,
        rule: sstep(1.25, 1.7, t) * (1 - sstep(4.5, 5.1, t)), ruleW: eo(clamp((t - 1.25) / 1.1, 0, 1)) * 420,
        sub: sstep(1.6, 2.15, t) * (1 - sstep(4.5, 5.1, t)), subY: (1 - eo(clamp((t - 1.6) / 0.8, 0, 1))) * 16,
      });
      // quote after the title
      const q = win(t, 5.35, 6.9, 0.45, 0.35);
      if (q > 0.001) F.ov.quote({ o: q, main: '引擎发动之前，世界只是地图。', sub: "BEFORE THE ENGINE STARTS, THE WORLD IS ONLY A MAP.", mainLs: lerp(0.34, 0.22, eo(clamp((t - 5.35) / 1.0, 0, 1))) + 'em', lineW: eo(clamp((t - 5.5) / 0.9, 0, 1)) * 340, subO: sstep(5.7, 6.2, t) });
      F.ov.side('N 38°14′ E 94°07′ — ALT 3150M', win(t, 1.0, 6.8, 0.6, 0.5) * 0.9);
    },
  });

  // ============================================================
  //  CHAPTER 01 — 启程 (14.0 s)
  // ============================================================
  SHOTS.push({
    id: 'ch1-open', dur: 4.4,
    setup: { x: 18, z: 118, heading: -2.48, time: 6.42, hud: false },
    cam: (S, t) => {
      const v = NML().vehicle, u = clamp(t / S.dur, 0, 1), k = eio(u);
      const h = v.heading, fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
      const back = 7.2 + 3.4 * k, side = 2.9 - 1.0 * k, hh = 1.45 + 5.6 * k;
      const px = v.pos.x - fx * back - rx * side, pz = v.pos.z - fz * back - rz * side;
      const ahead = 5 + 30 * k;
      return { px, py: Math.max(v.pos.y + hh, HGT(px, pz) + 1.0), pz, lx: v.pos.x + fx * ahead, ly: v.pos.y + 1.25 + 1.5 * k, lz: v.pos.z + fz * ahead, fov: 40 + 4 * k, sh: 0.012 };
    },
    overlay(t, S, F, U) {
      F.ov.bars(92);
      F.ov.shade(Math.max(1 - sstep(0, 0.6, t), sstep(S.dur - 0.3, S.dur, t) * 0));
      const o = win(t, 0.45, 3.85, 0.5, 0.45);
      const p = eo(clamp((t - 0.45) / 0.8, 0, 1));
      F.ov.chapter({ o, x: (1 - p) * -40, no: '01', label: 'CHAPTER 01 / 05', cn: '启程', en: 'THE DEPARTURE', cnLs: lerp(0.24, 0.14, eo(clamp((t - 0.45) / 1.0, 0, 1))) + 'em', noX: (1 - p) * -20, noO: sstep(0.45, 0.85, t) });
    },
  });
  SHOTS.push({
    id: 'ch1-chase', dur: 3.9,
    setup: { x: 16, z: 112, heading: 2.16, time: 6.95, hud: true, discovered: ['station'] },
    cam: 'game',
    drive: { path: [[30, 106], [88, 62], [160, 50], [208, 100]], cruise: 23, reach: 26, stop: 0.1 },
    overlay() {},
  });
  SHOTS.push({
    id: 'ch1-side', dur: 3.3,
    drive: { path: [[292, 148], [364, 172], [436, 208], [460, 226]], cruise: 24, reach: 24 },
    setup: { x: 268, z: 138, heading: 1.25, time: 6.82, hud: false },
    cam: (S, t) => fol(S, t, { a: 0.42, a2: 0.2, r: 10.5, r2: 8.8, h: 1.45, h2: 1.8, fov: 36, lookY: 1.45, lead: 4, sh: 0.028 }),
    overlay(t, S, F, U) {
      F.ov.bars(92);
      const o = win(t, 0.35, 3.05, 0.45, 0.4);
      F.ov.quote({ o, main: '五条车辙，六个坐标，一片无人区。', sub: "FIVE TRACKS · SIX COORDINATES · ONE NO-MAN'S LAND", mainLs: lerp(0.3, 0.2, eo(clamp((t - 0.35) / 0.9, 0, 1))) + 'em', lineW: eo(clamp((t - 0.5) / 0.9, 0, 1)) * 320, subO: sstep(0.65, 1.1, t) });
    },
  });
  SHOTS.push({
    id: 'ch1-front', dur: 2.4,
    drive: { path: [[208, 168]], cruise: 16, reach: 12, stop: 12, endSlow: 30 },
    setup: { x: 208, z: 131, heading: 0.0, time: 7.55, hud: false, speed: 7 },
    cam: wcam({
      p: (k) => [207.4 + k * 1.4, HGT(207.5, 164) + 0.62, 164.0 - k * 0.8],
      l: (k, S) => { const v = NML().vehicle; return [v.pos.x, v.pos.y + 1.15, v.pos.z]; },
      fov: 36, sh: 0.02, ease: (u) => u,
    }),
    overlay(t, S, F, U) {
      F.ov.bars(92);
      const o = win(t, 0.45, 2.2, 0.4, 0.35);
      F.ov.tag({ o, ico: '☀', title: '清晨', en: 'CLEAR MORNING', sub: '07:33 · 3°C · 海拔 3052M · 抓地力 100%', accent: '#ffb057', x: (1 - eo(clamp((t - 0.45) / 0.6, 0, 1))) * 30 });
    },
  });

  // ============================================================
  //  CHAPTER 02 — 地貌巡礼 (25.4 s)
  // ============================================================
  SHOTS.push({
    id: 'bi-steppe', dur: 5.2,
    drive: { path: [[466, -396], [505, -430], [545, -458]], cruise: 21, reach: 20 },
    setup: { x: 430, z: -360, heading: 2.45, time: 16.35, hud: false },
    cam: (S, t) => fol(S, t, { a: 0.95, a2: 1.55, r: 13, r2: 10, h: 6.4, h2: 2.4, fov: 36, lookY: 1.6, lead: 1.5, sh: 0.025 }),
    overlay(t, S, F, U) {
      F.ov.bars(92);
      const ch = win(t, 0.3, 2.3, 0.4, 0.35);
      F.ov.chapter({ o: ch, x: (1 - eo(clamp((t - 0.3) / 0.7, 0, 1))) * -40, no: '02', label: 'CHAPTER 02 / 05', cn: '地貌巡礼', en: 'FIVE BIOMES OF THE WILD', cnLs: lerp(0.22, 0.13, eo(clamp((t - 0.3) / 0.9, 0, 1))) + 'em' });
      const o = win(t, 2.55, 5.0, 0.45, 0.4);
      F.ov.caption({ o, y: (1 - eo(clamp((t - 2.55) / 0.6, 0, 1))) * 18, cn: '风语草原', en: 'WINDWHISPER STEPPE', no: '05 / 06', meta: '高山草甸 · 海拔 3226M · 16:21 · 车载测绘点', accent: '#b9e07a' });
    },
  });
  SHOTS.push({
    id: 'bi-gobi', dur: 5.0,
    drive: { path: [[470, 230], [530, 262], [585, 292]], cruise: 25, reach: 22, boost: true },
    setup: { x: 428, z: 208, heading: 1.03, time: 16.9, hud: false },
    cam: (S, t) => fol(S, t, { a: 0.12, a2: 0.3, r: 9.4, r2: 8.4, h: 2.3, h2: 1.6, fov: 40, lookY: 1.3, lead: 2.5, sh: 0.035 }),
    overlay(t, S, F, U) {
      F.ov.bars(92);
      const o = win(t, 0.45, 4.7, 0.5, 0.45);
      F.ov.caption({ o, y: (1 - eo(clamp((t - 0.45) / 0.6, 0, 1))) * 18, cn: '黑戈壁', en: 'BLACK GOBI', no: '06 / 06', meta: '砾石荒漠 · 海拔 3317M · 16:54 · 雅丹与沙丘', accent: '#ffc46b' });
    },
  });
  SHOTS.push({
    id: 'bi-canyon', dur: 5.4,
    drive: { path: [[-511, 520], [-493, 468], [-487, 440], [-478, 408]], cruise: 16, reach: 13 },
    setup: { x: -516, z: 556, heading: 2.86, time: 17.35, hud: false },
    cam: (S, t) => fol(S, t, { a: 0.32, a2: 0.82, r: 12.5, r2: 8.6, h: 4.4, h2: 1.5, fov: 38, lookY: 1.6, lead: 2, sh: 0.03 }),
    overlay(t, S, F, U) {
      F.ov.bars(92);
      const o = win(t, 0.5, 4.95, 0.5, 0.45);
      F.ov.caption({ o, y: (1 - eo(clamp((t - 0.5) / 0.6, 0, 1))) * 18, cn: '赤岩峡谷', en: 'CRIMSON CANYON', no: '03 / 06', meta: '赤岩峡谷 · 海拔 2921M · 17:21 · 河谷砾石', accent: '#ff8052' });
    },
  });
  SHOTS.push({
    id: 'bi-snow', dur: 5.0,
    drive: { path: [[-566, -457], [-590, -486], [-604, -504]], cruise: 12, reach: 14 },
    setup: { x: -550, z: -440, heading: -2.42, time: 15.9, hud: false },
    cam: (S, t) => {
      const v = NML().vehicle, k = eio(clamp(t / S.dur, 0, 1));
      const cx = -506 - 28 * k, cz = -400 - 24 * k;
      return { px: cx, py: HGT(cx, cz) + 23 - 10.5 * k, pz: cz, lx: v.pos.x - 3, ly: v.pos.y + 1.4, lz: v.pos.z - 3, fov: 35, sh: 0.018 };
    },
    overlay(t, S, F, U) {
      F.ov.bars(92);
      const o = win(t, 0.5, 4.6, 0.5, 0.45);
      F.ov.caption({ o, y: (1 - eo(clamp((t - 0.5) / 0.6, 0, 1))) * 18, cn: '雪峰垭口', en: 'FROSTSPIRE PASS', no: '04 / 06', meta: '西北雪山 · 海拔 4188M · 15:54 · 积雪路面', accent: '#d8ecff' });
    },
  });
  SHOTS.push({
    id: 'bi-mirror', dur: 4.8,
    setup: { x: 292, z: 452, heading: 1.2, time: 17.6, hud: false },
    cam: (S, t) => {
      const v = NML().vehicle, u = clamp(t / S.dur, 0, 1), k = eio(u);
      const a = 1.15 + k * 1.55, r = lerp(24, 15, k), h = lerp(12, 5.5, k);
      const px = v.pos.x + Math.sin(a) * r, pz = v.pos.z + Math.cos(a) * r;
      return { px, py: Math.max(v.pos.y + h, HGT(px, pz) + 1.5), pz, lx: v.pos.x, ly: v.pos.y + 1.2, lz: v.pos.z, fov: 40, sh: 0.015 };
    },
    overlay(t, S, F, U) {
      F.ov.bars(92);
      const o = win(t, 0.4, 4.45, 0.45, 0.4);
      F.ov.caption({ o, y: (1 - eo(clamp((t - 0.4) / 0.6, 0, 1))) * 18, cn: '天空之镜', en: 'MIRROR OF HEAVEN', no: '02 / 06', meta: '盐湖盆地 · 海拔 2906M · 17:36 · 盐壳与浅水', accent: '#9fe6ff' });
    },
  });

  // ============================================================
  //  CHAPTER 03 — 风雨与昼夜 (26.2 s)
  // ============================================================
  SHOTS.push({
    id: 'wx-rain1', dur: 4.3,
    drive: { path: [[282, 452], [306, 442]], cruise: 10, reach: 6, endSlow: 16 },
    setup: { x: 246, z: 466, heading: 1.35, time: 15.85, weather: 'rain', hud: false },
    cam: (S, t) => fol(S, t, { a: 2.32, a2: 2.05, r: 8.6, r2: 7.8, h: 1.25, fov: 38, lookY: 1.3, lead: 1.2, sh: 0.032 }),
    overlay(t, S, F, U) {
      F.ov.bars(92);
      F.ov.flash(Math.max(0, 0.34 * (1 - Math.abs(t - 3.3) * 9)));
      const ch = win(t, 0.3, 2.15, 0.4, 0.35);
      F.ov.chapter({ o: ch, x: (1 - eo(clamp((t - 0.3) / 0.7, 0, 1))) * -40, no: '03', label: 'CHAPTER 03 / 05', cn: '风雨与昼夜', en: 'WEATHER & TIME', cnLs: lerp(0.2, 0.12, eo(clamp((t - 0.3) / 0.9, 0, 1))) + 'em' });
      const o = win(t, 2.4, 4.2, 0.35, 0.3);
      F.ov.tag({ o, ico: '☂', title: '冷雨', en: 'COLD RAIN', sub: '15:51 · 11°C · 抓地力 −42% · 能见度 300M', accent: '#8fd0ff', x: (1 - eo(clamp((t - 2.4) / 0.5, 0, 1))) * 30 });
    },
  });
  SHOTS.push({
    id: 'wx-rain2', dur: 2.9,
    drive: { path: [[300, 474], [340, 470]], cruise: 13, reach: 10 },
    setup: { x: 228, z: 470, heading: 1.5, time: 16.1, weather: 'rain', hud: false },
    cam: (S, t) => fol(S, t, { a: 0.45, a2: 0.35, r: 7.8, h: 1.15, fov: 42, lookY: 1.2, lead: 2.2, sh: 0.04 }),
    overlay(t, S, F, U) {
      F.ov.bars(92);
      F.ov.flash(Math.max(0, 0.45 * (1 - Math.abs(t - 1.15) * 10)));
      const o = win(t, 0.25, 2.8, 0.3, 0.3);
      F.ov.tag({ o, ico: '☂', title: '冷雨', en: 'COLD RAIN', sub: '16:06 · 11°C · 抓地力 −42% · 能见度 300M', accent: '#8fd0ff' });
    },
  });
  SHOTS.push({
    id: 'wx-sand', dur: 3.5,
    drive: { path: [[520, 252], [566, 268]], cruise: 19, reach: 16 },
    setup: { x: 466, z: 234, heading: 1.2, time: 13.35, weather: 'sandstorm', hud: false },
    cam: (S, t) => fol(S, t, { a: 2.36, a2: 2.14, r: 8.2, r2: 7.6, h: 1.2, fov: 39, lookY: 1.25, lead: 1, sh: 0.05 }),
    overlay(t, S, F, U) {
      F.ov.bars(92);
      const o = win(t, 0.3, 3.35, 0.35, 0.3);
      F.ov.tag({ o, ico: '≋', title: '沙尘暴', en: 'SANDSTORM', sub: '13:21 · 26°C · 能见度 40M · 抓地力 −30%', accent: '#ffb057', x: (1 - eo(clamp((t - 0.3) / 0.5, 0, 1))) * 30 });
    },
  });
  SHOTS.push({
    id: 'wx-snow', dur: 3.3,
    drive: { path: [[-566, -458], [-590, -486]], cruise: 11, reach: 12 },
    setup: { x: -536, z: -427, heading: -2.33, time: 10.3, weather: 'snow', hud: false },
    cam: (S, t) => fol(S, t, { a: 2.42, a2: 2.18, r: 8.8, r2: 7.8, h: 1.25, h2: 1.5, fov: 37, lookY: 1.35, lead: 0.5, sh: 0.042 }),
    overlay(t, S, F, U) {
      F.ov.bars(92);
      const o = win(t, 0.3, 3.15, 0.35, 0.3);
      F.ov.tag({ o, ico: '❄', title: '风雪', en: 'SNOWSTORM', sub: '10:18 · −9°C · 能见度 30M · 抓地力 −45%', accent: '#d8ecff', x: (1 - eo(clamp((t - 0.3) / 0.5, 0, 1))) * 30 });
    },
  });
  SHOTS.push({
    id: 'wx-fog', dur: 3.0,
    drive: { path: [[322, 446]], cruise: 5, reach: 8, stop: 4, endSlow: 10 },
    setup: { x: 300, z: 464, heading: 2.42, time: 6.25, weather: 'fog', hud: false },
    cam: (S, t) => fol(S, t, { a: 0.65, a2: 0.85, r: 10.5, r2: 8.4, h: 2.1, h2: 1.55, fov: 36, lookY: 1.5, lead: 2, sh: 0.02 }),
    overlay(t, S, F, U) {
      F.ov.bars(92);
      const o = win(t, 0.3, 2.85, 0.35, 0.3);
      F.ov.tag({ o, ico: '☁', title: '晨雾', en: 'DEEP FOG', sub: '06:15 · 1°C · 能见度 80M · 盐湖盆地', accent: '#c9d6de', x: (1 - eo(clamp((t - 0.3) / 0.5, 0, 1))) * 30 });
    },
  });
  SHOTS.push({
    id: 'tm-sunset', dur: 4.6,
    drive: { path: [[292, 430], [240, 432], [196, 436]], cruise: 15, reach: 18 },
    setup: { x: 336, z: 426, heading: -1.62, time: 18.02, hud: false },
    cam: (S, t) => fol(S, t, { a: 0.4, a2: 0.24, r: 10.2, r2: 9.2, h: 1.5, h2: 1.9, fov: 38, lookY: 1.6, lead: 4.5, sh: 0.028 }),
    overlay(t, S, F, U) {
      F.ov.bars(92);
      const o = win(t, 0.4, 4.4, 0.45, 0.4);
      F.ov.tag({ o, ico: '◐', title: '日落', en: 'GOLDEN HOUR', sub: '18:01 · 12°C · 金色时刻 · 盐湖盆地', accent: '#ff9e58', x: (1 - eo(clamp((t - 0.4) / 0.5, 0, 1))) * 30 });
    },
  });
  SHOTS.push({
    id: 'tm-night', dur: 4.6,
    setup: { x: 40, z: 132, heading: -2.5, time: 22.5, hud: false },
    cam: (S, t) => fol(S, t, { a: 2.55, a2: 2.15, r: 8.6, r2: 7.4, h: 0.95, h2: 1.25, fov: 36, lookY: 3.3, lead: -3, sh: 0.016 }),
    overlay(t, S, F, U) {
      F.ov.bars(92);
      const o = win(t, 0.35, 4.4, 0.4, 0.4);
      F.ov.tag({ o, ico: '✦', title: '星夜', en: 'CLEAR NIGHT', sub: '22:31 · −4°C · 晴朗无云 · 星野可见', accent: '#9fe2f0', x: (1 - eo(clamp((t - 0.35) / 0.5, 0, 1))) * 30 });
      const q = win(t, 0.9, 4.35, 0.5, 0.4);
      F.ov.quote({ o: q, main: '把车停在星光下。', sub: 'PARK UNDER THE STARS', mainLs: lerp(0.3, 0.22, eo(clamp((t - 0.9) / 0.9, 0, 1))) + 'em', lineW: eo(clamp((t - 1.05) / 0.9, 0, 1)) * 260, subO: sstep(1.2, 1.7, t) });
    },
  });

  // ============================================================
  //  CHAPTER 04 — 探索 (12.6 s)
  // ============================================================
  SHOTS.push({
    id: 'ex-scan', dur: 5.4,
    setup: { x: 294, z: 468, heading: 2.4, time: 17.45, hud: true, discovered: ['station', 'canyon', 'snow', 'steppe', 'gobi'], collected: [0, 1] },
    drive: { path: [[310, 452], [315, 448]], cruise: 8, reach: 3.5, stop: 2.5, endSlow: 10 },
    cam: (S, t) => fol(S, t, { a: 0.45, a2: 0.98, r: 12, r2: 10, h: 3.4, h2: 2.4, fov: 42, lookY: 1.5, lead: 1, sh: 0.02 }),
    beforeStep(t, S, g) {
      // guarantee the scan lands at t≈2.25s so the discovery card holds for ~3s
      if (t >= 2.25 && !g.game.discovered.has('mirror')) { g.game.scan.id = 'mirror'; g.game.scan.prog = Math.max(g.game.scan.prog, 0.97); }
    },
    overlay(t, S, F, U) {
      F.ov.bars(t < 2.2 ? 92 * (1 - sstep(1.9, 2.2, t)) : 0);
      F.ov.flash(Math.max(0, 0.28 * (1 - Math.abs(t - 0.25) * 5)));
    },
  });
  SHOTS.push({
    id: 'ex-crate', dur: 3.8,
    setup: { x: 312, z: 452, heading: 2.32, time: 17.52, hud: true, collected: [0, 1] },
    cam: 'game',
    drive: { path: [[330, 436], [338, 428]], cruise: 10, reach: 4, stop: 0, endSlow: 12 },
    overlay() {},
  });
  SHOTS.push({
    id: 'ex-map', dur: 3.4,
    setup: { x: 322, z: 452, heading: 1.5, time: 17.5, hud: false, collected: [0, 1, 2] },
    cam: 'game',
    afterStep(t, S, g) {
      if (t >= 0.25 && !g.game.mapOpen) g.openMap();
    },
    overlay(t, S, F, U) { F.ov.shade(t < 0.28 ? 1 - sstep(0.05, 0.28, t) : 0); },
  });

  // ============================================================
  //  CHAPTER 05 — finale montage (7.6 s)
  // ============================================================
  const stats = { items: [{ num: '06', lab: '处地标', en: 'LANDMARKS' }, { num: '12', lab: '个补给箱', en: 'SUPPLY CRATES' }, { num: '06', lab: '种天气', en: 'WEATHERS' }, { num: '01', lab: '片无人区', en: 'NO-MAN\'S LAND' }] };
  SHOTS.push({
    id: 'fin1-canyon', dur: 0.85,
    setup: { x: -505, z: 500, heading: 2.86, time: 17.4, weather: 'clear', hud: false, speed: 16 },
    input: () => ({ throttle: 1, boost: true }),
    cam: (S, t) => fol(S, t, { a: 1.6, a2: 1.5, r: 7.4, h: 0.95, fov: 34, lookY: 1.15, lead: 1.5, sh: 0.045 }),
    overlay(t, S, F, U) { F.ov.bars(0); F.ov.shade(cutIn(t, S.dur, 0.06, 0.08)); },
  });
  SHOTS.push({
    id: 'fin2-snow', dur: 0.85,
    drive: { path: [[-560, -450], [-588, -484]], cruise: 13, reach: 14 },
    setup: { x: -536, z: -425, heading: -2.42, time: 15.6, hud: false, speed: 10 },
    cam: (S, t) => fol(S, t, { a: 2.5, a2: 2.26, r: 8.8, r2: 8.0, h: 1.2, h2: 1.5, fov: 35, lookY: 1.35, lead: 0.5, sh: 0.038 }),
    overlay(t, S, F, U) { F.ov.shade(cutIn(t, S.dur, 0.06, 0.08)); },
  });
  SHOTS.push({
    id: 'fin3-lake', dur: 0.85,
    setup: { x: 306, z: 442, heading: -1.58, time: 18.04, weather: 'clear', hud: false, speed: 17 },
    input: () => ({ throttle: 1, boost: true }),
    cam: (S, t) => fol(S, t, { a: 2.38, a2: 2.2, r: 8.4, h: 1.1, fov: 36, lookY: 1.2, lead: 1.5, sh: 0.045 }),
    overlay(t, S, F, U) { F.ov.shade(cutIn(t, S.dur, 0.06, 0.08)); },
  });
  SHOTS.push({
    id: 'fin4-steppe', dur: 0.75,
    setup: { x: 444, z: -380, heading: 2.44, time: 16.5, hud: false, speed: 21 },
    input: () => ({ throttle: 1, boost: true }),
    cam: bodyCam([0.0, 0.92, 2.35], [0, 0.72, 20], (t) => 62 + t * 8, 0.022),
    overlay(t, S, F, U) { F.ov.shade(cutIn(t, S.dur, 0.06, 0.08)); },
  });
  SHOTS.push({
    id: 'fin5-night', dur: 0.95,
    drive: { path: [[4, 112], [-22, 88]], cruise: 13, reach: 14 },
    setup: { x: 30, z: 146, heading: -2.4, time: 22.5, hud: false },
    cam: wcam({ p: [11.5, HGT(11.5, 124) + 0.95, 124], l: (k, S) => { const v = NML().vehicle; return [v.pos.x, v.pos.y + 1.15, v.pos.z]; }, fov: 36, sh: 0.012, ease: (u) => u }),
    overlay(t, S, F, U) {
      const o = win(t, 0.08, 0.92, 0.08, 0.06);
      F.ov.stats({ o, ...stats, itemK: (t - 0.08) * 4 });
      F.ov.shade(cutIn(t, S.dur, 0.05, 0.07));
    },
  });
  SHOTS.push({
    id: 'fin6-rain', dur: 0.8,
    setup: { x: 246, z: 468, heading: 1.25, time: 16.1, weather: 'rain', hud: false, speed: 12 },
    input: () => ({ throttle: 1 }),
    cam: (S, t) => fol(S, t, { a: 0.42, r: 7.6, h: 1.1, fov: 44, lookY: 1.2, lead: 2.5, sh: 0.045 }),
    overlay(t, S, F, U) { F.ov.flash(Math.max(0, 0.4 * (1 - Math.abs(t - 0.3) * 10))); F.ov.stats({ o: win(t, 0.0, 0.9, 0.02, 0.05), ...stats }); F.ov.shade(cutIn(t, S.dur, 0.05, 0.06)); },
  });
  SHOTS.push({
    id: 'fin7-gobi', dur: 0.85,
    setup: { x: 456, z: 226, heading: 1.05, time: 17.0, weather: 'clear', hud: false, speed: 18 },
    input: () => ({ throttle: 1, boost: true }),
    cam: (S, t) => fol(S, t, { a: 2.45, a2: 2.3, r: 8, h: 1.0, fov: 36, lookY: 1.2, lead: 1.2, sh: 0.05 }),
    overlay(t, S, F, U) { F.ov.stats({ o: win(t, 0.0, 0.9, 0.02, 0.05), ...stats }); F.ov.shade(cutIn(t, S.dur, 0.05, 0.06)); },
  });
  SHOTS.push({
    id: 'fin8-dawn', dur: 0.95,
    setup: { x: 18, z: 118, heading: -2.48, time: 6.55, hud: false },
    cam: (S, t) => {
      const v = NML().vehicle, u = clamp(t / S.dur, 0, 1), k = eio(u);
      const h = v.heading, fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
      const back = 9 + 2.5 * k, side = 2.2, hh = 2.2 + 4.2 * k;
      return { px: v.pos.x - fx * back - rx * side, py: Math.max(v.pos.y + hh, HGT(v.pos.x - fx * back, v.pos.z - fz * back) + 1.0), pz: v.pos.z - fz * back - rz * side, lx: v.pos.x + fx * 14, ly: v.pos.y + 2.0, lz: v.pos.z + fz * 14, fov: 42, sh: 0.012 };
    },
    overlay(t, S, F, U) { F.ov.stats({ o: win(t, 0.0, 1.0, 0.02, 0.05), ...stats }); F.ov.shade(cutIn(t, S.dur, 0.05, 0.06)); },
  });
  SHOTS.push({
    id: 'fin9-mirror', dur: 0.9,
    setup: { x: 292, z: 452, heading: 1.2, time: 17.62, weather: 'clear', hud: false },
    cam: (S, t) => {
      const v = NML().vehicle, u = clamp(t / S.dur, 0, 1), k = eio(u);
      const a = 1.6 + k * 1.0, r = lerp(19, 11, k), h = lerp(8.5, 3.6, k);
      const px = v.pos.x + Math.sin(a) * r, pz = v.pos.z + Math.cos(a) * r;
      return { px, py: Math.max(v.pos.y + h, HGT(px, pz) + 1.5), pz, lx: v.pos.x, ly: v.pos.y + 1.2, lz: v.pos.z, fov: 40, sh: 0.015 };
    },
    overlay(t, S, F, U) { F.ov.stats({ o: 1, ...stats }); F.ov.shade(Math.max(cutIn(t, S.dur, 0.02, 0.07), 0)); },
  });

  // ============================================================
  //  END CARD — 6.2 s
  // ============================================================
  SHOTS.push({
    id: 'end', dur: 6.2,
    setup: { x: 18, z: 118, heading: -2.48, time: 22.62, weather: 'clear', hud: false },
    cam: (S, t) => {
      const v = NML().vehicle, k = clamp(t / S.dur, 0, 1);
      const h = v.heading, fx = Math.sin(h), fz = Math.cos(h);
      const ang = h + Math.PI + 0.28 + k * 0.16, r = 15 - k * 1.5;
      const px = v.pos.x + Math.sin(ang) * r, pz = v.pos.z + Math.cos(ang) * r;
      return { px, py: Math.max(v.pos.y + 3.4, HGT(px, pz) + 1.2), pz, lx: v.pos.x + fx * 6, ly: v.pos.y + 3.6, lz: v.pos.z + fz * 6, fov: 38, sh: 0.01 };
    },
    overlay(t, S, F, U) {
      const k = (a, b) => sstep(a, b, t);
      const dim = k(0.0, 0.5);
      F.ov.shade(Math.max(1 - sstep(0, 0.45, t), sstep(S.dur - 1.0, S.dur - 0.15, t)));
      F.ov.dim(dim * 0.74);
      const slide = (a) => (1 - eo(clamp((t - a) / 0.7, 0, 1))) * 26;
      F.ov.end({
        o: 1, y: slide(0.5) * 0.4,
        kids: [
          k(0.35, 0.85) * (1 - sstep(5.3, 5.8, t)), // kicker
          k(0.5, 0.9) * (1 - sstep(5.3, 5.8, t)),  // cn
          k(0.85, 1.25) * (1 - sstep(5.3, 5.8, t)), // en
          k(1.0, 1.45) * (1 - sstep(5.3, 5.8, t)),  // rule
          k(1.35, 1.8) * (1 - sstep(5.3, 5.8, t)),  // tag1
          k(2.05, 2.55) * (1 - sstep(5.3, 5.8, t)), // tag2
          k(2.6, 3.1) * (1 - sstep(5.3, 5.8, t)),   // chips
          k(3.05, 3.55) * (1 - sstep(5.3, 5.8, t)), // credits
          k(3.4, 3.9) * (1 - sstep(5.3, 5.8, t)),   // foot
        ],
      });
    },
  });

  // ---------- SCOUT (preview only, removed for final) ----------
  const scout = [];
  scout.push({
    id: 'sc-snow-a', dur: 3.0,
    drive: { path: [[-560, -450], [-588, -484], [-602, -502]], cruise: 12, reach: 14 },
    setup: { x: -540, z: -430, heading: -2.42, time: 15.6, hud: false },
    cam: (S, t) => fol(S, t, { a: 0.3, a2: 0.16, r: 12, r2: 9.5, h: 2.3, h2: 2.7, fov: 34, lookY: 1.7, lead: 3, sh: 0.03 }),
  });
  scout.push({
    id: 'sc-snow-b', dur: 3.0,
    drive: { path: [[-560, -450], [-588, -484], [-602, -502]], cruise: 12, reach: 14 },
    setup: { x: -532, z: -422, heading: -2.42, time: 8.2, hud: false },
    cam: (S, t) => fol(S, t, { a: 0.5, a2: 0.3, r: 16, r2: 12, h: 8, h2: 5, fov: 34, lookY: 1.9, lead: 4, sh: 0.03 }),
  });
  scout.push({
    id: 'sc-snow-c', dur: 3.0,
    drive: { path: [[-566, -457], [-590, -486], [-604, -504]], cruise: 12, reach: 14 },
    setup: { x: -540, z: -430, heading: -2.42, time: 15.6, hud: false },
    cam: wcam({ p: (k) => [-569 + k * 0.4, HGT(-569, -449) + 0.85, -449], l: (k, S) => { const v = NML().vehicle; return [v.pos.x, v.pos.y + 1.2, v.pos.z]; }, fov: 36, sh: 0.014, ease: (u) => u }),
  });
  scout.push({
    id: 'sc-snow-d', dur: 3.0,
    drive: { path: [[-582, -476], [-602, -500]], cruise: 9, reach: 14 },
    setup: { x: -566, z: -458, heading: -2.42, time: 15.9, hud: false },
    cam: wcam({ p: (k) => [-540 - k * 12, HGT(-540, -400) + 20 - k * 3, -400 - k * 14], l: (k, S) => { const v = NML().vehicle; return [v.pos.x - 6, v.pos.y + 1.5, v.pos.z - 6]; }, fov: 34, sh: 0.02, ease: (u) => u }),
  });
  scout.push({
    id: 'sc-snow-e', dur: 3.0,
    drive: { path: [[-560, -450], [-588, -484], [-602, -502]], cruise: 13, reach: 14 },
    setup: { x: -540, z: -430, heading: -2.42, time: 15.6, hud: false },
    cam: (S, t) => fol(S, t, { a: 2.5, a2: 2.3, r: 9, h: 1.2, h2: 1.5, fov: 35, lookY: 1.35, lead: 0.5, sh: 0.032 }),
  });
  scout.push({
    id: 'sc-snow-f', dur: 3.0,
    setup: { x: -590, z: -486, heading: -2.42, time: 16.2, hud: false },
    cam: (S, t) => fol(S, t, { a: 1.45, a2: 1.9, r: 10, r2: 8, h: 1.3, h2: 2.0, fov: 35, lookY: 1.6, lead: 2, sh: 0.02 }),
  });
  window.SCOUT = scout;

  window.SHOTS = SHOTS;
  F.define(SHOTS);
})();
