import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';

async function canvasNaoVazio(page: Page): Promise<{ ok: boolean; variancia: number; cores: number }> {
  const buffer = await page.locator('#game-canvas').screenshot();
  const png = PNG.sync.read(buffer);
  let min = 255;
  let max = 0;
  const cores = new Set<string>();
  const passo = Math.max(1, Math.floor((png.width * png.height) / 4096));
  for (let p = 0; p < png.width * png.height; p += passo) {
    const o = p * 4;
    min = Math.min(min, png.data[o], png.data[o + 1], png.data[o + 2]);
    max = Math.max(max, png.data[o], png.data[o + 1], png.data[o + 2]);
    cores.add(`${png.data[o] >> 4},${png.data[o + 1] >> 4},${png.data[o + 2] >> 4}`);
  }
  return { ok: max - min > 30 && cores.size > 20, variancia: max - min, cores: cores.size };
}

const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);

function coletarErros(page: Page): string[] {
  const erros: string[] = [];
  page.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  page.on('pageerror', (e) => erros.push(e.message));
  return erros;
}

async function tocar(page: Page, mobile: boolean): Promise<void> {
  if (mobile) await page.locator('#game-canvas').tap({ position: { x: 40, y: 200 }, force: true });
  else await page.keyboard.press('Space');
}

test('menu renderiza e o treino é jogável do início ao fim com entrada real', async ({ page }, info) => {
  test.setTimeout(60_000);
  const mobile = info.project.name.includes('mobile');
  const erros = coletarErros(page);
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await expect(page.getByRole('heading', { name: 'Justa de Ferro' })).toBeVisible();
  expect(await canvasNaoVazio(page)).toMatchObject({ ok: true });
  await info.attach('menu', { body: await page.screenshot(), contentType: 'image/png' });

  await page.getByRole('button', { name: 'Treino no quintain' }).click();
  await expect.poll(async () => (await diag(page)).estado, { timeout: 8000 }).toBe('carga');

  // Toca no ritmo até a mira abrir.
  const inicio = Date.now();
  let velocidadeMax = 0;
  while ((await diag(page)).estado === 'carga' && Date.now() - inicio < 20_000) {
    await tocar(page, mobile);
    velocidadeMax = Math.max(velocidadeMax, (await diag(page)).velocidadeKmh);
    await page.waitForTimeout(150);
  }
  expect(velocidadeMax).toBeGreaterThan(25);
  await info.attach('carga', { body: await page.screenshot(), contentType: 'image/png' });

  // Mira: clica no centro do alvo do escudo.
  await expect.poll(async () => (await diag(page)).estado).toBe('mira');
  const alvo = page.locator('svg.mira g:not([style*="display: none"]) .alvo-centro').first();
  await expect(alvo).toBeVisible();
  await page.waitForTimeout(250);
  const caixa = await alvo.boundingBox();
  expect(caixa).not.toBeNull();
  if (mobile) await page.touchscreen.tap(caixa!.x + caixa!.width / 2, caixa!.y + caixa!.height / 2);
  else await page.mouse.click(caixa!.x + caixa!.width / 2, caixa!.y + caixa!.height / 2);
  await info.attach('mira', { body: await page.screenshot(), contentType: 'image/png' });

  await expect.poll(async () => (await diag(page)).estado, { timeout: 15_000 }).toBe('fim');
  await expect(page.getByRole('button', { name: 'Treinar de novo' })).toBeVisible({ timeout: 5000 });
  await info.attach('resultado', { body: await page.screenshot(), contentType: 'image/png' });
  expect(erros).toEqual([]);
});

test('ragdoll: a junta da sela rompe e o cavaleiro cai até o chão em câmera lenta', async ({ page }) => {
  const erros = coletarErros(page);
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('liga'));
  await page.waitForTimeout(600);
  const antes = await diag(page);
  expect(antes.jogadorMontado).toBe(true);
  expect(antes.alturaTroncoJogador).toBeGreaterThan(1.4);

  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.derrubar('jogador'));
  await expect.poll(async () => (await diag(page)).escalaTempo).toBeLessThan(0.5);
  await expect.poll(async () => (await diag(page)).alturaTroncoJogador, { timeout: 8000 }).toBeLessThan(0.6);
  const depois = await diag(page);
  expect(depois.jogadorMontado).toBe(false);
  expect(erros).toEqual([]);
});

test('mira: clicar no centro do elmo desenhado acerta a cabeça, mesmo tarde (alvo correndo na tela)', async ({ page }, info) => {
  test.skip(info.project.name.includes('mobile'), 'clique de mouse');
  test.setTimeout(60_000);
  const erros = coletarErros(page);
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('liga'));
  await expect.poll(async () => (await diag(page)).estado, { timeout: 10_000 }).toBe('carga');
  const inicio = Date.now();
  while ((await diag(page)).estado === 'carga' && Date.now() - inicio < 20_000) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(120);
  }
  await expect.poll(async () => (await diag(page)).estado).toBe('mira');
  // Espera o fim da mira: é quando o alvo anda mais rápido na tela.
  await expect.poll(async () => (await diag(page)).miraProgresso, { timeout: 10_000 }).toBeGreaterThan(0.6);
  const centro = page.locator('svg.mira g[data-zona="cabeca"] .alvo-centro');
  const caixa = await centro.boundingBox();
  expect(caixa).not.toBeNull();
  await page.mouse.move(caixa!.x + caixa!.width / 2, caixa!.y + caixa!.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(async () => (await diag(page)).ultimoGolpe?.zona ?? null, { timeout: 8000 }).toBe('cabeca');
  expect(erros).toEqual([]);
});
