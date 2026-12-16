import puppeteer from 'puppeteer-core';
const W = 1440, H = 810;
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required', `--window-size=${W},${H}`, '--hide-scrollbars'],
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 }, protocolTimeout: 300000,
});
const page = await browser.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && !/Failed to load resource/.test(t)) logs.push(`[err] ${t}`); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const key = async (code, down) => ev((c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true })), code, down);
await page.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 150; i++) { if (await ev(() => !!window.__NML__ && window.__NML__.state.mode === 'title')) break; await sleep(1000); }
await sleep(3500);
await page.screenshot({ path: 'tools/shots/z1-title.png' });
console.log('title shot');
await page.click('#btn-start');
await sleep(4500);
await page.screenshot({ path: 'tools/shots/z2-start.png' });
await ev(() => { window.__NML__.teleport(150, 300, 2.6); });
await sleep(1500);
await key('KeyW', true);
await sleep(5000);
await page.screenshot({ path: 'tools/shots/z3-open.png' });
const a = await ev(() => { const g = window.__NML__, v = g.vehicle; return { x: Math.round(v.pos.x), z: Math.round(v.pos.z), kmh: +v.speedKmh.toFixed(0), cam: g.camera.position.toArray().map((n) => +n.toFixed(1)), v: v.pos.toArray().map((n) => +n.toFixed(1)) }; });
console.log('open drive', JSON.stringify(a));
await key('KeyW', false);
await ev(() => { window.__NML__.setTime(15.8); window.__NML__.teleport(486, -408, 2.6); window.__NML__.setWeather('clear'); });
await sleep(2600);
await page.screenshot({ path: 'tools/shots/z4-steppe.png' });
await ev(() => { window.__NML__.teleport(520, 252, 1.9); window.__NML__.setWeather('sandstorm'); });
await sleep(2600);
await page.screenshot({ path: 'tools/shots/z5-gobi.png' });
console.log('errors:', logs.length ? logs.join('\n') : 'none');
await browser.close();
