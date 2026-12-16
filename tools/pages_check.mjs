// 线上站点冒烟验证：访问已部署的 GitHub Pages，加载 -> 开始游戏 -> 驾驶 -> 截图
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const URL = process.argv[2] || 'https://lzfxisxji.github.io/no-mans-land/';
const OUT = 'tools/pages_check';
fs.mkdirSync(OUT, { recursive: true });
const W = 1600, H = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: [
    '--no-sandbox', '--disable-dev-shm-usage', '--ignore-gpu-blocklist', '--enable-webgl',
    '--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu',
    '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required',
    `--window-size=${W},${H}`, '--force-device-scale-factor=1',
  ],
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
  protocolTimeout: 300000,
});
const page = await browser.newPage();
const errors = [];
const net = [];
page.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message); });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('response', (r) => {
  const u = r.url().replace('https://lzfxisxji.github.io', '');
  if (!/favicon/.test(u)) net.push(`${r.status()} ${u}`);
});
page.on('requestfailed', (r) => { const f = r.failure(); errors.push(`REQFAIL ${r.url()} :: ${f && f.errorText}`); });
const ev = (fn, ...a) => page.evaluate(fn, ...a);

const t0 = Date.now();
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
let ready = false;
for (let i = 0; i < 240; i++) {
  const st = await ev(() => ({ err: window.__NML_ERROR__ || null, ok: !!window.__NML__ && window.__NML__.state.mode === 'title' }));
  if (st.ok) { ready = true; break; }
  if (st.err) { console.log('INIT ERROR', st.err); break; }
  await sleep(400);
}
console.log('title ready:', ready, 'in', ((Date.now() - t0) / 1000).toFixed(1), 's');
await sleep(1200);
await page.screenshot({ path: `${OUT}/online_title.jpg`, type: 'jpeg', quality: 88 });

// 开始游戏
await page.click('#btn-start');
await sleep(3500);
const s1 = await ev(() => { const g = window.__NML__, v = g.vehicle, st = g.state; return { mode: st.mode, x: +v.pos.x.toFixed(1), z: +v.pos.z.toFixed(1), kmh: +v.speedKmh.toFixed(1), audio: g.audio && (g.audio.ctx ? g.audio.ctx.state : 'n/a') }; });
console.log('after start:', JSON.stringify(s1));

// 按住 W 油门 4 秒 + 一点转向
const key = (code, down) => ev((c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true })), code, down);
await key('KeyW', true);
await sleep(2500);
await key('KeyD', true);
await sleep(700);
await key('KeyD', false);
await sleep(1000);
await page.screenshot({ path: `${OUT}/online_drive.jpg`, type: 'jpeg', quality: 88 });
await key('KeyW', false);
await sleep(300);
const s2 = await ev(() => { const g = window.__NML__, v = g.vehicle, st = g.state, gm = st.game || {}; const num = (x) => (typeof x === 'number' ? +x.toFixed(2) : String(x)); return { mode: st.mode, x: +v.pos.x.toFixed(1), z: +v.pos.z.toFixed(1), kmh: +v.speedKmh.toFixed(1), weather: typeof gm.weather === 'string' ? gm.weather : (gm.weather && gm.weather.id) || 'n/a', save: !!localStorage.getItem('nml_save_v3'), nav: performance.getEntriesByType('navigation').length }; });
console.log('after drive:', JSON.stringify(s2));

// 按 M 打开测绘图，验证交互
await key('KeyM', true); await sleep(60); await key('KeyM', false);
await sleep(1500);
const s3 = await ev(() => { const g = window.__NML__; return { map: !!(g.game && g.game.mapOpen), mapOpenKeys: Object.keys(g.game || {}).filter((k) => /map|pause|modal/i.test(k)) }; });
console.log('map open:', JSON.stringify(s3));
await page.screenshot({ path: `${OUT}/online_map.jpg`, type: 'jpeg', quality: 88 });
await key('Escape', true); await sleep(60); await key('Escape', false);
await sleep(800);

console.log('statuses:', net.join(' | '));
console.log('errors:', errors.length, errors.slice(0, 5));
console.log('VERIFY', ready && s1.mode === 'playing' && s2.kmh > 20 && errors.length === 0 ? 'PASS' : 'CHECK');
await browser.close();
