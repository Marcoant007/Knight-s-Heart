import { expect, test } from '@playwright/test';
import { ITENS } from '../src/data/equipamentos';
import { ARMADURAS } from '../src/data/armaduras';

test('as graduações usam as famílias calibradas e liberam recursos ao sair', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  for (let forma = 0; forma < ARMADURAS.length; forma++) {
    const it = ITENS.find((i) => i.slot === 'armadura' && i.modelo.tipo === 'placeholder' && i.modelo.formaArmadura === forma)!;
    expect(it).toBeTruthy();
    const resultado = await page.evaluate(async (armadura) => {
      const caminho = '/tests/cabecas-harness.ts';
      const harness = await import(/* @vite-ignore */ caminho) as typeof import('./cabecas-harness');
      return harness.diagnosticar('feminino', true, 'elmo-01-1', armadura);
    }, it.id);
    expect(resultado.construcao).toBe(`construcao_armadura_${forma}`);
    expect(resultado.corpoHumano).toBe(true);
    expect(resultado.pesosHumanosOriginais).toBe(true);
    expect(resultado.capsulas).toBe(0);
    expect(resultado.raios.every((n) => n > 0)).toBe(true);
    expect(resultado.distanciaSocket).toBeLessThan(1e-6);
    expect(resultado.geometriasDescartadas).toBe(resultado.proprias);
    expect(resultado.materiaisDescartados).toBe(resultado.materiais);
    expect(resultado.cacheDescartado).toBe(0);
  }
});

test('cartões de armadura mantêm nome, prévia e compra dentro do catálogo', async ({ page }, info) => {
  await page.setViewportSize({ width: 1350, height: 750 });
  await page.addInitScript(() => localStorage.setItem('justa-de-ferro/save-v1', JSON.stringify({
    versao: 3, moedas: 5000, possui: [], equipado: {}, liga: 0, posicao: 0, trofeus: [], vitorias: 0, derrotas: 0,
    personagem: { nome: 'Teste', casa: 'Casa de Valdoria', lema: '', brasao: { primaria: '#b3262e', secundaria: '#e8e1d0', padrao: 'cruz' }, aparencia: { altura: 1, largura: 1, cabeca: 'masculino' } },
  })));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.locator('[data-local="armaria"]').click();
  await page.locator('[data-acao="aba"][data-slot="armadura"]').click();
  await page.locator('[data-acao="provar"][data-id="armadura-01-1"] .item-info').click();
  const card = page.locator('[data-acao="provar"][data-id="armadura-01-1"]');
  await expect(card.locator('.tag-provando')).toBeVisible();
  await expect.poll(() => card.locator('img[data-retrato]').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  const texto = (await card.locator('.item-info').boundingBox())!;
  const compra = (await card.locator('[data-acao="comprar"]').boundingBox())!;
  expect(texto.x + texto.width).toBeLessThanOrEqual(compra.x);
  const painel = await page.locator('.loja-catalogo').evaluate((el) => ({ largura: el.clientWidth, conteudo: el.scrollWidth }));
  expect(painel.conteudo).toBeLessThanOrEqual(painel.largura + 1);
  await info.attach('armaria-revisada', { body: await page.screenshot(), contentType: 'image/png' });
});
