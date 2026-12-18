// ============================================================
//  timeline_bili.js — 《无人之境》B站实机演示版
//  37.92 s · 125 BPM · 79 beats · 16 shots, cuts land on the beat
//  usage: node tools/record.mjs --timeline tools/film/timeline_bili.js ...
// ============================================================
(function () {
  const F = window.FILM, U = window.FU;
  const NML = () => window.__NML__;
  const { clamp, lerp, sstep, eio, eo, win } = U;
  const HGT = (x, z) => window.__NML__.heightAt(x, z);

  const BEAT = 0.48;                 // 125 BPM
  const B = (n) => +(n * BEAT).toFixed(3);
  // keep throttle (and boost) held through the 0.5 s warm-up so driving shots start already at speed
  const warmGo = (boost = false) => (S, t, g) => { g.keys.KeyW = true; if (boost) g.keys.ShiftLeft = true; };

  // ---------- camera builders (same conventions as timeline.js) ----------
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

  // ---------- one-time overlay skin for the Bilibili cut ----------
  let skinned = false;
  function skin() {
    if (skinned) return; skinned = true;
    const note = document.querySelector('#fbar-bot .fbar-note');
    if (note) note.innerHTML = "无人之境 · NO MAN'S LAND — <b>实机录制</b> IN-ENGINE FOOTAGE · 1080P · 60FPS";
    const e = document.querySelector('#ft-end'); if (!e) return;
    e.querySelector('.en-kicker').textContent = 'OPEN-WORLD OVERLAND EXPEDITION · 浏览器实机演示';
    e.querySelector('.en-chips').innerHTML = '<span><b>06</b> 处地标</span><span><b>12</b> 个补给箱</span><span><b>06</b> 种天气</span><span><b>01</b> 片无人区</span>';
    e.querySelector('.en-credits').innerHTML = 'THREE.JS · WEBGL2 · <b>100% 程序化生成</b> · 零外部贴图 / 模型 / 音效素材 · 画面为游戏实时渲染录制';
    e.querySelector('.en-foot').textContent = '浏览器实机录制 · 在线试玩  lzfxisxji.github.io/no-mans-land';
  }

  const SHOTS = [];
  const BARS = 84;

  // ============================================================
  //  0.00 – 2.88  HOOK — 盐湖落日，浅水飞驰
  // ============================================================
  SHOTS.push({
    id: 'k1-lake', dur: B(6),
    setup: { x: 304, z: 438, heading: -1.56, time: 18.04, weather: 'clear', hud: false, speed: 15 },
    drive: { path: [[268, 435], [228, 435]], cruise: 18, reach: 14, boost: false },
    warmInput: warmGo(),
    cam: (S, t) => fol(S, t, { a: 2.42, a2: 2.22, r: 8.8, r2: 7.9, h: 1.08, h2: 1.22, fov: 36, lookY: 1.24, lead: 1.6, sh: 0.042 }),
    overlay(t, S, F, U) { skin(); F.ov.bars(BARS); },
  });

  // ============================================================
  //  2.88 – 5.28  TITLE SLAM — 雪峰垭口航拍 + 标题
  // ============================================================
  SHOTS.push({
    id: 'k2-snow', dur: B(5),
    drive: { path: [[-566, -457], [-590, -486], [-604, -504]], cruise: 13, reach: 14 },
    setup: { x: -550, z: -440, heading: -2.42, time: 15.9, weather: 'clear', hud: false, speed: 11 },
    warmInput: warmGo(),
    cam: (S, t) => {
      const v = NML().vehicle, k = eio(clamp(t / S.dur, 0, 1));
      const cx = -498 - 30 * k, cz = -394 - 24 * k;
      return { px: cx, py: HGT(cx, cz) + 21 - 8.5 * k, pz: cz, lx: v.pos.x - 3, ly: v.pos.y + 1.5, lz: v.pos.z - 3, fov: 35, sh: 0.018 };
    },
    overlay(t, S, F, U) {
      F.ov.bars(BARS);
      const o = win(t, 0.08, 2.28, 0.26, 0.34);
      F.ov.dim(win(t, 0.04, 2.3, 0.3, 0.4) * 0.46);
      F.ov.title({
        o, y: (1 - eo(clamp((t - 0.1) / 0.55, 0, 1))) * 30, s: 0.6 + (1 - eo(clamp((t - 0.1) / 0.9, 0, 1))) * 0.05, blur: 0,
        kick: sstep(0.18, 0.46, t), cn: 1, cnLs: lerp(0.32, 0.14, eo(clamp((t - 0.1) / 0.8, 0, 1))) + 'em',
        en: sstep(0.24, 0.54, t), enLs: lerp(0.3, 0.56, eo(clamp((t - 0.24) / 0.8, 0, 1))) + 'em', enY: (1 - eo(clamp((t - 0.24) / 0.5, 0, 1))) * 16,
        rule: sstep(0.32, 0.6, t), ruleW: eo(clamp((t - 0.32) / 0.7, 0, 1)) * 300,
        sub: sstep(0.4, 0.7, t), subY: (1 - eo(clamp((t - 0.4) / 0.45, 0, 1))) * 12,
      });
    },
  });

  // ============================================================
  //  5.28 – 7.20  冷雨 + 闪电
  // ============================================================
  SHOTS.push({
    id: 'k3-rain', dur: B(4),
    drive: { path: [[300, 474], [340, 470]], cruise: 14, reach: 10 },
    setup: { x: 226, z: 470, heading: 1.5, time: 16.1, weather: 'rain', hud: false, speed: 12 },
    warmInput: warmGo(),
    cam: (S, t) => fol(S, t, { a: 0.45, a2: 0.34, r: 7.8, h: 1.15, fov: 42, lookY: 1.2, lead: 2.2, sh: 0.04 }),
    overlay(t, S, F, U) {
      F.ov.bars(BARS);
      F.ov.flash(Math.max(0, 0.46 * (1 - Math.abs(t - 0.62) * 9)));
      const o = win(t, 0.16, 1.9, 0.24, 0.22);
      F.ov.tag({ o, ico: '☂', title: '冷雨', en: 'COLD RAIN', sub: '15:51 · 11°C · 抓地力 −42% · 能见度 300M', accent: '#8fd0ff', x: (1 - eo(clamp((t - 0.16) / 0.45, 0, 1))) * 30 });
    },
  });

  // ============================================================
  //  7.20 – 9.60  赤岩峡谷 · 河道穿越
  // ============================================================
  SHOTS.push({
    id: 'k4-canyon', dur: B(5),
    drive: { path: [[-511, 520], [-493, 468], [-487, 440], [-478, 408]], cruise: 20, reach: 13, boost: true },
    setup: { x: -517, z: 558, heading: 2.86, time: 17.35, hud: false, speed: 15 },
    warmInput: warmGo(true),
    cam: (S, t) => fol(S, t, { a: 0.36, a2: 0.7, r: 11.5, r2: 8.4, h: 3.8, h2: 1.6, fov: 38, lookY: 1.6, lead: 2.2, sh: 0.032 }),
    overlay(t, S, F, U) {
      F.ov.bars(BARS);
      const o = win(t, 0.2, 2.3, 0.3, 0.28);
      F.ov.caption({ o, y: (1 - eo(clamp((t - 0.2) / 0.5, 0, 1))) * 18, cn: '赤岩峡谷', en: 'CRIMSON CANYON', no: '03 / 06', meta: '赤岩峡谷 · 海拔 2921M · 17:21 · 河谷砾石', accent: '#ff8052' });
    },
  });

  // ============================================================
  //  9.60 – 12.00  风语草原
  // ============================================================
  SHOTS.push({
    id: 'k5-steppe', dur: B(5),
    drive: { path: [[466, -396], [505, -430], [545, -458]], cruise: 22, reach: 20 },
    setup: { x: 430, z: -360, heading: 2.45, time: 16.35, hud: false, speed: 17 },
    warmInput: warmGo(),
    cam: (S, t) => fol(S, t, { a: 0.8, a2: 1.4, r: 12.5, r2: 9.2, h: 6.0, h2: 2.2, fov: 36, lookY: 1.55, lead: 1.5, sh: 0.026 }),
    overlay(t, S, F, U) {
      F.ov.bars(BARS);
      const o = win(t, 0.2, 2.3, 0.3, 0.28);
      F.ov.caption({ o, y: (1 - eo(clamp((t - 0.2) / 0.5, 0, 1))) * 18, cn: '风语草原', en: 'WINDWHISPER STEPPE', no: '05 / 06', meta: '高山草甸 · 海拔 3226M · 16:21 · 车载测绘点', accent: '#b9e07a' });
    },
  });

  // ============================================================
  //  12.00 – 14.40  真实驾驶舱：追尾视角 + HUD
  // ============================================================
  SHOTS.push({
    id: 'k6-hud', dur: B(5),
    setup: { x: 56, z: 84, heading: 2.2, time: 6.95, hud: true, discovered: ['station'], speed: 18 },
    cam: 'game',
    drive: { path: [[88, 62], [160, 50], [208, 100]], cruise: 27, reach: 20, stop: 0.1 },
    overlay() {},
  });

  // ============================================================
  //  14.40 – 16.32  星夜慢行
  // ============================================================
  SHOTS.push({
    id: 'k7-night', dur: B(4),
    drive: { path: [[28, 118], [10, 102]], cruise: 9, reach: 10 },
    setup: { x: 42, z: 134, heading: -2.5, time: 22.5, hud: false, speed: 9 },
    warmInput: warmGo(),
    cam: (S, t) => fol(S, t, { a: 2.5, a2: 2.2, r: 8.6, r2: 7.6, h: 1.0, h2: 1.3, fov: 36, lookY: 2.8, lead: -3, sh: 0.016 }),
    overlay(t, S, F, U) {
      F.ov.bars(BARS);
      const o = win(t, 0.14, 1.88, 0.22, 0.22);
      F.ov.tag({ o, ico: '✦', title: '星夜', en: 'CLEAR NIGHT', sub: '22:31 · −4°C · 晴朗无云 · 星野可见', accent: '#9fe2f0', x: (1 - eo(clamp((t - 0.14) / 0.4, 0, 1))) * 30 });
    },
  });

  // ============================================================
  //  16.32 – 18.24  沙尘暴
  // ============================================================
  SHOTS.push({
    id: 'k8-sand', dur: B(4),
    // coast straight ahead (heading 1.20) — keeps ~15 m clear of the rusted tanker at (516.5, 253.5)
    setup: { x: 464, z: 233, heading: 1.2, time: 13.35, weather: 'sandstorm', hud: false, speed: 17 },
    warmInput: warmGo(),
    cam: (S, t) => fol(S, t, { a: 2.36, a2: 2.16, r: 8.2, r2: 7.6, h: 1.2, fov: 39, lookY: 1.25, lead: 1, sh: 0.05 }),
    overlay(t, S, F, U) {
      F.ov.bars(BARS);
      const o = win(t, 0.14, 1.88, 0.22, 0.22);
      F.ov.tag({ o, ico: '≋', title: '沙尘暴', en: 'SANDSTORM', sub: '13:21 · 26°C · 能见度 40M · 抓地力 −30%', accent: '#ffb057', x: (1 - eo(clamp((t - 0.14) / 0.4, 0, 1))) * 30 });
    },
  });

  // ============================================================
  //  18.24 – 20.16  风雪爬坡
  // ============================================================
  SHOTS.push({
    id: 'k9-snowstorm', dur: B(4),
    drive: { path: [[-566, -458], [-590, -486], [-606, -506]], cruise: 12, reach: 12 },
    setup: { x: -534, z: -425, heading: -2.33, time: 10.3, weather: 'snow', hud: false, speed: 10 },
    warmInput: warmGo(),
    cam: (S, t) => fol(S, t, { a: 2.42, a2: 2.2, r: 8.8, r2: 7.8, h: 1.25, h2: 1.5, fov: 37, lookY: 1.35, lead: 0.5, sh: 0.042 }),
    overlay(t, S, F, U) {
      F.ov.bars(BARS);
      const o = win(t, 0.14, 1.88, 0.22, 0.22);
      F.ov.tag({ o, ico: '❄', title: '风雪', en: 'SNOWSTORM', sub: '10:18 · −9°C · 能见度 30M · 抓地力 −45%', accent: '#d8ecff', x: (1 - eo(clamp((t - 0.14) / 0.4, 0, 1))) * 30 });
    },
  });

  // ============================================================
  //  20.16 – 23.04  玩法：测绘 → 发现档案
  // ============================================================
  SHOTS.push({
    id: 'k10-scan', dur: B(6),
    setup: { x: 294, z: 468, heading: 2.4, time: 17.45, hud: true, discovered: ['station', 'canyon', 'snow', 'steppe', 'gobi'], collected: [0, 1], speed: 7 },
    warmInput: warmGo(),
    drive: { path: [[310, 452], [315, 448]], cruise: 8, reach: 3.5, stop: 2.5, endSlow: 10 },
    cam: (S, t) => fol(S, t, { a: 0.45, a2: 0.92, r: 12, r2: 10, h: 3.4, h2: 2.5, fov: 42, lookY: 1.5, lead: 1, sh: 0.02 }),
    beforeStep(t, S, g) {
      if (t >= 0.95 && !g.game.discovered.has('mirror')) { g.game.scan.id = 'mirror'; g.game.scan.prog = Math.max(g.game.scan.prog, 0.97); }
    },
    overlay(t, S, F, U) { F.ov.bars(BARS * (1 - sstep(0.82, 1.08, t))); },
  });

  // ============================================================
  //  23.04 – 24.96  玩法：拾取补给箱
  // ============================================================
  SHOTS.push({
    id: 'k11-crate', dur: B(4),
    setup: { x: 327, z: 441, heading: 2.42, time: 17.52, hud: true, collected: [0, 1], speed: 13 },
    warmInput: warmGo(),
    cam: 'game',
    drive: { path: [[333, 433], [338, 429]], cruise: 15, reach: 4.5, stop: 3.2, endSlow: 10 },
    overlay() {},
  });

  // ============================================================
  //  24.96 – 27.36  全域测绘图
  // ============================================================
  SHOTS.push({
    id: 'k12-map', dur: B(5),
    setup: { x: 322, z: 452, heading: 1.5, time: 17.5, hud: false, collected: [0, 1, 2] },
    cam: 'game',
    afterStep(t, S, g) { if (t >= 0 && !g.game.mapOpen) g.openMap(); },
    overlay(t, S, F, U) { F.ov.shade(t < 0.05 ? 1 - sstep(0, 0.05, t) : 0); },
  });

  // ============================================================
  //  27.36 – 29.28  前保险杠视角 · 草原疾驰
  // ============================================================
  SHOTS.push({
    id: 'k13-pov', dur: B(4),
    // line offset ~21 m right of the yurt camp centre line -> passes the camp & the steppe sign ~5 m on the left, no contact
    setup: { x: 464.5, z: -367.5, heading: 2.44, time: 16.5, hud: false, speed: 21 },
    input: () => ({ throttle: 1, boost: true }),
    cam: bodyCam([0.0, 1.56, 1.0], [0, 1.16, 20], (t) => 54 + t * 10, 0.02),
    overlay(t, S, F, U) { F.ov.bars(BARS); },
  });

  // ============================================================
  //  29.28 – 31.20  黑戈壁
  // ============================================================
  SHOTS.push({
    id: 'k14-gobi', dur: B(4),
    // approach the wreck cluster from the north-west at a saner pace: the car only covers ~44 m in the shot and
    // ends ~14 m short of the tanker collider, with the rusted tanker + beacon sitting ahead-right in frame
    drive: { path: [[500, 245], [540, 266], [585, 292]], cruise: 20, reach: 22, boost: false },
    setup: { x: 460, z: 225, heading: 1.12, time: 17.2, hud: false, speed: 16 },
    warmInput: warmGo(),
    cam: (S, t) => fol(S, t, { a: 0.12, a2: 0.28, r: 9.4, r2: 8.4, h: 2.2, h2: 1.55, fov: 40, lookY: 1.3, lead: 2.5, sh: 0.035 }),
    overlay(t, S, F, U) {
      F.ov.bars(BARS);
      const o = win(t, 0.16, 1.82, 0.26, 0.22);
      F.ov.caption({ o, y: (1 - eo(clamp((t - 0.16) / 0.45, 0, 1))) * 18, cn: '黑戈壁', en: 'BLACK GOBI', no: '06 / 06', meta: '砾石荒漠 · 海拔 3317M · 16:54 · 雅丹与沙丘', accent: '#ffc46b' });
    },
  });

  // ============================================================
  //  31.20 – 33.60  低机位收车
  // ============================================================
  SHOTS.push({
    id: 'k15-front', dur: B(5),
    drive: { path: [[208, 168]], cruise: 16, reach: 12, stop: 12, endSlow: 30 },
    setup: { x: 208, z: 131, heading: 0.0, time: 17.6, hud: false, speed: 7 },
    cam: wcam({
      p: (k) => [207.4 + k * 1.4, HGT(207.5, 164) + 0.62, 164.0 - k * 0.8],
      l: (k, S) => { const v = NML().vehicle; return [v.pos.x, v.pos.y + 1.15, v.pos.z]; },
      fov: 36, sh: 0.02, ease: (u) => u,
    }),
    overlay(t, S, F, U) { F.ov.bars(BARS); },
  });

  // ============================================================
  //  33.60 – 37.92  片尾卡
  // ============================================================
  SHOTS.push({
    id: 'k16-end', dur: B(9),
    setup: { x: 292, z: 452, heading: 1.2, time: 18.34, hud: false },
    cam: wcam({ p: (k) => [318 - 10 * k, 6.4 + 2.6 * k, 418 - 8 * k], l: [262, 3.2, 520], fov: 38, sh: 0.006, ease: (u) => u }),
    overlay(t, S, F, U) {
      skin();
      F.ov.bars(0);
      const k = (a, b) => sstep(a, b, t);
      F.ov.shade(sstep(3.7, 4.2, t));
      F.ov.dim(k(0.0, 0.5) * 0.6);
      F.ov.end({
        o: 1, y: (1 - eo(clamp((t - 0.04) / 0.6, 0, 1))) * 18,
        kids: [
          k(0.06, 0.32), // kicker
          k(0.1, 0.46),  // 无人之境
          k(0.26, 0.6),  // NO MAN'S LAND
          k(0.42, 0.7),  // rule
          k(0.6, 0.88),  // tag1
          k(0.78, 1.06), // tag2
          k(1.0, 1.32),  // chips
          k(1.22, 1.54), // credits
          k(1.44, 1.76), // foot
        ],
      });
    },
  });

  window.SHOTS_BILI = SHOTS;
  F.define(SHOTS);
})();
