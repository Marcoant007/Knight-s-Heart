// Fotografa as telas da vila: título, criação (3 abas), vila, uma loja e o solar.
// Uso: node scripts/capturas-vila.mjs [pasta] [larguraxaltura]   (servidor `npm run dev` rodando)
// Ex.: node scripts/capturas-vila.mjs artifacts/captures/vila 1280x720
//      node scripts/capturas-vila.mjs artifacts/captures/vila-celular 390x844
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const pasta = process.argv[2] ?? 'artifacts/captures/vila';
const [w, h] = (process.argv[3] ?? '1280x720').split('x').map(Number);
fs.mkdirSync(pasta, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < h, isMobile: w < h });
const erros = [];
page.on('pageerror', (e) => erros.push(e.message));
page.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && erros.push(m.text()));
const foto = async (nome, espera = 700) => {
  await page.waitForTimeout(espera);
  await page.screenshot({ path: `${pasta}/${nome}.png` });
};

await page.goto('http://127.0.0.1:5188/');
await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 20);
await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.hideDebugUi(true));
await foto('01-titulo');

await page.getByRole('button', { name: 'Criar meu cavaleiro' }).click();
await page.locator('input[data-campo="nome"]').fill('Afonso');
await foto('02-criacao-nome', 1200);
await page.getByRole('tab', { name: 'Brasão' }).click();
await page.locator('[data-k="figura"][data-v="estrela"]').click();
await foto('03-criacao-brasao', 1200);
await page.getByRole('tab', { name: 'Elmo e porte' }).click();
await page.locator('[data-acao="elmo-inicial"][data-id="elmo-cruzado"]').click();
await foto('04-criacao-elmo', 2000);
await page.locator('input[data-campo="altura"]').fill('1.08');
await page.locator('input[data-campo="largura"]').fill('1.25');
await foto('05-criacao-corpo', 1800);
await page.getByRole('button', { name: 'Começar a jornada' }).click();
await foto('06-vila', 1800);
await page.locator('[data-local="armaria"]').click();
await foto('07-armaria', 1800);
await page.getByRole('button', { name: 'Vila' }).click();
await page.locator('[data-local="escudaria"]').click();
await foto('08-escudaria', 1800);
console.log('erros', erros);
await browser.close();
