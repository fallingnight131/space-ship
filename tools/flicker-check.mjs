#!/usr/bin/env node
// flicker-check.mjs — render fixed indoor views on consecutive frames and
// reject screen-wide temporal crawl. Intentional particles are hidden so the
// check measures the static environment and post-processing only.
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchBrowser, startPreview } from './common.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 5197;
const skipBuild = process.argv.includes('--skip-build');

if (!skipBuild) execSync('npx vite build', { cwd: ROOT, stdio: 'inherit' });
const preview = startPreview(ROOT, PORT);
await preview.ready;

const browser = await launchBrowser();
const page = await browser.newPage();
await page.setViewport({ width: 640, height: 360, deviceScaleFactor: 1 });
await page.goto(`http://localhost:${PORT}/?shot=1`, { waitUntil: 'load' });
await page.waitForFunction('window.__demo && window.__demo.ready === true', { timeout: 45000 });

const views = [
  ['quarters', [-1.65, 1.7, 3.95, -3.65, 0.75, 1.5]],
  ['galley', [1.75, 1.7, 2.45, 3.75, 0.85, 4.4]],
  ['bathroom', [-1.75, 1.7, 6.7, -2.6, 1.0, 5.8]],
];

const results = [];
for (const [name, pose] of views) {
  const metrics = await page.evaluate(async (cameraPose) => {
    window.__demo.setCam(...cameraPose);
    // A test pose must remain bit-for-bit fixed; normal idle breathing is a
    // legitimate camera animation, not a rendering stability failure.
    window.__demo.player.update = () => {};
    window.__demo.scene.traverse((o) => {
      if (o.isPoints) o.visible = false;
    });

    const source = document.querySelector('canvas');
    const sample = document.createElement('canvas');
    sample.width = source.width;
    sample.height = source.height;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const read = async () => {
      await nextFrame();
      ctx.drawImage(source, 0, 0);
      return ctx.getImageData(0, 0, sample.width, sample.height).data;
    };

    await nextFrame();
    const a = await read();
    const b = await read();
    let sum = 0;
    let changed = 0;
    let channels = 0;
    for (let i = 0; i < a.length; i += 4) {
      let pixelDelta = 0;
      for (let c = 0; c < 3; c++) {
        const d = Math.abs(a[i + c] - b[i + c]);
        sum += d;
        pixelDelta = Math.max(pixelDelta, d);
        channels++;
      }
      if (pixelDelta > 2) changed++;
    }
    return {
      meanChannelDelta: sum / channels,
      changedPixelRatio: changed / (a.length / 4),
    };
  }, pose);
  results.push({ name, ...metrics });
  console.log(`${name}: mean Δ=${metrics.meanChannelDelta.toFixed(3)}, changed=${(metrics.changedPixelRatio * 100).toFixed(2)}%`);
}

await browser.close();
preview.stop();

const failed = results.some((r) => r.meanChannelDelta > 0.35 || r.changedPixelRatio > 0.08);
console.log(failed ? 'FAIL: static surfaces crawl between frames' : 'PASS: static surfaces are temporally stable');
process.exit(failed ? 1 : 0);
