import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ASSETS_ARENA } from '../src/data/arena';

test('arquivos reais da arena têm procedência e a torcida mantém textura e detalhe', () => {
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
  for (const id of ['camponesa', 'plebeus']) {
    const asset = manifest.assets.find((a: { id: string }) => a.id === id);
    expect(asset.preparation.algorithm).toBe('simplifyWithAttributes');
    expect(asset.preparation.measuredError).toBeLessThanOrEqual(0.001);
    expect(asset.preparation.textures).toBe('lossless, original resolution');
    const bytes = readFileSync(`public/${asset.file}`);
    const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'));
    for (const mesh of gltf.meshes) for (const primitive of mesh.primitives) {
      expect(primitive.attributes.TEXCOORD_0).toBeDefined();
      expect(primitive.attributes.NORMAL).toBeDefined();
    }
  }
});

test('torcida não troca de malha nem descarta assentos visíveis ao percorrer a pista', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  const resultado = await page.evaluate(async () => {
    const path = '/tests/arena-harness.ts';
    const h = await import(/* @vite-ignore */ path) as typeof import('./arena-harness');
    return h.verificarArena();
  });
  expect(resultado.espectadores).toBeGreaterThan(400);
  expect(resultado.lods).toBe(0);
  expect(resultado.limitesInvalidos).toBe(0);
  expect(resultado.visiveisDescartados).toBe(0);
  expect(resultado.semUv).toBe(0);
  // Both civilian geometries and materials are reused by all 27 stand sections.
  expect(resultado.proprias).toBe(2); expect(resultado.materiais).toBe(2);
  expect(resultado.lotes).toBe(54);
  expect(resultado.descartadas).toBe(resultado.proprias);
  expect(resultado.cacheDescartado).toBe(0);
});

test('a nova pista renderiza com torcida e mantém o volume de chamadas sob controle', async ({ page }, info) => {
  const erros: string[] = []; page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.ambienteArena('ROYAL'));
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.cameraArena([3.2, 3.3, 46], [0, 2, -10]));
  await page.waitForTimeout(300);
  const diag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
  expect(diag.arena.espectadores).toBeGreaterThan(400);
  expect(diag.renderer.calls).toBeLessThan(400);
  // Retaining the reviewed detailed models costs more triangles than the old LOD.
  expect(diag.renderer.triangles).toBeLessThan(36_000_000);
  expect(erros).toEqual([]);
  await info.attach('pista', { body: await page.screenshot(), contentType: 'image/png' });
});

test('percorrer a arena não carrega novos modelos ou níveis de detalhe', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 20);
  // Warm the same views once; subsequent movement must reuse resident GPU resources.
  const percorrer = () => page.evaluate(async () => {
    const amostras = [];
    for (const direcao of [-1, 1]) for (let z = -45; z <= 45; z += 3) {
      window.__THREE_GAME_TEST_HOOKS__!.cameraArena([2, 3, z], [0, 2, z + direcao * 15]);
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      amostras.push(window.__THREE_GAME_DIAGNOSTICS__!.arena.espectadores);
    }
    return amostras;
  });
  await percorrer();
  const carregados: string[] = [];
  page.on('request', r => { if (/\/models\/arena\/.*\.glb/.test(r.url())) carregados.push(r.url()); });
  expect(new Set(await percorrer()).size).toBe(1);
  expect(carregados).toEqual([]);
});
