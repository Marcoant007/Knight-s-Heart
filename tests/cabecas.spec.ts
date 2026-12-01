import { expect, test } from '@playwright/test';
import { CABECAS, type CabecaId } from '../src/data/cabecas';

test('cabeças reais preenchem a abertura dos elmos, seguem a queda e preservam o cache ao sair', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  for (const id of Object.keys(CABECAS) as CabecaId[]) for (const aberto of [true, false]) {
    const resultado = await page.evaluate(async ({ id, aberto }) => {
      const caminho = '/tests/cabecas-harness.ts';
      const harness = await import(/* @vite-ignore */ caminho) as typeof import('./cabecas-harness');
      return harness.diagnosticar(id, aberto);
    }, { id, aberto });
    expect(resultado.texturas, `${id}: textura de pele carregada`).toBeGreaterThan(0);
    expect(resultado.raios.every((n) => n > 0), `${id}: rosto sólido dentro do elmo`).toBe(true);
    expect(resultado.distanciaSocket).toBeLessThan(1e-6);
    expect(resultado.geometriasDescartadas).toBe(resultado.proprias);
    expect(resultado.materiaisDescartados).toBe(resultado.materiais);
    expect(resultado.cacheDescartado).toBe(0);
  }
});

test('elmo de Escudeiro cobre o rosto e libera as peças extraídas ao trocar de cena', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  for (const id of ['masculino', 'feminino'] as CabecaId[]) {
    const resultado = await page.evaluate(async (id) => {
      const caminho = '/tests/cabecas-harness.ts';
      const harness = await import(/* @vite-ignore */ caminho) as typeof import('./cabecas-harness');
      return harness.diagnosticar(id, false, 'elmo-escudeiro');
    }, id);
    expect(resultado.metalNaFrente.every((n) => n > 0)).toBe(true);
    expect(resultado.geometriasDescartadas).toBe(resultado.proprias);
    expect(resultado.materiaisDescartados).toBe(resultado.materiais);
    expect(resultado.cacheDescartado).toBe(0);
  }
});
