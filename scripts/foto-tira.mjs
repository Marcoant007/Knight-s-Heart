// Fotografa a tira de animação. Uso: node scripts/foto-tira.mjs <modelo> <de> <ate> <passo> <saida.png> [colunas]
import { chromium } from '@playwright/test';
const [modelo, de, ate, passo, saida, colunas = '8'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => console.error(e.message));
await page.goto(`http://127.0.0.1:5188/ferramentas/tira-animacao.html?modelo=${modelo}&de=${de}&ate=${ate}&passo=${passo}&colunas=${colunas}`);
await page.waitForFunction(() => window.__pronto === true, null, { timeout: 20000 });
await page.screenshot({ path: saida });
await browser.close();
console.log(saida);
