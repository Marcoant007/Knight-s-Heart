// npm run dev in another terminal; screenshots use an isolated demo save.
import { chromium, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const baseURL = process.env.README_BASE_URL ?? 'http://127.0.0.1:5188';
const output = path.resolve('docs/screenshots');
fs.mkdirSync(output, { recursive: true });
const fixture = {
  versao: 3,
  personagem: {
    nome: 'Afonso', casa: 'Casa de Solmar', lema: 'Honra e coragem',
    brasao: { primaria: '#a82235', secundaria: '#efe4c5', padrao: 'partido', figura: 'cruz', corFigura: '#efe4c5' },
    aparencia: { altura: 1, largura: 1, cabeca: 'masculino' },
  },
  moedas: 6909, liga: 55, posicao: 0, vitorias: 440, derrotas: 16,
  possui: ['armadura-01-3', 'elmo-01-5', 'escudo-01-4'],
  equipado: { armadura: 'armadura-01-3', elmo: 'elmo-01-5', escudo: 'escudo-01-4' },
  trofeus: Array.from({ length: 55 }, (_, liga) => ({ liga, data: '2026-12-01', placar: [3, 1] })),
};
const available = ['menus', 'lojas', 'residencia', 'justa'];
const groups = process.argv[2] ? [process.argv[2]] : available;
if (groups.some(group => !available.includes(group))) throw new Error(`Use um destes grupos: ${available.join(', ')}`);
for (const group of groups) {
 const browser = await chromium.launch({ channel: 'chromium' });
 try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, reducedMotion: 'reduce' });
  // Screenshots must remain stable when another editor saves a source file.
  await page.routeWebSocket('**', ws => ws.close());
  const errors = [], shots = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(data => localStorage.setItem('justa-de-ferro/save-v1', JSON.stringify(data)), fixture);
  await page.goto(baseURL);
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 20);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.hideDebugUi(true));
  await page.evaluate(() => document.fonts.ready);
  const saved = await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'));
  const photo = async name => {
    await page.mouse.move(1595, 895); await page.waitForTimeout(650);
    const buffer = await page.screenshot();
    const file = path.join(output, `${name}.webp`);
    await sharp(buffer).webp({ quality: 88, effort: 6 }).toFile(file);
    shots.push({ file: `docs/screenshots/${name}.webp`, bytes: fs.statSync(file).size });
  };
  if (group === 'menus') await photo('menu');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  if (group === 'menus') {
    await photo('vila');
    await page.locator('[data-local="arena"] .placa').click();
    await photo('ligas');
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  }
  if (group === 'lojas') for (const shop of ['armaria', 'estabulo', 'escudaria']) {
    await page.locator(`[data-local="${shop}"] .placa`).click();
    await expect(page.locator('.loja-catalogo')).toBeVisible();
    await photo(shop);
    await page.getByRole('button', { name: 'Vila', exact: true }).click();
  }
  if (group === 'residencia') {
  await page.locator('[data-local="solar"] .placa').click();
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__?.residencia?.expostos), { timeout: 30_000 }).toBe(55);
  await photo('residencia');
  await page.locator('[data-selecionar-trofeu]').selectOption('54');
  await expect(page.locator('[data-acao="fechar-trofeu"]')).toBeVisible();
  await page.waitForTimeout(1000); await photo('trofeu');
  await page.locator('[data-acao="fechar-trofeu"]').click();
  }
  expect(await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'))).toBe(saved);
  if (group === 'justa') {
  // Use the real progression flow, including the equipped GLBs and current arena.
  await page.locator('[data-local="arena"] .placa').click();
  await page.locator('[data-acao="prejusta"][data-p="0"]').click();
  await page.locator('[data-acao="justar"]').click();
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.estado === 'carga');
  for (let i = 0; i < 10; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(150); }
  await photo('justa');
  }
  expect(errors).toEqual([]);
  console.log(JSON.stringify({ errors, demoSaveIsolated: true, shots }, null, 2));
 } finally {
  await browser.close();
 }
}
