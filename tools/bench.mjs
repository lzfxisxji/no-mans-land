import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const mode = process.argv[2] || 'swift';
const W = 1920, H = 1080;
const base = ['--no-sandbox', '--disable-dev-shm-usage', '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required', `--window-size=${W},${H}`, '--hide-scrollbars'];
const flags = {
  swift: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  gpu: ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--enable-zero-copy', '--disable-frame-rate-limit'],
  nvgpu: ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--disable-frame-rate-limit', '--disable-gpu-vsync'],
  vulkan: ['--use-gl=angle', '--use-angle=vulkan', '--enable-gpu', '--force_high_performance_gpu', '--enable-features=Vulkan', '--disable-frame-rate-limit'],
  default: [],
  gles: ['--use-gl=angle', '--use-angle=gl', '--enable-gpu'],
}[mode] || [];
fs.mkdirSync('tools/bench', { recursive: true });
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: [...base, ...flags], defaultViewport: { width: W, height: H, deviceScaleFactor: 1 }, protocolTimeout: 300000,
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const t0 = Date.now();
await page.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 200; i++) { if (await ev(() => !!window.__NML__ && window.__NML__.state.mode === 'title')) break; await sleep(500); }
console.log(mode, 'init ms', Date.now() - t0);
const gpu = await ev(() => {
  const gl = window.__NML__.renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return { r: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'n/a', v: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : 'n/a', size: [window.__NML__.renderer.domElement.width, window.__NML__.renderer.domElement.height] };
});
console.log('GL', JSON.stringify(gpu));
await ev(() => window.__NML__.beginGame(false));
await sleep(1500);
// live fps
const fps = await ev(() => new Promise((res) => { let n = 0; const t0 = performance.now(); let last = t0; function f() { n++; if (performance.now() - last > 3000) { res(Math.round(n * 1000 / (performance.now() - t0))); } else requestAnimationFrame(f); } requestAnimationFrame(f); }));
console.log('live fps', fps);
// manual stepping
await ev(() => { window.__MANUAL__ = true; window.__NML__.keys.KeyW = true; });
await sleep(300);
let tr = 0, ts = 0, td = 0;
const N = 10;
for (let i = 0; i < N; i++) {
  const a = Date.now();
  await ev(() => { window.__NML__.step(1 / 60); });
  const b = Date.now();
  const shot = await page.screenshot({ type: 'jpeg', quality: 92, captureBeyondViewport: false });
  const c = Date.now();
  tr += b - a; ts += c - b;
  if (i === 5) fs.writeFileSync(`tools/bench/${mode}.jpg`, shot);
}
for (let i = 0; i < 5; i++) {
  const a = Date.now();
  const d = await ev(() => { window.__NML__.step(1 / 60); return document.getElementById('scene').toDataURL('image/jpeg', 0.92).length; });
  td += Date.now() - a;
}
console.log(mode, `step avg ${(tr / N).toFixed(0)}ms, screenshot-jpeg avg ${(ts / N).toFixed(0)}ms, step+toDataURL avg ${(td / 5).toFixed(0)}ms`);
await browser.close();
