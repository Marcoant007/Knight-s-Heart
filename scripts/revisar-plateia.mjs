// Capture actual gameplay lighting and frame times after restoring crowd fidelity.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const directory = process.argv[2] ?? 'artifacts/captures/plateia-restaurada';
fs.mkdirSync(directory, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://127.0.0.1:5188/');
await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 20, null, { timeout: 60000 });
await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.hideDebugUi(true));
await page.addStyleTag({ content: '#ui{display:none!important}' });
const result = [];
for (const [name, pos, target] of [
  ['torcida', [3, 2.8, -30], [11, 2, -25]],
  ['proxima', [5.8, 2, -26], [11.3, 1.8, -25]],
  ['pista', [3.2, 3.3, 46], [0, 2, -10]],
  ['camarote', [3, 4, 10], [-11, 2.5, 0]],
]) {
  await page.evaluate(({pos,target}) => window.__THREE_GAME_TEST_HOOKS__.cameraArena(pos,target), {pos,target});
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${directory}/${name}.png` });
  const frames = await page.evaluate(() => new Promise(resolve => {
    const deltas = []; let last = performance.now();
    const sample = now => { deltas.push(now-last); last=now; if(deltas.length<121) requestAnimationFrame(sample); else resolve(deltas.slice(1)); };
    requestAnimationFrame(sample);
  }));
  const sorted = [...frames].sort((a,b)=>a-b);
  result.push({ name, fps: 1000/(frames.reduce((a,b)=>a+b)/frames.length), p95Ms: sorted[Math.floor(sorted.length*.95)], diagnostics: await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__) });
}
fs.writeFileSync(`${directory}/verificacao.json`, JSON.stringify({ errors, result }, null, 2));
console.log(JSON.stringify({ errors, views: result.map(r=>({name:r.name,fps:r.fps,p95:r.p95Ms,renderer:r.diagnostics.renderer,arena:r.diagnostics.arena})) }));
await browser.close();
