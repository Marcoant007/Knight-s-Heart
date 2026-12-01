// Fotografa um modelo no visualizador (frente/lado/trás). Precisa de `npm run dev`.
// Uso: node scripts/foto-modelo.mjs models/elmos/talos_elmo.glb [pasta] [query extra]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const [modelo, pasta = 'artifacts/captures', extra = ''] = process.argv.slice(2);
fs.mkdirSync(pasta, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
const nome = modelo.split('/').pop().replace('.glb', '');
for (const vista of ['frente', 'lado', 'tras']) {
  await page.goto(`http://127.0.0.1:5188/ferramentas/visualizar.html?modelo=${modelo}&vista=${vista}${extra}`);
  await page.waitForFunction(() => window.__pronto === true, null, { timeout: 15000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${pasta}/${nome}-${vista}.png` });
}
console.log(await page.textContent('#dados'));
await browser.close();
