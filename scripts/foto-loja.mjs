// Fotografa a loja (abas, fotos dos itens e cavaleiro da vitrine). Precisa de `npm run dev`.
// Uso: node scripts/foto-loja.mjs [pasta] [moedas]
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const pasta = process.argv[2] ?? 'artifacts/captures/loja';
const moedas = Number(process.argv[3] ?? 2000);
fs.mkdirSync(pasta, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const erros = [];
for (const [nome, viewport, mobile] of [
  ['pc', { width: 1280, height: 720 }, false],
  ['celular', { width: 390, height: 844 }, true],
]) {
  const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  await page.addInitScript((m) => {
    const equipado = { cavalo: 'cavalo-baio', lanca: 'lanca-freixo', armadura: 'armadura-gibao', elmo: 'elmo-capelo', escudo: 'escudo-tabua' };
    localStorage.setItem('justa-de-ferro/save-v1', JSON.stringify({ versao: 1, moedas: m, possui: Object.values(equipado), equipado, liga: 0, vitorias: 0, derrotas: 0 }));
  }, moedas);
  await page.goto('http://127.0.0.1:5188/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.getByRole('button', { name: 'Estábulo e armaria' }).click();
  for (const aba of ['Elmo', 'Armadura', 'Escudo', 'Lança', 'Cavalo']) {
    await page.getByRole('button', { name: aba, exact: true }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('img[data-retrato]')].every((i) => i.classList.contains('pronto')), null, { timeout: 20000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${pasta}/${nome}-${aba.toLowerCase()}.png` });
  }
  // Prova o 3º elmo na vitrine
  await page.getByRole('button', { name: 'Elmo', exact: true }).click();
  await page.locator('li.item').nth(2).click({ position: { x: 30, y: 30 } });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${pasta}/${nome}-provando-elmo.png` });
  await page.close();
}
console.log('erros', erros);
await browser.close();
