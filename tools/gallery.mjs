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
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message} :: ${(e.stack||'').split('\n').slice(0,4).join(' | ')}`));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name, wait = 2600) => { await sleep(wait); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('shot', name); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);

await page.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 150; i++) {
  const st = await ev(() => ({ err: window.__NML_ERROR__ || null, ok: !!window.__NML__ && window.__NML__.state.mode === 'title' }));
  if (st.ok) break;
  if (st.err) { console.log('INIT ERROR', st.err); process.exit(1); }
  await sleep(1000);
}
await ev(() => window.__NML__.beginGame(false));
await sleep(3500);

const steps = [
  ['h1-station', () => { window.__NML__.setTime(15.6); window.__NML__.teleport(26, 128, -2.2); }],
  ['h2-steppe', () => { window.__NML__.teleport(470, -400, 2.2); }],
  ['h3-gobi', () => { window.__NML__.teleport(510, 240, 1.2); }],
  ['h4-night', () => { window.__NML__.setTime(22.4); window.__NML__.teleport(40, 132, -2.5); }],
  ['h5-sunset', () => { window.__NML__.setTime(18.25); window.__NML__.teleport(300, 452, 0.5); }],
];
for (const [name, fn] of steps) {
  await ev(fn);
  await shot(name);
  const s = await ev(() => { const g = window.__NML__, v = g.vehicle; return { x: +v.pos.x.toFixed(0), y: +v.pos.y.toFixed(1), z: +v.pos.z.toFixed(0), kmh: +v.speedKmh.toFixed(0), err: window.__NML_ERROR__ || null }; });
  console.log('  ', JSON.stringify(s));
}
console.log('--- logs ---');
console.log(logs.filter((l) => !/Failed to load resource/.test(l)).slice(0, 40).join('\n'));
await browser.close();
