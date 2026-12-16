import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const OUT = 'tools/shots';
fs.mkdirSync(OUT, { recursive: true });
const W = 1280, H = 720;
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required', `--window-size=${W},${H}`, '--hide-scrollbars'],
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
  protocolTimeout: 300000,
});
const page = await browser.newPage();
const logs = [];
page.on('console', (m) => { const t = m.text(); if (!/ReadPixels|GPU stall/.test(t)) logs.push(`[${m.type()}] ${t}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message} :: ${(e.stack || '').split('\n').slice(0, 3).join(' | ')}`));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name, wait = 2600) => { await sleep(wait); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('shot', name); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const key = async (code, down) => ev((c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true })), code, down);
const tap = async (code) => { await key(code, true); await sleep(60); await key(code, false); };
const info = async (tag) => { const s = await ev(() => { const g = window.__NML__, v = g.vehicle, st = g.state; return { mode: st.mode, camMode: st.camMode, x: Math.round(v.pos.x), z: Math.round(v.pos.z), kmh: +v.speedKmh.toFixed(0), disc: Object.keys(st.game.discovered), col: st.game.collected ? st.game.collected.size : undefined, modal: st.game.modalOpen, map: st.game.mapOpen, paused: st.game.paused, photo: st.game.photo.on, err: window.__NML_ERROR__ || null }; }); console.log(tag, JSON.stringify(s)); return s; };

await page.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 150; i++) {
  const st = await ev(() => ({ err: window.__NML_ERROR__ || null, ok: !!window.__NML__ && window.__NML__.state.mode === 'title' }));
  if (st.ok) break; if (st.err) { console.log('INIT ERROR', st.err); process.exit(1); }
  await sleep(1000);
}
await sleep(1500);
// 真实点击“开始远征”
const startVisible = await ev(() => { const b = document.getElementById('btn-start'); const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, hidden: document.getElementById('start-screen').classList.contains('hidden') }; });
console.log('start button', JSON.stringify(startVisible));
await page.click('#btn-start');
await sleep(3500);
await info('after click start');

// 沙尘暴
await ev(() => { window.__NML__.setTime(14.2); window.__NML__.teleport(508, 244, 1.2); window.__NML__.setWeather('sandstorm'); });
await shot('f2-sandstorm', 3500);
await info('sandstorm');
await ev(() => window.__NML__.setWeather('clear'));
await sleep(600);

// 天空之镜扫描 + 发现
await ev(() => window.__NML__.teleport(318, 442, 0.4));
await sleep(1800);
await ev(() => { window.__NML__.game.scan.prog = 0.96; window.__NML__.game.scan.id = 'mirror'; });
await sleep(2500);
await info('before modal');
await shot('f3-discovery', 400);
await page.click('#disc-close').catch(() => console.log('disc-close click failed'));
await sleep(1200);
const s = await info('after close modal');
await shot('f4-after-modal', 600);

// 地图
await tap('KeyM');
await sleep(1200);
await shot('f5-map', 400);
await info('map open');
await tap('KeyM');
await sleep(800);

// 暂停
await tap('Escape');
await sleep(900);
await shot('f6-pause', 400);
await info('paused');
await ev(() => window.__NML__.closePause());
await sleep(700);

// 视角
await tap('KeyC'); await sleep(1600); await info('camMode'); await shot('f7-hood', 300);
await tap('KeyC'); await sleep(2000); await shot('f8-drone', 300); await info('drone');
await tap('KeyC'); await sleep(500);

// 摄影
await ev(() => window.__NML__.startPhoto());
await sleep(2600);
await shot('f9-photo', 400);
await info('photo');
await ev(() => window.__NML__.exitPhoto());
await sleep(600);

// 尾气/驾驶
await ev(() => window.__NML__.teleport(60, 250, 3.14));
await key('KeyW', true); await key('ShiftLeft', true);
await sleep(5000);
await shot('f10-drive', 200);
await info('driving');
await key('KeyW', false); await key('ShiftLeft', false);

// 刷新后继续远征（存档）
const save = await ev(() => { try { return localStorage.getItem('nml_save_v3'); } catch (e) { return 'ERR ' + e.message; } });
console.log('save len', save ? save.length : null, save ? save.slice(0, 120) : '');
console.log('--- logs ---');
console.log(logs.filter((l) => !/Failed to load resource/.test(l)).slice(0, 40).join('\n'));
await browser.close();
