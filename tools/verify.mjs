#!/usr/bin/env node
// verify.mjs — functional check of the three interactions + rest cycle.
import { spawn, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 5198;
const skipBuild = process.argv.includes('--skip-build');

if (!skipBuild) execSync('npx vite build', { cwd: ROOT, stdio: 'inherit' });
const server = spawn(process.execPath, [`${ROOT}node_modules/vite/bin/vite.js`, 'preview', '--port', String(PORT), '--strictPort'], {
  cwd: ROOT, stdio: 'pipe', detached: true,
});
const kill = () => { try { process.kill(-server.pid, 'SIGTERM'); } catch { /* gone */ } };
process.on('exit', kill);

await new Promise((res, rej) => {
  let n = 0;
  const t = setInterval(async () => {
    try { const r = await fetch(`http://localhost:${PORT}/`); if (r.ok) { clearInterval(t); res(); } }
    catch { if (++n > 60) { clearInterval(t); rej(new Error('no server')); } }
  }, 250);
});

const browser = await puppeteer.launch({
  headless: true,
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--window-size=1300,760'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
page.on('pageerror', (e) => console.log(`PAGE ERROR: ${e.message}`));
await page.goto(`http://localhost:${PORT}/?shot=1`, { waitUntil: 'load' });
await page.waitForFunction('window.__demo && window.__demo.ready === true', { timeout: 45000 });

const results = [];
const check = (name, ok, extra = '') => {
  results.push({ name, ok });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
};

// 1. hover prompts at each interactable
const hovers = [
  ['bed', [-2.9, 1.7, 2.6, -3.66, 0.55, 1.87], 'SLEEP'],
  ['galley', [2.9, 1.7, 3.4, 3.72, 0.93, 4.0], 'EAT'],
  ['bath', [-1.9, 1.7, 6.4, -2.35, 0.9, 5.66], 'REFRESH'],
];
for (const [id, pose, want] of hovers) {
  await page.evaluate((p) => window.__demo.setCam(...p), pose);
  await new Promise((r) => setTimeout(r, 120));
  const label = await page.evaluate('window.__demo.forceHoverCheck()');
  check(`hover ${id} -> ${want}`, label === want, `got ${label}`);
}

// 2. eat: toast + no fade
await page.evaluate('window.__demo.interact("galley")');
await new Promise((r) => setTimeout(r, 300));
const eatToast = await page.evaluate('window.__demo.toastText()');
check('eat toast', /ENERGY RESTORED/.test(eatToast), eatToast);

// 3. sleep: fade, +8h toast, lighting drops to rest then returns
await page.evaluate('window.__demo.interact("bed")');
await new Promise((r) => setTimeout(r, 2600));
const midT = await page.evaluate('window.__demo.lightT()');
const sleepToast = await page.evaluate('window.__demo.toastText()');
check('sleep rest-cycle lighting', midT < 0.25, `t=${midT.toFixed(2)}`);
check('sleep toast', /8 HOURS/.test(sleepToast), sleepToast);
await page.screenshot({ path: `${ROOT}shots/rest-cycle.png` });
await new Promise((r) => setTimeout(r, 9000));
const lateT = await page.evaluate('window.__demo.lightT()');
check('lighting returns to day', lateT > 0.5, `t=${lateT.toFixed(2)}`);

// 4. refresh
await page.evaluate('window.__demo.interact("bath")');
await new Promise((r) => setTimeout(r, 1900));
const bathToast = await page.evaluate('window.__demo.toastText()');
check('refresh toast', /REFRESHED/.test(bathToast), bathToast);

await browser.close();
kill();
const fails = results.filter((r) => !r.ok).length;
console.log(fails ? `\n${fails} FAILURES` : '\nall interactions verified');
process.exit(fails ? 1 : 0);
