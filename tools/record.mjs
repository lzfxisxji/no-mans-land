// ============================================================
//  record.mjs — deterministic in-engine trailer recorder
//  usage:
//    node tools/record.mjs --stills 3 --w 960 --h 540 --only 0-4
//    node tools/record.mjs --out tools/film/out/video.mp4 --w 1920 --h 1080 --fps 60 --only 0-20
// ============================================================
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) { const k = a.slice(2); const v = (process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) ? process.argv[++i] : '1'; args[k] = v; }
}
const W = +(args.w || 1920), H = +(args.h || 1080), FPS = +(args.fps || 60);
const stills = args.stills ? +args.stills : 0;
const OUT = args.out || 'tools/film/out/video.mp4';
const PREV = args.prev || 'tools/film/preview';
const URL = args.url || 'http://127.0.0.1:8123/index.html';
const crf = args.crf || '12';
const quality = +(args.q || 94);
fs.mkdirSync(PREV, { recursive: true });
fs.mkdirSync(path.dirname(OUT), { recursive: true });

let only = null;
if (args.only) {
  only = new Set();
  for (const part of String(args.only).split(',')) {
    const m = part.match(/^(\d+)-(\d+)$/);
    if (m) { for (let k = +m[1]; k <= +m[2]; k++) only.add(k); } else only.add(+part);
  }
}
const stillTimes = args.times ? String(args.times).split(',').map(Number) : null;
const logEvery = +(args.log || 120);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: [
    '--no-sandbox', '--disable-dev-shm-usage', '--ignore-gpu-blocklist', '--enable-webgl',
    '--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu',
    '--disable-frame-rate-limit', '--disable-gpu-vsync', '--hide-scrollbars',
    '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    `--window-size=${W},${H}`, '--force-device-scale-factor=1',
  ],
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
  protocolTimeout: 600000,
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => { errors.push(e.message); if (errors.length < 12) console.log('[pageerror]', e.message); });
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) { errors.push(m.text()); } });
const ev = (fn, ...a) => page.evaluate(fn, ...a);

const tInit = Date.now();
await page.goto(URL, { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 300; i++) {
  const st = await ev(() => ({ err: window.__NML_ERROR__ || null, ok: !!window.__NML__ && window.__NML__.state.mode === 'title' }));
  if (st.ok) break; if (st.err) { console.log('INIT ERROR', st.err); process.exit(1); }
  await sleep(400);
}
console.log('init ms', Date.now() - tInit);
const glInfo = await ev(() => { const gl = window.__NML__.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a'; });
console.log('GL:', glInfo);

await page.addStyleTag({ content: fs.readFileSync('tools/film/film.css', 'utf8') });
await page.addScriptTag({ content: fs.readFileSync('tools/film/film.js', 'utf8') });
await page.addScriptTag({ content: fs.readFileSync(args.timeline || 'tools/film/timeline.js', 'utf8') });
if (args.scout) await ev(() => { FILM.define(window.SCOUT); return true; });
const total = await ev(() => { FILM.fps = 0; return FILM.totalDur(); });
console.log('timeline shots:', await ev(() => FILM.timeline.length), 'total dur', total.toFixed(2), 's');

// start the expedition, silence the game audio (soundtrack is added in post)
await page.evaluate(() => {
  try { localStorage.clear(); } catch (e) {}
  window.__NML__.beginGame(false);
  window.__MANUAL__ = true;
});
await sleep(1800);
await ev(() => { const g = window.__NML__; try { g.audio.stopMusic(); g.audio.muted = true; g.audio.volume = 0; } catch (e) {} });

const cdp = await page.createCDPSession();
async function grab() {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality, optimizeForSpeed: true, captureBeyondViewport: false, fromSurface: true });
  return Buffer.from(data, 'base64');
}

const count = await ev(() => FILM.timeline.length);
const idxs = [];
for (let i = 0; i < count; i++) if (!only || only.has(i)) idxs.push(i);

if (stills) {
  // ---------------- preview stills ----------------
  for (const i of idxs) {
    const dur = await ev((k) => FILM.timeline[k].dur, i);
    const fps = +(args.sfps || 30);
    const times = stillTimes || Array.from({ length: stills }, (_, k) => +(dur * (0.12 + 0.76 * (k / Math.max(1, stills - 1)))).toFixed(3));
    const maxT = Math.max(...times);
    const nFrames = Math.ceil(maxT * fps);
    await ev((k) => FILM.enter(k), i);
    const marks = times.map((t) => ({ t, done: false }));
    const t0 = Date.now();
    for (let f = 0; f <= nFrames; f++) {
      const t = f / fps;
      await ev((tt) => FILM.frame(tt), t);
      for (let k = 0; k < marks.length; k++) {
        if (!marks[k].done && t >= marks[k].t) {
          marks[k].done = true;
          const buf = await grab();
          const fn = path.join(PREV, `s${String(i).padStart(2, '0')}_${k}.jpg`);
          fs.writeFileSync(fn, buf);
        }
      }
    }
    const info = await ev(() => FILM.info());
    console.log(`shot ${i} [${await ev((k) => FILM.timeline[k].id, i)}] dur ${dur}s stills ${times.join('/')} -> ${(Date.now() - t0) / 1000}s  end:`, JSON.stringify(info));
  }
  console.log('errors:', errors.length);
  await browser.close();
  process.exit(0);
}

// ---------------- full record ----------------
const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-framerate', String(FPS), '-i', '-',
  '-c:v', 'libx264', '-preset', args.preset || 'fast', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT], { stdio: ['pipe', 'inherit', 'inherit'] });
const ffDone = new Promise((res) => ff.on('close', res));

let written = 0;
const tAll = Date.now();
let frameIdx = 0;
const totalFrames = await ev(() => FILM.timeline.length);
for (const i of idxs) {
  const dur = await ev((k) => FILM.timeline[k].dur, i);
  const shotFps = FPS;
  const n = Math.round(dur * shotFps);
  await ev((k, f) => { FILM.fps = f; return FILM.enter(k); }, i, shotFps);
  const id = await ev((k) => FILM.timeline[k].id, i);
  const ts = Date.now();
  for (let f = 0; f < n; f++) {
    const t = f / shotFps;
    await ev((tt) => FILM.frame(tt), t);
    const buf = await grab();
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    written++;
    if ((f + 1) % logEvery === 0 || f === n - 1) {
      const el = (Date.now() - ts) / 1000;
      const rate = (f + 1) / el;
      console.log(`[shot ${i} ${id}] ${f + 1}/${n}  ${rate.toFixed(1)} fps  elapsed ${el.toFixed(0)}s  totalFrames ${written}`);
    }
  }
  console.log(`shot ${i} ${id} done in ${((Date.now() - ts) / 1000).toFixed(1)}s`, JSON.stringify(await ev(() => FILM.info())));
}
ff.stdin.end();
const code = await ffDone;
console.log('ffmpeg exit', code, 'frames', written, 'total', ((Date.now() - tAll) / 1000).toFixed(0), 's ->', OUT, 'errors:', errors.length);
await browser.close();
