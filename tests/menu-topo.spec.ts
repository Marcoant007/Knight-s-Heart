import { expect, test, type Page } from '@playwright/test';

async function abrir(page: Page) {
  await page.addInitScript(() => localStorage.setItem('justa-de-ferro/save-v1', JSON.stringify({
    versao: 3, personagem: { nome: 'Afonso', casa: 'Casa de Solmar', lema: '', brasao: { primaria: '#b3262e', secundaria: '#e8e1d0', padrao: 'cruz' }, aparencia: { altura: 1, largura: 1 } },
    moedas: 6909, possui: [], equipado: {}, liga: 3, posicao: 4, trofeus: [], vitorias: 12, derrotas: 3,
  })));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
}

test('voltar, recursos e áudio permanecem no topo ao rolar até o último elmo', async ({ page }, info) => {
  test.setTimeout(60_000);
  await abrir(page);
  const saved = await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'));
  await page.locator('[data-local="armaria"]').click();
  await page.locator('[data-acao="aba"][data-slot="elmo"]').click();
  const topo = page.locator('#menu-topo');
  const voltar = topo.getByRole('button', { name: 'Vila', exact: true });
  const antes = (await voltar.boundingBox())!;
  const scroll = await page.locator('.loja-catalogo').evaluate(el => { el.scrollTop = el.scrollHeight; return el.scrollTop; });
  expect(scroll).toBeGreaterThan(0);
  await expect(voltar).toBeInViewport();
  await expect(topo.locator('.moedas')).toHaveText(/6909/);
  await expect(topo.getByLabel('Configurações de áudio', { exact: true })).toBeInViewport();
  const depois = (await voltar.boundingBox())!;
  expect(depois.y).toBeCloseTo(antes.y, 0);
  expect((await page.locator('.loja-catalogo').boundingBox())!.y).toBeGreaterThan((await topo.boundingBox())!.y + (await topo.boundingBox())!.height);
  await info.attach('loja-rolada-menu-fixo', { body: await page.screenshot(), contentType: 'image/png' });
  await voltar.click();
  await expect(page.locator('.vila-topo')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'))).toBe(saved);
});

test('áudio fecha com Esc, ao navegar e ao entrar na justa; aberto não cobre o ritmo', async ({ page }, info) => {
  test.setTimeout(60_000);
  await abrir(page);
  const audio = page.locator('#audio-settings');
  const abrirAudio = page.getByLabel('Configurações de áudio', { exact: true });
  await abrirAudio.click();
  await page.getByRole('slider', { name: 'Volume música', exact: true }).fill('37');
  await page.keyboard.press('Escape');
  await expect(audio).not.toHaveAttribute('open', '');
  await expect(abrirAudio).toBeFocused();
  await abrirAudio.click();
  await page.getByRole('button', { name: 'Voltar ao título', exact: true }).click();
  await expect(audio).not.toHaveAttribute('open', '');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.locator('[data-local="armaria"]').click();
  await expect(audio).not.toHaveAttribute('open', '');
  await abrirAudio.click();
  await expect(page.getByRole('slider', { name: 'Volume música', exact: true })).toHaveValue('37');
  await info.attach('audio-pergaminho', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('heading', { name: 'Armaria', exact: true }).click();
  await expect(audio).not.toHaveAttribute('open', '');
  await abrirAudio.click();
  // No outside click: the actual game transition must close the open controls.
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('treino'));
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.estado === 'carga');
  await expect(audio).not.toHaveAttribute('open', '');
  await expect(page.locator('#menu-topo')).toBeHidden();
  await expect(page.locator('#hud #audio-settings')).toBeVisible();
  await abrirAudio.click();
  const panel = (await audio.locator('.audio-panel').boundingBox())!;
  for (const selector of ['[data-el="medidor"]', '[data-el="velocimetro"]']) {
    const gauge = (await page.locator(selector).boundingBox())!;
    expect(panel.y + panel.height).toBeLessThan(gauge.y);
  }
  await info.attach('luta-audio-sem-cobrir-medidor', { body: await page.screenshot(), contentType: 'image/png' });
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => {
    const panel = (await audio.locator('.audio-panel').boundingBox())!;
    const gauge = (await page.locator('[data-el="medidor"]').boundingBox())!;
    return panel.y + panel.height < gauge.y;
  }).toBe(true);
  await page.setViewportSize(viewport);
  await page.getByRole('button', { name: 'Fechar painel de áudio', exact: true }).click();
  await expect(audio).not.toHaveAttribute('open', '');
  await page.getByRole('button', { name: 'Sair da justa', exact: true }).click();
  await expect(page.locator('#menu-topo #audio-settings')).toBeVisible();
  await abrirAudio.click();
  await expect(page.getByRole('slider', { name: 'Volume música', exact: true })).toHaveValue('37');
});
