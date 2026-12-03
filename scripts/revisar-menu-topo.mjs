import { chromium } from '@playwright/test';
import fs from 'node:fs';

const folder = 'artifacts/captures/menu-topo';
fs.mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const errors = new Set();
const somenteBarra = process.argv.includes('--barra');
try {
  for (const [name, width, height] of [['desktop', 1440, 900], ['celular', 390, 664]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: width < height, hasTouch: width < height });
    page.on('pageerror', e => errors.add(e.message));
    await page.addInitScript(() => localStorage.setItem('justa-de-ferro/save-v1', JSON.stringify({
      versao: 3, personagem: { nome: 'Sir Marco Antônio', casa: 'Casa de Valdoria', lema: '', brasao: { primaria: '#b3262e', secundaria: '#e8e1d0', padrao: 'cruz' }, aparencia: { altura: 1, largura: 1 } },
      moedas: 6909, possui: [], equipado: {}, liga: 8, posicao: 6, trofeus: Array.from({ length: 8 }, (_, liga) => ({ liga, data: '2026-12-03' })), vitorias: 12, derrotas: 3,
    })));
    await page.goto('http://127.0.0.1:5188/');
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.hideDebugUi(true));
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await page.screenshot({ path: `${folder}/${name}-vila.png` });
    await page.locator('#menu-topo').screenshot({ path: `${folder}/${name}-cabecalho.png` });
    if (somenteBarra) { await page.close(); continue; }
    await page.locator('[data-local="armaria"]').click();
    await page.locator('[data-acao="aba"][data-slot="elmo"]').click();
    await page.locator('.loja-catalogo').evaluate(el => { el.scrollTop = el.scrollHeight; });
    await page.screenshot({ path: `${folder}/${name}-loja-rolada.png` });
    await page.getByLabel('Configurações de áudio', { exact: true }).click();
    await page.screenshot({ path: `${folder}/${name}-audio-pergaminho.png` });
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('treino'));
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.estado === 'carga');
    await page.screenshot({ path: `${folder}/${name}-luta.png` });
    await page.getByLabel('Configurações de áudio', { exact: true }).click();
    await page.screenshot({ path: `${folder}/${name}-luta-audio.png` });
    await page.close();
  }
  fs.writeFileSync(`${folder}/verificacao.json`, JSON.stringify({ errors: [...errors] }, null, 2));
  if (errors.size) throw new Error([...errors].join('\n'));
  console.log(JSON.stringify({ folder, errors: [] }));
} finally { await browser.close(); }
