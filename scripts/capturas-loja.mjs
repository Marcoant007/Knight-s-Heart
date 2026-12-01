// Fotografa as lojas página por página (uma por categoria de liga).
// Uso: node scripts/capturas-loja.mjs [pasta] [larguraxaltura] [liga do jogador]   (servidor `npm run dev` rodando)
// Ex.: node scripts/capturas-loja.mjs artifacts/captures/loja 1280x720 7
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const pasta = process.argv[2] ?? 'artifacts/captures/loja';
const [w, h] = (process.argv[3] ?? '1280x720').split('x').map(Number);
const liga = Number(process.argv[4] ?? 7);
fs.mkdirSync(pasta, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < h, isMobile: w < h });
const erros = [];
page.on('pageerror', (e) => erros.push(e.message));
page.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && erros.push(m.text()));
const foto = async (nome, espera = 1500) => {
  await page.waitForTimeout(espera);
  await page.screenshot({ path: `${pasta}/${nome}.png` });
};

// Save pronto: personagem criado, na liga pedida, com moedas.
await page.addInitScript((l) => {
  localStorage.setItem(
    'justa-de-ferro/save-v1',
    JSON.stringify({
      versao: 3,
      personagem: { nome: 'Afonso', casa: 'Casa de Valdoria', lema: 'Firme', brasao: { primaria: '#2f5d8a', secundaria: '#e8c547', padrao: 'partido', figura: 'estrela', corFigura: '#e8c547' }, aparencia: { altura: 1, largura: 1 } },
      moedas: 5000,
      possui: [],
      equipado: {},
      liga: l,
      posicao: 0,
      trofeus: [],
      vitorias: 10,
      derrotas: 2,
    }),
  );
}, liga);
await page.goto('http://127.0.0.1:5188/');
await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 20);
await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.hideDebugUi(true));
await page.getByRole('button', { name: /Continuar/ }).click();
await page.waitForTimeout(1200);

for (const local of ['armaria', 'escudaria', 'ferraria', 'estabulo']) {
  await page.locator(`[data-local="${local}"]`).click();
  await foto(`${local}-atual`);
  if (local === 'armaria') {
    // aba Elmo: página da liga atual e a da Liga da Feira (outro acabamento)
    await page.locator('[data-acao="aba"][data-slot="elmo"]').click();
    await foto('elmos-atual', 2500);
    await page.locator('[data-acao="provar"]').nth(2).click();
    await foto('elmos-provando', 2500);
    await page.locator('[data-acao="cat-loja"]').last().click();
    await page.locator('[data-acao="cat-loja"]').last().click();
    await foto('elmos-feira', 2500);
    await page.locator('[data-acao="cat-loja"]').first().click();
    await page.locator('[data-acao="cat-loja"]').first().click();
    await page.locator('[data-acao="aba"][data-slot="armadura"]').click();
  }
  // a página seguinte (ainda bloqueada) e a última
  await page.locator('[data-acao="cat-loja"]').last().click();
  await foto(`${local}-seguinte`);
  for (let i = 0; i < 16; i++) {
    const prox = page.locator('[data-acao="cat-loja"]').last();
    if (await prox.isDisabled()) break;
    await prox.click();
    await page.waitForTimeout(150);
  }
  await foto(`${local}-lendas`, 2500);
  await page.getByRole('button', { name: 'Vila' }).click();
  await page.waitForTimeout(600);
}
console.log('erros', erros);
await browser.close();
