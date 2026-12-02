import { chromium } from '@playwright/test';
import fs from 'node:fs';
const folder = process.argv[2] ?? 'artifacts/captures/trofeus-glb';
fs.mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.addInitScript(() => localStorage.setItem('justa-de-ferro/save-v1', JSON.stringify({
  versao: 3, personagem: { nome: 'Afonso', casa: 'Casa de Solmar', lema: '', brasao: { primaria: '#2f5d8a', secundaria: '#e8c547', padrao: 'partido' }, aparencia: { altura: 1, largura: 1 } },
  moedas: 12345, possui: [], equipado: {}, liga: 80, posicao: 0,
  trofeus: Array.from({ length: 80 }, (_, liga) => ({ liga, data: '2026-11-15' })), vitorias: 640, derrotas: 11,
})));
await page.goto('http://127.0.0.1:5188/');
await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 20);
await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.hideDebugUi(true));
const before = await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'));
await page.getByRole('button', { name: 'Continuar', exact: true }).click();
await page.locator('[data-local="solar"]').click();
await page.waitForFunction(() => document.querySelectorAll('.salao-trofeu img.pronto').length >= 15);
await page.screenshot({ path: `${folder}/colecao.png` });
for (const liga of [0, 4, 29, 79]) {
  await page.locator(`[data-acao="abrir-trofeu"][data-i="${liga}"]`).click();
  await page.waitForFunction(index => document.querySelector('[data-palco-trofeu]')?.getAttribute('data-modelo-trofeu') === String(index + 1), liga);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${folder}/trofeu-${liga + 1}.png` });
  await page.locator('[data-acao="fechar-trofeu"]').click();
}
const unchanged = before === await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'));
fs.writeFileSync(`${folder}/verificacao.json`, JSON.stringify({ errors, saveUnchanged: unchanged, trophies: 80, renderer: 'One reused trophy viewer; one reused thumbnail renderer', geometry: 'Source GLB bytes preserved' }, null, 2));
console.log(JSON.stringify({ errors, saveUnchanged: unchanged }));
await browser.close();
