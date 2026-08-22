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
// Let the first full post-processing frames and lazy GPU shader work settle.
// Without this, the first timed movement sample can lose most of its 450 ms
// window to driver compilation while the identical A/D samples pass.
await new Promise((r) => setTimeout(r, 600));

const results = [];
const check = (name, ok, extra = '') => {
  results.push({ name, ok });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
};

// 0. movement directions: stand mid-corridor facing the cockpit (-Z);
//    W must decrease z, D must increase x (starboard)
async function moveDelta(key, steps = 30) {
  return page.evaluate((k, count) => {
    const p = window.__demo.player;
    p.setPose(0, 1.7, 5.5, 0, 1.7, -3);
    p.locked = true; p.enabled = true;
    p.keys.add(k);
    const before = [p.pos.x, p.pos.z];
    // Exercise a fixed amount of simulation time. Wall-clock waits made this
    // direction test depend on how much GPU work the first browser frame did.
    for (let i = 0; i < count; i++) p.update(1 / 60, i / 60);
    p.keys.delete(k);
    p.locked = false;
    return [p.pos.x - before[0], p.pos.z - before[1]];
  }, key, steps);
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
  ['quarters door control', [0, 1.7, 1.78, -1.07, 1.28, 1.78], 'CLOSE QUARTERS DOOR'],
  ['autopilot control', [0, 1.7, -4.05, 0, 0.69, -5.02], 'ENGAGE AUTOPILOT'],
  ['light control', [-2.0, 1.7, 1.86, -1.31, 1.38, 1.86], 'DIM SHIP LIGHTS'],
  ['engineering control', [0, 1.7, 8.0, 0.56, 1.22, 9.095], 'RUN ENGINE DIAGNOSTIC'],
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

// 5. data-driven ship controls
await page.evaluate('window.__demo.interact("autopilot")');
await new Promise((r) => setTimeout(r, 150));
const autopilot = await page.evaluate('document.getElementById("status").textContent');
check('autopilot updates drive status', /AUTOPILOT/.test(autopilot));

await page.evaluate('window.__demo.interact("light-control")');
await new Promise((r) => setTimeout(r, 900));
const dimT = await page.evaluate('window.__demo.lightT()');
check('light control enters rest cycle', dimT < 0.25, `t=${dimT.toFixed(2)}`);
await page.evaluate('window.__demo.interact("light-control")');
await new Promise((r) => setTimeout(r, 900));

await page.evaluate('window.__demo.interact("quarters-door")');
await new Promise((r) => setTimeout(r, 900));
const doorClosed = await page.evaluate('window.__demo.interactionState("quarters-door")');
check('quarters door closes and blocks', doorClosed.open < 0.08 && doorClosed.blocked, `open=${doorClosed.open.toFixed(2)}`);
await page.evaluate('window.__demo.interact("quarters-door")');
await new Promise((r) => setTimeout(r, 900));
const doorOpen = await page.evaluate('window.__demo.interactionState("quarters-door")');
check('quarters door opens and clears collision', doorOpen.open > 0.92 && !doorOpen.blocked, `open=${doorOpen.open.toFixed(2)}`);

await page.evaluate('window.__demo.interact("engineering-diagnostic")');
await new Promise((r) => setTimeout(r, 1050));
const diagnostic = await page.evaluate('window.__demo.toastText()');
check('engineering diagnostic completes', /NOMINAL/.test(diagnostic), diagnostic);

// 6. quality profiles update renderer state
await page.evaluate('window.__demo.setQuality("performance")');
const perfQuality = await page.evaluate('window.__demo.info()');
check('performance quality profile', perfQuality.quality === 'performance' && perfQuality.pixelRatio <= 1.01,
  `${perfQuality.quality}, dpr=${perfQuality.pixelRatio.toFixed(2)}`);
await page.evaluate('window.__demo.setQuality("cinematic")');

await browser.close();
preview.stop();
const fails = results.filter((r) => !r.ok).length;
console.log(fails ? `\n${fails} FAILURES` : '\nall checks verified');
process.exit(fails ? 1 : 0);
