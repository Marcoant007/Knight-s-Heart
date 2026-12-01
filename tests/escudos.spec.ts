import { expect, test } from '@playwright/test';

test('manopla fica atrás dos escudos, com diferentes portes e durante a queda', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  for (const [altura, largura, forma] of [[0.92, 0.85, 0], [1, 1, 4], [1.08, 1.25, 9]]) {
    const r = await page.evaluate(async ({ altura, largura, forma }) => {
      const path = '/tests/escudos-harness.ts';
      const { verificar } = await import(/* @vite-ignore */ path) as typeof import('./escudos-harness');
      return verificar(altura, largura, forma);
    }, { altura, largura, forma });
    expect(Number.isFinite(r.parado)).toBe(true);
    expect(r.parado).toBeLessThan(0);
    expect(r.queda).toBeLessThan(0);
    expect(r.correias).toBe(2);
  }
});
