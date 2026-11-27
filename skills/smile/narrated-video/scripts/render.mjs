// Frame-exact capture of a deck that exposes window.seek(t) and window.TOTAL.
// Usage: node render.mjs <deck.html> stills <t1> <t2> ...   -> <deck dir>/stills/t<t>.png
//        node render.mjs <deck.html> video [fps]           -> <deck dir>/video-only.mp4 (no audio)
// Needs `playwright` installed next to it (pnpm add playwright) and Google Chrome.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const [deck, mode = 'stills', ...rest] = process.argv.slice(2);
const dir = path.dirname(path.resolve(deck));
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto('file://' + path.resolve(deck) + '?capture');
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);

if (mode === 'stills') {
  mkdirSync(path.join(dir, 'stills'), { recursive: true });
  for (const t of rest) {
    await page.evaluate(x => window.seek(x), +t);
    await page.screenshot({ path: path.join(dir, 'stills', `t${String(t).padStart(6, '0')}.png`) });
  }
} else {
  const fps = +(rest[0] || 30);
  const total = await page.evaluate(() => window.TOTAL);
  const frames = Math.ceil(total * fps);
  const out = path.join(dir, 'video-only.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const started = Date.now();
  for (let f = 0; f < frames; f++) {
    await page.evaluate(x => window.seek(x), f / fps);
    const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (f % 600 === 0) console.log(`frame ${f}/${frames} ${((Date.now() - started) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  console.log('wrote', out);
}
await browser.close();
