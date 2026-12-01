// Tira capturas das fases da justa para revisão visual.
// Uso: node scripts/capturas.mjs [url] [pasta]   (servidor `npm run dev` rodando)
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:5188';
const pasta = process.argv[3] ?? 'artifacts/captures';
fs.mkdirSync(pasta, { recursive: true });

const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const erros = [];
page.on('pageerror', (e) => erros.push(e.message));
page.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
const diag = () => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
const foto = async (nome) => {
  await page.screenshot({ path: `${pasta}/${nome}.png` });
  console.log('captura', nome, JSON.stringify(await diag(), ['estado', 'velocidadeKmh', 'miraProgresso', 'escalaTempo', 'pontos', 'derrubado', 'jogador', 'oponente', 'ultimoGolpe', 'zona', 'qualidade', 'razao', 'derrubou']));
};
const esperar = async (estado, ms = 20000) => {
  const t = Date.now();
  while ((await diag())?.estado !== estado && Date.now() - t < ms) await page.waitForTimeout(40);
};

await page.goto(`${url}/?seed=1`);
await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 20);
await page.waitForTimeout(800);
await foto('01-menu');

const modo = process.argv[4] ?? 'liga';
await page.evaluate((m) => {
  window.__THREE_GAME_TEST_HOOKS__.seed(7);
  window.__THREE_GAME_TEST_HOOKS__.setState(m);
}, modo);
await esperar('preparar');
await page.waitForTimeout(300);
await foto('02-preparar');
await esperar('carga');
for (let i = 0; i < 12; i += 1) {
  await page.keyboard.press('Space');
  await page.waitForTimeout(170);
}
await foto('03-carga');
while ((await diag()).estado === 'carga') {
  await page.keyboard.press('Space');
  await page.waitForTimeout(170);
}
await page.waitForTimeout(250);
await foto('04-mira');
// mira na cabeça (liga) ou no escudo (treino)
const zona = modo === 'liga' ? 0 : 0;
const travarEm = Number(process.argv[5] ?? 0.7);
while ((await diag()).estado === 'mira' && (await diag()).miraProgresso < travarEm) await page.waitForTimeout(16);
const centros = await page.$$eval('svg.mira g', (gs) =>
  gs.filter((g) => g.style.display !== 'none' && g.querySelector('.alvo-centro')).map((g) => {
    const r = g.querySelector('.alvo-centro').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, rotulo: g.querySelector('text')?.textContent };
  }),
);
console.log('alvos', JSON.stringify(centros));
const alvo = centros.find((c) => c.rotulo === 'Elmo') ?? centros[zona];
if (alvo) await page.mouse.click(alvo.x, alvo.y);
await page.waitForTimeout(150);
await foto('05-travado');
const t0 = Date.now();
while ((await diag()).estado === 'mira' && Date.now() - t0 < 8000) await page.waitForTimeout(16);
await foto('06-impacto');
for (let i = 0; i < 6; i += 1) {
  await page.waitForTimeout(450);
  await foto(`07-apos-${i}`);
}
console.log('erros', JSON.stringify(erros));
await browser.close();
