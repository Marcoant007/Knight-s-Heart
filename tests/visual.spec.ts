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

async function acelerarNoRitmo(page: Page, mobile: boolean): Promise<number> {
  const { aceleracao } = await (await page.request.get('/config/balanceamento.json')).json();
  const alvo = (aceleracao.faixaVerdeInicio + aceleracao.faixaVerdeFim) / 2;
  const inicio = Date.now();
  let velocidadeMax = 0;
  let estado = await diag(page);
  // React to the real gauge instead of repeatedly overfilling it into the braking zone.
  while (estado.estado === 'carga' && Date.now() - inicio < 20_000) {
    if (estado.medidor < alvo) await tocar(page, mobile);
    await page.waitForTimeout(80);
    estado = await diag(page);
    velocidadeMax = Math.max(velocidadeMax, estado.velocidadeKmh);
  }
  return velocidadeMax;
}

test('menu renderiza e o treino é jogável do início ao fim com entrada real', async ({ page }, info) => {
  test.setTimeout(60_000);
  const mobile = info.project.name.includes('mobile');
  const erros = coletarErros(page);
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await expect(page.getByRole('heading', { name: "Knight's Heart" })).toBeVisible();
  expect(await canvasNaoVazio(page)).toMatchObject({ ok: true });
  await info.attach('menu', { body: await page.screenshot(), contentType: 'image/png' });

  await page.getByRole('button', { name: 'Treino no quintain' }).click();
  // React to the actual start promptly; default polling can miss the reaction window.
  await expect.poll(async () => (await diag(page)).estado, { timeout: 8000, intervals: [20, 40] }).toBe('carga');

  const velocidadeMax = await acelerarNoRitmo(page, mobile);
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

  // GPU tracing and first-use impact shaders can make wall time exceed the
  // clamped simulation clock; still require the actual final state and result UI.
  await expect.poll(async () => (await diag(page)).estado, { timeout: 30_000 }).toBe('fim');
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
  await acelerarNoRitmo(page, false);
  await expect.poll(async () => (await diag(page)).estado).toBe('mira');
  // Espera o fim da mira: é quando o alvo anda mais rápido na tela.
  await page.waitForFunction(() => {
    const d = window.__THREE_GAME_DIAGNOSTICS__!;
    return d.estado === 'mira' && d.miraProgresso > 0.6 && d.miraProgresso < 0.85;
  }, null, { timeout: 10_000, polling: 'raf' });
  const centro = page.locator('svg.mira g[data-zona="cabeca"] .alvo-centro');
  const caixa = await centro.boundingBox();
  expect(caixa).not.toBeNull();
  await page.mouse.move(caixa!.x + caixa!.width / 2, caixa!.y + caixa!.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(async () => (await diag(page)).ultimoGolpe?.zona ?? null, { timeout: 8000, intervals: [16, 32, 50] }).toBe('cabeca');
  expect(erros).toEqual([]);
});

test('criar cavaleiro → vila → loja: compra, nome no placar e cavaleiro sobre a pintura', async ({ page }, info) => {
  test.setTimeout(60_000);
  const erros = coletarErros(page).filter(() => true);
  page.on('console', (m) => {
    // imagens do GPT ainda não existem: 404 é esperado
    if (m.type() === 'error' && m.text().includes('404')) erros.splice(erros.indexOf(m.text()), 1);
  });
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.getByRole('button', { name: 'Criar meu cavaleiro' }).click();

  // sem nome não começa
  await page.getByRole('button', { name: 'Começar a jornada' }).click();
  await expect(page.getByText('Escreva o nome do seu cavaleiro.')).toBeVisible();
  await page.locator('input[data-campo="nome"]').fill('Tristão J');
  await page.getByRole('button', { name: /Casa Montargil/ }).click();
  await expect(page.locator('[data-prev="nome"]')).toHaveText('Tristão J de Montargil');
  await page.getByRole('tab', { name: 'Aparência' }).click();
  await expect(page.locator('[data-acao="elmo-inicial"]')).toHaveCount(0);
  await expect(page.getByText('Você começa com um Bacinete de Ferro.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Feminino', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Feminino', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Ver com elmo', exact: true })).toBeVisible();
  await expect.poll(() => page.locator('img[data-rosto="feminino"]').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await info.attach('rosto-feminino', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Começar a jornada' }).click();

  // vila: o canvas transparente deixa os cliques chegarem aos prédios
  await expect(page.locator('.vila-topo')).toContainText('Tristão J de Montargil');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('justa-de-ferro/save-v1')!).equipado.elmo)).toBe('elmo-capelo');
  await expect.poll(async () => (await diag(page)).vitrine).toBe(true);
  expect(await canvasNaoVazio(page)).toMatchObject({ ok: true });
  await info.attach('vila', { body: await page.screenshot(), contentType: 'image/png' });
  await page.locator('[data-local="armaria"]').click();
  await expect(page.getByRole('heading', { name: 'Armaria' })).toBeVisible();
  await page.getByRole('button', { name: 'Elmo', exact: true }).click();
  await expect(page.locator('.item.equipado')).toContainText('Bacinete de Ferro');
  // a página abre na categoria da liga atual; itens de ligas futuras têm cadeado
  const moedas = (await diag(page)).moedas;
  const comprar = page.locator('[data-acao="comprar"]').first();
  const preco = Number((await comprar.innerText()).replace(/\D/g, ''));
  expect(preco).toBeLessThanOrEqual(moedas);
  await comprar.click();
  await expect.poll(async () => (await diag(page)).moedas).toBe(moedas - preco);
  await page.locator('[data-acao="cat-loja"]').last().click();
  await expect(page.locator('.cat-loja')).toContainText('Liga da Aldeia');
  await expect(page.locator('.item.bloqueado').first()).toBeVisible();
  await expect(page.locator('.item.bloqueado [data-acao="comprar"]')).toHaveCount(0);
  await info.attach('loja', { body: await page.screenshot(), contentType: 'image/png' });

  // o personagem fica salvo
  await page.reload();
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await expect(page.getByText('Tristão J de Montargil')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('justa-de-ferro/save-v1')!).personagem.aparencia.cabeca)).toBe('feminino');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.locator('[data-local="treino"]').click();
  await expect.poll(async () => (await diag(page)).estado, { timeout: 8000 }).toBe('carga');
  await expect(page.locator('[data-el="nomeJogador"]')).toHaveText('Tristão J');
  expect(erros).toEqual([]);
});

test('editar aparência não oferece seleção de elmo e preserva o equipamento comprado', async ({ page }, info) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => localStorage.setItem('justa-de-ferro/save-v1', JSON.stringify({
    versao: 3, moedas: 6909, liga: 3, posicao: 4, vitorias: 12, derrotas: 3, trofeus: [],
    personagem: { nome: 'Afonso', casa: 'Casa de Valdoria', lema: '', brasao: { primaria: '#b3262e', secundaria: '#efe6d4', padrao: 'cruz' }, aparencia: { altura: 1, largura: .99, cabeca: 'masculino' } },
    possui: ['elmo-01-5', 'elmo-mughal'], equipado: { elmo: 'elmo-01-5' },
  })));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.locator('[data-local="solar"]').click();
  await page.locator('[data-acao="editar-cavaleiro"]').click();
  await page.getByRole('tab', { name: 'Aparência' }).click();
  await expect(page.locator('[data-acao="elmo-inicial"]')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Elmo', exact: true })).toHaveCount(0);
  await page.locator('input[data-campo="altura"]').fill('1.04');
  await info.attach('aparencia-sem-seletor', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.locator('.vila-topo')).toContainText('Afonso');
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('justa-de-ferro/save-v1')!));
  expect(save.equipado.elmo).toBe('elmo-01-5');
  expect(save.personagem.aparencia.altura).toBe(1.04);
  expect(save.possui).not.toContain('elmo-mughal');
  expect([save.moedas, save.liga, save.posicao]).toEqual([6909, 3, 4]);
});
