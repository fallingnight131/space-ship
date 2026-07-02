#!/usr/bin/env node
// shot.mjs — build, serve, and screenshot the demo from fixed viewpoints.
// Usage: node tools/shot.mjs [--skip-build] [--shots name1,name2] [--rest]
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 5199;
const args = process.argv.slice(2);
const skipBuild = args.includes('--skip-build');
const only = args.includes('--shots') ? args[args.indexOf('--shots') + 1].split(',') : null;
const restMode = args.includes('--rest');

const SHOTS = [
  // [name, camX,camY,camZ, targetX,targetY,targetZ]
  ['cockpit-view', 0, 1.62, -4.35, -1.6, 1.35, -12],
  ['cockpit-interior', 0.75, 1.7, -3.05, -0.7, 0.9, -6.6],
  ['corridor-fwd', 0.35, 1.7, 7.6, -0.2, 1.35, -3],
  ['corridor-aft', -0.3, 1.7, -1.7, 0.3, 1.45, 9.2],
  ['quarters', -1.65, 1.7, 3.95, -3.65, 0.75, 1.5],
  ['galley', 1.75, 1.7, 2.45, 3.75, 0.85, 4.4],
  ['bathroom', -1.75, 1.7, 6.7, -2.6, 1.0, 5.8],
  ['porthole', -0.35, 1.55, -1.5, -3.0, 1.5, -1.5],
  ['planet-close', 0.75, 1.62, -5.35, -3.4, 2.5, -14.5],
];

function log(s) { process.stdout.write(`[shot] ${s}\n`); }

if (!skipBuild) {
  log('building…');
  execSync('npx vite build', { cwd: ROOT, stdio: 'inherit' });
}

log('starting preview server…');
const server = spawn(process.execPath, [`${ROOT}node_modules/vite/bin/vite.js`, 'preview', '--port', String(PORT), '--strictPort'], {
  cwd: ROOT, stdio: 'pipe', detached: true,
});
const kill = () => { try { process.kill(-server.pid, 'SIGTERM'); } catch { /* gone */ } };
process.on('exit', kill);
process.on('SIGINT', () => { kill(); process.exit(1); });

// wait for the server
await new Promise((res, rej) => {
  let tries = 0;
  const t = setInterval(async () => {
    try {
      const r = await fetch(`http://localhost:${PORT}/`);
      if (r.ok) { clearInterval(t); res(); }
    } catch {
      if (++tries > 60) { clearInterval(t); rej(new Error('server never came up')); }
    }
  }, 250);
});

mkdirSync(`${ROOT}/shots`, { recursive: true });

log('launching browser…');
const browser = await puppeteer.launch({
  headless: true,
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: [
    '--enable-gpu',
    '--use-angle=metal',
    '--enable-unsafe-webgpu',
    '--window-size=1300,760',
    '--hide-scrollbars',
  ],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
page.on('pageerror', (e) => log(`PAGE ERROR: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') log(`console.error: ${m.text()}`); });

await page.goto(`http://localhost:${PORT}/?shot=1`, { waitUntil: 'load', timeout: 30000 });
await page.waitForFunction('window.__demo && window.__demo.ready === true', { timeout: 45000 });

const glRenderer = await page.evaluate('window.__demo.gl');
log(`GL renderer: ${glRenderer}`);

if (restMode) {
  await page.evaluate('window.__demo.setMode("rest", 0.1)');
  await new Promise((r) => setTimeout(r, 800));
}

const report = { glRenderer, timestamp: new Date().toISOString(), rest: restMode, shots: [] };

for (const [name, x, y, z, tx, ty, tz] of SHOTS) {
  if (only && !only.includes(name)) continue;
  await page.evaluate(
    (a) => window.__demo.setCam(...a),
    [x, y, z, tx, ty, tz],
  );
  await new Promise((r) => setTimeout(r, 450));
  const suffix = restMode ? '-rest' : '';
  await page.screenshot({ path: `${ROOT}/shots/${name}${suffix}.png` });
  const info = await page.evaluate('window.__demo.info()');
  report.shots.push({ name, ...info });
  log(`${name}  calls=${info.calls} tris=${info.triangles}`);
}

log('sampling fps (4s)…');
await page.evaluate((a) => window.__demo.setCam(...a), SHOTS[2].slice(1));
report.fps = await page.evaluate('window.__demo.sampleFPS(4)');
log(`fps ≈ ${report.fps.toFixed(1)}`);

writeFileSync(`${ROOT}/shots/report.json`, JSON.stringify(report, null, 2));
await browser.close();
kill();
log('done.');
process.exit(0);
