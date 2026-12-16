import puppeteer from 'puppeteer-core';
const W = 1280, H = 720;
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required', `--window-size=${W},${H}`, '--hide-scrollbars'],
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 }, protocolTimeout: 300000,
});
const page = await browser.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const key = async (code, down) => ev((c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true })), code, down);
await page.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 150; i++) { if (await ev(() => !!window.__NML__ && window.__NML__.state.mode === 'title')) break; await sleep(1000); }
await sleep(1200);
await page.click('#btn-start');
await sleep(3500);
await ev(() => { window.__NML__.teleport(60, 250, 3.14); });
await sleep(2000);
await key('KeyW', true); await key('ShiftLeft', true);
await sleep(5000);
const st = await ev(() => {
  const g = window.__NML__, v = g.vehicle, c = g.camera;
  const p = v.pos.clone(); const v3 = p.clone().project(c);
  return {
    vpos: v.pos.toArray().map((n) => +n.toFixed(1)), root: v.root.position.toArray().map((n) => +n.toFixed(1)), rootVis: v.root.visible, parent: v.root.parent && v.root.parent.type,
    cam: c.position.toArray().map((n) => +n.toFixed(1)), fov: +c.fov.toFixed(1), ndc: v3.toArray().map((n) => +n.toFixed(2)),
    kmh: +v.speedKmh.toFixed(0), y: +v.pos.y.toFixed(2),
  };
});
console.log(JSON.stringify(st));
await page.screenshot({ path: 'tools/shots/car-debug.png' });
console.log(logs.join('\n'));
await browser.close();
