// Tira o gabarito de articulações (frente + lado com grade) de um modelo.
// Uso: node scripts/foto-gabarito.mjs models/cavaleiros/x.glb [query extra] [pasta]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const [modelo, extra = '', pasta = 'artifacts/captures/gabaritos'] = process.argv.slice(2);
fs.mkdirSync(pasta, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
await page.goto(`http://127.0.0.1:5188/ferramentas/gabarito.html?modelo=${modelo}${extra}`);
await page.waitForFunction(() => window.__pronto === true, null, { timeout: 30000 });
const nome = modelo.split('/').pop().replace('.glb', '');
await page.screenshot({ path: `${pasta}/${nome}.png` });
console.log(`${pasta}/${nome}.png`);
await browser.close();
