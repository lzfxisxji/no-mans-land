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
await page.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 150; i++) { if (await ev(() => !!window.__NML__ && window.__NML__.state.mode === 'title')) break; await sleep(1000); }
const save = { v: 3, discovered: ['station', 'mirror', 'snow'], collected: [0, 1, 2], time: 19.5, day: 2, x: 292, z: 430, heading: 0.8, fuel: 77, hull: 88, odometer: 1234, trail: [[292, 430], [280, 420]], weather: 'clear', playTime: 95, savedAt: Date.now() };
await ev((s) => localStorage.setItem('nml_save_v3', JSON.stringify(s)), save);
await page.reload({ waitUntil: 'domcontentloaded' });
for (let i = 0; i < 150; i++) { if (await ev(() => !!window.__NML__ && window.__NML__.state.mode === 'title')) break; await sleep(1000); }
await sleep(1800);
const vis = await ev(() => ({ contHidden: document.getElementById('btn-continue').classList.contains('hidden'), meta: document.getElementById('continue-meta').textContent, startScreen: document.getElementById('start-screen').className }));
console.log('title', JSON.stringify(vis));
await page.screenshot({ path: 'tools/shots/z6-title-continue.png' });
await page.click('#btn-continue');
await sleep(3500);
const st = await ev(() => { const g = window.__NML__, v = g.vehicle, s = g.state.game; return { mode: g.state.mode, x: +v.pos.x.toFixed(0), z: +v.pos.z.toFixed(0), fuel: +v.fuel.toFixed(1), hull: +v.hull.toFixed(0), day: s.day, time: +g.atmo.time.toFixed(2), disc: [...s.discovered], col: [...s.collected], odo: +s.odometer.toFixed(0), y: +v.pos.y.toFixed(1) }; });
console.log('resumed', JSON.stringify(st));
await page.screenshot({ path: 'tools/shots/z7-resumed.png' });
console.log('errors:', logs.length ? logs.join('\n') : 'none');
await browser.close();
