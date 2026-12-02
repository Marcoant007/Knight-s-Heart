import { chromium } from '@playwright/test';
import fs from 'node:fs';
const directory = process.argv[2] ?? 'artifacts/captures/ambientes-modulares';
fs.mkdirSync(directory, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = []; page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://127.0.0.1:5188/');
await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 20, null, { timeout: 60000 });
await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.hideDebugUi(true));
await page.addStyleTag({ content: '#ui{display:none!important}' });
const report = [];
for (const theme of (process.argv[3] ?? 'RURAL,ROYAL').split(',')) {
  await page.evaluate(t => window.__THREE_GAME_TEST_HOOKS__.ambienteArena(t), theme);
  for (const [name, pos, target] of [
    ['pista', [3.2, 3.3, 46], [0, 2, -10]],
    ['geral', [24, 18, 55], [-1, 4, -23]],
    ['carga', [2, 3.1, 43], [0, 3, -37]],
    ['portao', [15, 5, -37], [0, 8, -83]],
    ['lado', [2, 3.5, -26], [24, 5, -33]],
  ]) {
    if (theme === 'COLOSSEUM' && name === 'geral') pos.splice(0, 3, 18, 28, 64);
    await page.evaluate(({pos,target}) => window.__THREE_GAME_TEST_HOOKS__.cameraArena(pos,target), {pos,target});
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${directory}/${theme}-${name}.png` });
    const deltas = await page.evaluate(() => new Promise(resolve => {
      const times=[]; let prev=performance.now();
      const tick=now=>{times.push(now-prev);prev=now;if(times.length<121)requestAnimationFrame(tick);else resolve(times.slice(1));};requestAnimationFrame(tick);
    }));
    report.push({ theme, name, fps: 1000/(deltas.reduce((a,b)=>a+b)/deltas.length), p95: [...deltas].sort((a,b)=>a-b)[114], diagnostics: await page.evaluate(()=>window.__THREE_GAME_DIAGNOSTICS__) });
  }
}
fs.writeFileSync(`${directory}/metrics.json`, JSON.stringify({ errors, report }, null, 2));
console.log(JSON.stringify({ errors, views: report.map(r=>({theme:r.theme,name:r.name,fps:Math.round(r.fps),p95:r.p95,...r.diagnostics.renderer})) }));
await browser.close();
