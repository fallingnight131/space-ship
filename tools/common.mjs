// common.mjs — cross-platform helpers shared by shot.mjs / verify.mjs:
// find a Chromium-based browser, launch it on the fastest GPU available,
// and run the vite preview server.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer';

export function resolveChrome() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const win = (dir) => [
    `${dir}/Google/Chrome/Application/chrome.exe`,
    `${dir}/Microsoft/Edge/Application/msedge.exe`,
    `${dir}/Chromium/Application/chrome.exe`,
  ];
  const candidates = process.platform === 'darwin' ? [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ] : process.platform === 'win32' ? [
    ...win(process.env.PROGRAMFILES || 'C:/Program Files'),
    ...win(process.env['PROGRAMFILES(X86)'] || 'C:/Program Files (x86)'),
    ...(process.env.LOCALAPPDATA ? win(process.env.LOCALAPPDATA) : []),
  ] : [
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium',
  ];
  for (const c of candidates) if (existsSync(c)) return c;
  return undefined; // fall back to puppeteer's bundled browser, if downloaded
}

export async function launchBrowser() {
  const args = ['--enable-gpu', '--hide-scrollbars', '--window-size=1300,760'];
  if (process.platform === 'darwin') args.push('--use-angle=metal');
  if (process.platform === 'win32') args.push('--force_high_performance_gpu');
  return puppeteer.launch({ headless: true, executablePath: resolveChrome(), args });
}

// Spawns `vite preview`; returns { ready, stop }. No detached/process-group
// tricks — plain child kill works on every platform.
export function startPreview(root, port) {
  const server = spawn(
    process.execPath,
    [`${root}node_modules/vite/bin/vite.js`, 'preview', '--port', String(port), '--strictPort'],
    { cwd: root, stdio: 'pipe' },
  );
  const stop = () => { try { server.kill(); } catch { /* already gone */ } };
  process.on('exit', stop);
  process.on('SIGINT', () => { stop(); process.exit(1); });
  const ready = new Promise((res, rej) => {
    let tries = 0;
    const t = setInterval(async () => {
      try {
        const r = await fetch(`http://localhost:${port}/`);
        if (r.ok) { clearInterval(t); res(); }
      } catch {
        if (++tries > 80) { clearInterval(t); rej(new Error('preview server never came up')); }
      }
    }, 250);
  });
  return { ready, stop };
}
