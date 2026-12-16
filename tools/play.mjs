import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const OUT = 'tools/shots';
fs.mkdirSync(OUT, { recursive: true });
const W = 1440, H = 810;

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: [
    '--no-sandbox', '--disable-dev-shm-usage',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--enable-webgl',
    '--autoplay-policy=no-user-gesture-required',
    `--window-size=${W},${H}`, '--hide-scrollbars',
  ],
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
  protocolTimeout: 300000,
});
const page = await browser.newPage();
const logs = [];
page.on('console', (m) => { const t = m.text(); if (!/ReadPixels|GPU stall/.test(t)) logs.push(`[${m.type()}] ${t}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name) => { await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('shot', name); };
const key = async (code, down) => page.evaluate((c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true })), code, down);
const tap = async (code) => { await key(code, true); await sleep(60); await key(code, false); };
const info = async () => page.evaluate(() => {
  const g = window.__NML__; if (!g) return null;
  const v = g.vehicle;
  return {
    mode: g.state.mode, err: window.__NML_ERROR__ || null,
    x: +v.pos.x.toFixed(1), y: +v.pos.y.toFixed(1), z: +v.pos.z.toFixed(1),
    kmh: +v.speedKmh.toFixed(1), day: g.state.game.day, disc: Object.keys(g.state.game.discovered),
    modal: g.state.game.modalOpen, map: g.state.game.mapOpen, paused: g.state.game.paused, photo: g.state.game.photo.on,
    fps: window.__fps || 0,
  };
});

await page.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 150; i++) {
  const st = await page.evaluate(() => ({ err: window.__NML_ERROR__ || null, ok: !!window.__NML__ && window.__NML__.state.mode === 'title' }));
  if (st.ok) break;
  if (st.err) { console.log('INIT ERROR', st.err); process.exit(1); }
  await sleep(1000);
}
// fps probe
await page.evaluate(() => { let n = 0, t0 = performance.now(); const tick = () => { n++; const t = performance.now(); if (t - t0 > 2000) { window.__fps = Math.round(n * 1000 / (t - t0)); n = 0; t0 = t; } requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
await sleep(2200);
console.log('TITLE fps', await page.evaluate(() => window.__fps));

await page.evaluate(() => window.__NML__.beginGame(false));
await sleep(4500);
await shot('02-start');
console.log('after start', await info());

// 驾驶
await key('KeyW', true);
await sleep(4500);
await shot('03-drive');
console.log('driving', await info(), 'fps', await page.evaluate(() => window.__fps));
await key('KeyW', false);
await sleep(400);

// 地图
await tap('KeyM');
await sleep(1400);
await shot('04-map');
console.log('map', await info());
await tap('KeyM');
await sleep(900);

// 地标：天空之镜
await page.evaluate(() => window.__NML__.teleport(316, 444, 0));
await sleep(2500);
await shot('05-mirror');
console.log('mirror', await info());

// 扫描发现：靠近地标中心
await tap('KeyR');
await sleep(500);
await page.evaluate(() => window.__NML__.teleport(316, 444, 0));
await sleep(600);
await shot('06-scan');
console.log('scan', await info());
await sleep(6000);
console.log('after scan wait', await info());
await shot('07-discovery');

await browser.close();
console.log('--- logs ---');
console.log(logs.slice(0, 60).join('\n'));
