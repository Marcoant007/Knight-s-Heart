import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ASSETS_ARENA } from '../src/data/arena';

test('arquivos reais da arena têm procedência e versões leves da torcida', () => {
  const manifest = JSON.parse(readFileSync('public/models/arena/manifest.json', 'utf8'));
  for (const file of Object.values(ASSETS_ARENA)) {
    const asset = manifest.assets.find((a: { file: string }) => a.file === file);
    expect(asset).toBeTruthy();
    const bytes = readFileSync(`public/${file}`);
    expect(bytes.length).toBe(asset.bytes);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(asset.sha256);
    expect(asset.attribution).toBeTruthy();
    expect(asset.license).toBeTruthy();
  }
  for (const id of ['camponesa-lod', 'plebeus-lod']) expect(manifest.assets.find((a: { id: string }) => a.id === id).triangles).toBeLessThan(2000);
});

test('torcida usa LOD e libera suas geometrias sem descartar os modelos compartilhados', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  const resultado = await page.evaluate(async () => {
    const path = '/tests/arena-harness.ts';
    const h = await import(/* @vite-ignore */ path) as typeof import('./arena-harness');
    return h.verificarArena();
  });
  expect(resultado.espectadores).toBeGreaterThan(500);
  expect(resultado.perto).toBe(0); expect(resultado.longe).toBe(1);
  expect(resultado.descartadas).toBe(resultado.proprias);
  expect(resultado.cacheDescartado).toBe(0);
});

test('a nova pista renderiza com torcida e mantém o volume de chamadas sob controle', async ({ page }, info) => {
  const erros: string[] = []; page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.cameraArena([3.2, 3.3, 46], [0, 2, -10]));
  await page.waitForTimeout(300);
  const diag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
  expect(diag.arena.espectadores).toBeGreaterThan(500);
  expect(diag.renderer.calls).toBeLessThan(180);
  expect(diag.renderer.triangles).toBeLessThan(1_300_000);
  expect(erros).toEqual([]);
  await info.attach('pista', { body: await page.screenshot(), contentType: 'image/png' });
});
