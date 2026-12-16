import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const OUT = 'tools/shots';
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: [
    '--no-sandbox', '--disable-dev-shm-usage',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--enable-webgl',
    '--window-size=1600,900', '--hide-scrollbars',
  ],
  defaultViewport: { width: 1600, height: 900, deviceScaleFactor: 1 },
  protocolTimeout: 240000,
});
const page = await browser.newPage();
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('requestfailed', (r) => logs.push(`[reqfail] ${r.url()} ${r.failure()?.errorText}`));

await page.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'domcontentloaded' });

// wait for init
let ready = false;
for (let i = 0; i < 120; i++) {
  const st = await page.evaluate(() => ({
    err: window.__NML_ERROR__ || null,
    state: window.__NML__ ? JSON.stringify(window.__NML__.state) : null,
    boot: document.querySelector('#boot-label')?.textContent || '',
  }));
  if (st.err) { console.log('INIT ERROR:', st.err); break; }
  if (st.state) { ready = true; console.log('READY state=', st.state); break; }
  if (i % 10 === 0) console.log('waiting...', st.boot);
  await new Promise((r) => setTimeout(r, 1000));
}

console.log('--- logs so far ---');
console.log(logs.slice(0, 40).join('\n'));

if (ready) {
  await new Promise((r) => setTimeout(r, 4000));
  await page.screenshot({ path: `${OUT}/01-title.png` });
  console.log('title shot done');
}
await browser.close();
