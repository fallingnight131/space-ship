#!/usr/bin/env node
// verify.mjs — functional check: movement directions, the three
// interactions, and the rest cycle.
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchBrowser, startPreview } from './common.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 5198;
const skipBuild = process.argv.includes('--skip-build');

if (!skipBuild) execSync('npx vite build', { cwd: ROOT, stdio: 'inherit' });
const preview = startPreview(ROOT, PORT);
await preview.ready;

const browser = await launchBrowser();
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

// 0. movement directions: stand mid-corridor facing the cockpit (-Z);
//    W must decrease z, D must increase x (starboard)
async function moveDelta(key, ms = 450) {
  return page.evaluate(async (k, dur) => {
    const p = window.__demo.player;
    p.setPose(0, 1.7, 5.5, 0, 1.7, -3);
    p.locked = true; p.enabled = true;
    p.keys.add(k);
    const before = [p.pos.x, p.pos.z];
    await new Promise((r) => setTimeout(r, dur));
    p.keys.delete(k);
    p.locked = false;
    return [p.pos.x - before[0], p.pos.z - before[1]];
  }, key, ms);
}
const [, dzW] = await moveDelta('KeyW');
check('W moves forward (-z)', dzW < -0.3, `dz=${dzW.toFixed(2)}`);
const [dxD] = await moveDelta('KeyD');
check('D strafes right (+x)', dxD > 0.3, `dx=${dxD.toFixed(2)}`);
const [dxA] = await moveDelta('KeyA');
check('A strafes left (-x)', dxA < -0.3, `dx=${dxA.toFixed(2)}`);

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
preview.stop();
const fails = results.filter((r) => !r.ok).length;
console.log(fails ? `\n${fails} FAILURES` : '\nall checks verified');
process.exit(fails ? 1 : 0);
