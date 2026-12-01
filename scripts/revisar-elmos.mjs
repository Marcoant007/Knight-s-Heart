// Captures the same mounted knight with each helmet; never touches the user's save.
// node scripts/revisar-elmos.mjs [folder] [1280x900|390x844]
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
const folder = process.argv[2] ?? 'artifacts/captures/elmos-ajustados';
const [width, height] = (process.argv[3] ?? '1280x900').split('x').map(Number);
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: width < height, hasTouch: width < height });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('justa-de-ferro/save-v1', JSON.stringify({
      versao: 3, personagem: { nome: 'Afonso', casa: 'Casa de Valdoria', lema: '', brasao: { primaria: '#b3262e', secundaria: '#e8e1d0', padrao: 'cruz' }, aparencia: { altura: 1, largura: 1 } },
      moedas: 5000, possui: [], equipado: {}, liga: 0, posicao: 0, trofeus: [], vitorias: 0, derrotas: 0,
    }));
  });
  await page.goto('http://127.0.0.1:5188/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.hideDebugUi(true));
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.locator('[data-local="armaria"]').click();
  await page.locator('[data-acao="aba"][data-slot="elmo"]').click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${folder}/armaria-ux.png` });
  if (width >= height) {
  const hidden = await page.addStyleTag({ content: '#ui { opacity: 0 !important; }' });
  for (const [id, name] of [['elmo-01-1', 'nasal'], ['elmo-01-2', 'chapeu'], ['elmo-01-3', 'bacinete'], ['elmo-01-4', 'crista'], ['elmo-01-5', 'fechado'], ['elmo-01-6', 'focinho'], ['elmo-01-7', 'grande'], ['elmo-01-8', 'justa']]) {
    await page.locator(`[data-acao="provar"][data-id="${id}"]`).click();
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${folder}/${name}.png`, clip: { x: 360, y: 120, width: 500, height: height - 120 } });
  }
  await hidden.evaluate((element) => element.remove());
  }
  for (const local of ['estabulo', 'ferraria', 'escudaria']) {
    await page.getByRole('button', { name: 'Vila', exact: true }).click();
    await page.locator(`[data-local="${local}"]`).click();
    await page.waitForTimeout(650);
    const loaded = await page.evaluate(() => {
      const portrait = document.querySelector('.loja-assinatura img');
      return portrait?.complete && portrait.naturalWidth > 0;
    });
    if (!loaded) errors.push(`Retrato não carregado: ${local}`);
    const overflow = await page.evaluate(() => {
      const panel = document.querySelector('.loja-catalogo');
      return { width: panel.clientWidth, content: panel.scrollWidth, right: panel.getBoundingClientRect().right };
    });
    if (overflow.content > overflow.width + 1 || overflow.right > width) errors.push(`Painel excede a tela: ${local} ${JSON.stringify(overflow)}`);
    await page.screenshot({ path: `${folder}/${local}-ux.png` });
  }
  console.log(JSON.stringify({ folder, errors }));
} finally { await browser.close(); }
