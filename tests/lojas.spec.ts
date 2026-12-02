import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

async function abrirLoja(page: Page, moedas: number, local = 'estabulo'): Promise<void> {
  await page.addInitScript((saldo) => {
    localStorage.setItem('justa-de-ferro/save-v1', JSON.stringify({
      versao: 3, personagem: { nome: 'Afonso', casa: 'Casa de Solmar', lema: '', brasao: { primaria: '#2f5d8a', secundaria: '#e8c547', padrao: 'partido' }, aparencia: { altura: 1, largura: 1 } },
      moedas: saldo, possui: [], equipado: {}, liga: 0, posicao: 0, trofeus: [], vitorias: 0, derrotas: 0,
    }));
  }, moedas);
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.hideDebugUi(true));
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.locator(`[data-local="${local}"]`).click();
  await expect(page.locator('.loja-balao')).toBeVisible();
}

test('lojista comenta o item, percebe o saldo e reage à tentativa sem permitir compra', async ({ page }) => {
  await abrirLoja(page, 10);
  const antes = await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'));
  const card = page.locator('[data-acao="provar"][data-id="cavalo-01-1"]');
  await card.locator('.item-info').click();
  await expect(page.locator('.loja-balao')).toContainText('Baio do Escudeiro');
  await expect(page.locator('.loja-balao')).toContainText('bolts off the line');
  await expect(page.locator('.loja-balao')).toContainText('need 1750 more coins');
  const fala = await page.locator('.loja-balao').innerText();
  await card.locator('.item-info').click();
  await expect(page.locator('.loja-balao')).not.toHaveText(fala);
  const comprar = page.locator('[data-acao="comprar"][data-id="cavalo-01-1"]');
  await expect(comprar).toBeEnabled();
  await comprar.click();
  await expect(page.locator('.loja-balao')).toContainText('You need 1750 more coins.');
  const piada = await page.locator('.loja-balao').innerText();
  expect(piada).toMatch(/Empty purse|emptier|No coin/);
  await comprar.click();
  await expect(page.locator('.loja-balao')).not.toHaveText(piada);
  expect(await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'))).toBe(antes);
  expect(await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.moedas)).toBe(10);
});

test('compra e equipamento recebem falas próprias e mantêm o débito correto', async ({ page }) => {
  // Corredor do Escudeiro custa 1760 (economia de dezembro/2026)
  await abrirLoja(page, 2000);
  await page.locator('[data-acao="comprar"][data-id="cavalo-01-1"]').click();
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.moedas)).toBe(240);
  await expect(page.locator('.loja-balao')).toContainText('Baio do Escudeiro');
  await expect(page.locator('.loja-balao')).toContainText(/Deal done|Sold|He is yours/);
  await expect(page.locator('.item.equipado')).toContainText('Baio do Escudeiro');
  await page.locator('[data-acao="equipar"][data-id="cavalo-baio"]').click();
  await expect(page.locator('.loja-balao')).toContainText('Baio de Estábulo');
  await expect(page.locator('.item.equipado')).toContainText('Baio de Estábulo');
  expect(await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.moedas)).toBe(240);
});

test('itens bloqueados continuam só para experimentar; categorias e abas têm comentários', async ({ page }) => {
  await abrirLoja(page, 5000, 'armaria');
  await page.getByRole('button', { name: 'Elmo', exact: true }).click();
  await expect(page.locator('.loja-balao')).toContainText('look at helmets');
  const item = page.locator('[data-acao="provar"][data-id="elmo-01-3"]');
  await item.locator('.item-info').click();
  await expect(page.locator('.loja-balao')).toContainText('Try it on');
  await expect(page.locator('.loja-balao')).toContainText('Liga do Escudeiro II');
  await expect(item.locator('[data-acao="comprar"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Próxima categoria', exact: true }).click();
  await expect(page.locator('.loja-balao')).toContainText('Liga da Aldeia');
  expect(await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.moedas)).toBe(5000);
});

test('cada loja tem humor próprio e o balão acompanha o rosto ao redimensionar', async ({ page }, info) => {
  await mkdir('artifacts/captures/lojas-dialogo', { recursive: true });
  await page.setViewportSize({ width: 1872, height: 864 });
  await abrirLoja(page, 0);
  const piadas: string[] = [];
  for (const local of ['estabulo', 'armaria', 'ferraria', 'escudaria']) {
    if (local !== 'estabulo') {
      await page.getByRole('button', { name: 'Vila', exact: true }).click();
      await page.locator(`[data-local="${local}"]`).click();
    }
    await page.locator('[data-acao="comprar"]').first().click();
    await expect(page.locator('.loja-balao')).toContainText('You need');
    piadas.push(await page.locator('.loja-balao').innerText());
    await expect(page.locator('.loja-cauda path')).toHaveAttribute('d', /^M .+ Q .+ Q .+ Z$/);
    const painel = (await page.locator('.loja-catalogo').boundingBox())!;
    const balao = (await page.locator('.loja-balao').boundingBox())!;
    expect(painel.x).toBeGreaterThan(1872 / 2);
    expect(balao.x + balao.width).toBeLessThan(painel.x);
    await info.attach(local, { body: await page.screenshot({ path: `artifacts/captures/lojas-dialogo/${local}.png` }), contentType: 'image/png' });
  }
  expect(new Set(piadas).size).toBe(4);
  const antes = await page.locator('.loja-cauda path').getAttribute('d');
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator('.loja-cauda path')).not.toHaveAttribute('d', antes!);
  const painel = (await page.locator('.loja-catalogo').boundingBox())!;
  const balao = (await page.locator('.loja-balao').boundingBox())!;
  expect(balao.x + balao.width).toBeLessThan(painel.x);
  await page.screenshot({ path: 'artifacts/captures/lojas-dialogo/escudaria-1280.png' });
});

test('saudação abre a boca com a voz, compra termina em sorriso e sair interrompe a fala', async ({ page }) => {
  test.setTimeout(40_000);
  await mkdir('artifacts/captures/lojas-vozes', { recursive: true });
  await page.setViewportSize({ width: 1872, height: 864 });
  await abrirLoja(page, 2000);
  await expect(page.locator('.loja-balao-texto')).toContainText('Morning, rider!');
  await expect.poll(() => page.locator('.loja-rosto img').evaluate((node) => (node as HTMLImageElement).naturalWidth)).toBe(1024);
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.audio.merchantVoice?.active)).toBe(true);
  await expect(page.locator('.loja-mercador')).toHaveAttribute('data-expressao', 'falando');
  await page.screenshot({ path: 'artifacts/captures/lojas-vozes/estabulo-falando.png' });
  await page.locator('[data-acao="comprar"][data-id="cavalo-01-1"]').click();
  await expect(page.locator('.loja-balao-texto')).toContainText('Baio do Escudeiro');
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.audio.merchantVoice?.active)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.audio.merchantVoice?.active), { timeout: 12000 }).toBe(false);
  await expect(page.locator('.loja-mercador')).toHaveAttribute('data-expressao', 'sorrindo');
  await page.screenshot({ path: 'artifacts/captures/lojas-vozes/estabulo-sorrindo.png' });
  await page.getByRole('button', { name: 'Ouvir o lojista novamente' }).click();
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.audio.merchantVoice?.active)).toBe(true);
  await page.getByRole('button', { name: 'Vila', exact: true }).click();
  await expect(page.locator('.loja-rosto')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.audio.merchantVoice?.active)).toBe(false);
  await page.getByLabel('Configurações de áudio').click();
  await expect(page.getByRole('slider', { name: 'Volume vozes', exact: true })).toBeVisible();
});

test('navegar pelos itens e categorias não dispara nem reinicia a voz', async ({ page }) => {
  await page.addInitScript(() => {
    const record = window as unknown as { merchantVoiceStarts: number };
    record.merchantVoiceStarts = 0;
    const original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<AudioBufferSourceNode['start']>) {
      if (!this.loop && this.buffer && this.buffer.duration > 1) record.merchantVoiceStarts += 1;
      original.apply(this, args);
    };
  });
  await abrirLoja(page, 1000);
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.audio.merchantVoice?.active)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.audio.merchantVoice?.active), { timeout: 10000 }).toBe(false);
  const count = () => page.evaluate(() => (window as unknown as { merchantVoiceStarts: number }).merchantVoiceStarts);
  expect(await count()).toBe(1);
  for (let i = 0; i < 4; i += 1) {
    await page.locator('[data-acao="provar"][data-id="cavalo-01-1"] .item-info').click();
    await page.locator('[data-acao="provar"][data-id="cavalo-baio"] .item-info').click();
  }
  await page.getByRole('button', { name: 'Próxima categoria', exact: true }).click();
  await page.getByRole('button', { name: 'Categoria anterior', exact: true }).click();
  expect(await count()).toBe(1);
  await expect(page.locator('.loja-mercador')).toHaveAttribute('data-expressao', 'neutro');
  await page.getByRole('button', { name: 'Vila', exact: true }).click();
  await page.locator('[data-local="estabulo"]').click();
  await expect(page.locator('.loja-balao-texto')).toContainText('Morning, rider!');
  expect(await count()).toBe(1);
  expect(await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.audio.merchantVoice?.active)).toBe(false);
});
