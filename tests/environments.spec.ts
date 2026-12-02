import { expect, test, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { ambienteDaLiga, ARENA_THEMES, ARENA_PROFILES, residenciaDaLiga } from '../src/data/ambientes';
import { assetsDoAmbiente } from '../src/data/arena';
import { AMBIENCE, sceneCues } from '../src/audio/catalog';

async function abrir(page: Page, league = 0) {
  await page.addInitScript(liga => localStorage.setItem('justa-de-ferro/save-v1', JSON.stringify({
    versao: 3, personagem: { nome: 'Afonso', casa: 'Casa de Solmar', lema: '', brasao: { primaria: '#882c39', secundaria: '#dbbb6c', padrao: 'chefe', figura: 'coroa' }, aparencia: { altura: 1, largura: 1 } },
    moedas: 12345, possui: [], equipado: {}, liga, posicao: 0, trofeus: Array.from({length: liga}, (_,liga) => ({liga,data:'2026-11-15'})), vitorias: 80, derrotas: 3,
  })), league);
  await page.goto('/'); await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
}

test('80 ligas têm tema e residência definidos sem alterar a progressão', () => {
  const seen = new Set();
  for (let i = 0; i < 80; i++) {
    const profile = ambienteDaLiga(i); seen.add(profile.id);
    expect(ARENA_THEMES[Math.floor(i / 10)]).toBe(profile.id);
    expect(sceneCues(profile.audio)).toContain(AMBIENCE[profile.audio]);
    expect(sceneCues(profile.audio)).toContain('hoof');
    for (const path of assetsDoAmbiente(profile)) expect(existsSync(`public/${path}`), path).toBe(true);
  }
  expect(seen.size).toBe(8);
  expect(assetsDoAmbiente(ARENA_PROFILES.RURAL)).not.toContain('models/arena/rei.glb');
  expect(assetsDoAmbiente(ARENA_PROFILES.ROYAL)).toContain('models/arena/rei.glb');
  expect([0,5,20,35,55,75].map(l => residenciaDaLiga(l).nivel)).toEqual([0,1,2,3,4,5]);
});

test('instanciação preserva posições em um cenário deslocado e descarte é único', async ({ page }) => {
  await abrir(page);
  const result = await page.evaluate(async () => {
    const path = '/tests/environments-harness.ts'; const h = await import(/* @vite-ignore */ path) as typeof import('./environments-harness');
    return h.conferirBatchesDeslocados();
  });
  expect(result.difference).toBeLessThan(0.0001); expect(result.batches).toBeGreaterThan(0);
  expect(result.disposed).toBe(result.geometry);
  expect(result.sharedDisposed).toBe(0);
});

test('oito mundos são 3D e deixam a área de combate plana; coliseu tem três níveis', async ({ page }) => {
  test.setTimeout(90_000); await abrir(page);
  const results = await page.evaluate(async () => {
    const path = '/tests/environments-harness.ts'; const h = await import(/* @vite-ignore */ path) as typeof import('./environments-harness');
    return h.conferirTemas();
  });
  for (const result of results) {
    expect(result.invalid, result.theme).toBe(0); expect(result.instances).toBeGreaterThan(10);
    expect(result.protectedHeights).toEqual(Array(9).fill(0));
    expect(result.bounds[0]).toBeGreaterThan(380); expect(result.bounds[2]).toBeGreaterThan(380);
  }
  const rural = results.find(r => r.theme === 'RURAL')!, royal = results.find(r => r.theme === 'ROYAL')!;
  expect(rural.modules.moinho).toBe(1); expect(rural.modules.casa_enxaimel).toBeGreaterThan(1);
  expect(royal.modules.portao_medieval).toBe(2); expect(royal.modules.muralha).toBeGreaterThan(4);
  expect(royal.stats.espectadores).toBeGreaterThan(rural.stats.espectadores);
  expect(results.find(r => r.theme === 'COLOSSEUM')!.tiers).toBe(3);
});

test('trocas RURAL/ROYAL liberam os recursos exclusivos e mantêm o save', async ({ page }) => {
  test.setTimeout(60_000); const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await abrir(page);
  const before = await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'));
  const measure = async (theme: 'ROYAL' | 'RURAL') => {
    await page.evaluate(async t => { await window.__THREE_GAME_TEST_HOOKS__!.ambienteArena(t); window.__THREE_GAME_TEST_HOOKS__!.cameraArena([3.2,3.3,46],[0,2,-10]); }, theme);
    await page.waitForTimeout(150); return page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
  };
  await measure('ROYAL'); const first = await measure('RURAL');
  await measure('ROYAL'); const second = await measure('RURAL');
  expect(second.renderer.geometries).toBeLessThanOrEqual(first.renderer.geometries + 2);
  expect(second.renderer.textures).toBeLessThanOrEqual(first.renderer.textures + 2);
  expect(second.arena.tema).toBe('RURAL');
  expect(await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'))).toBe(before); expect(errors).toEqual([]);
});

test('residência expõe 80 GLBs físicos e permite selecionar uma peça no mundo', async ({ page }, info) => {
  test.setTimeout(60_000); await abrir(page,80);
  const before = await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'));
  await page.getByRole('button',{name:'Continuar',exact:true}).click();
  await expect(page.locator('[data-local="arena"]')).toHaveAttribute('aria-label','Coliseu das Lendas');
  await expect(page.locator('[data-local="solar"]')).toHaveAttribute('aria-label','Castelo lendário');
  await page.locator('[data-local="solar"]').click();
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__?.residencia?.expostos)).toBe(80);
  expect(await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.renderer.triangles)).toBeGreaterThan(150000);
  const target = await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.alvosResidencia().find(t => t.liga === 79)!);
  expect(target.visivel).toBe(true);
  await page.mouse.click(target.x,target.y);
  // o troféu clicado vem para o centro da tela; a placa conta quem foi vencido
  await expect(page.locator('.placa-trofeu')).toContainText('Troféu da Liga das Lendas V');
  await expect(page.locator('.placa-trofeu')).toContainText('The Black Knight of No House');
  await info.attach('castelo-com-trofeus', { body: await page.screenshot(), contentType:'image/png' });
  await page.locator('.residencia-topo [data-acao="vila"]').click();
  await expect(page.locator('.vila-topo')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__?.residencia)).toBe(null);
  expect(await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'))).toBe(before);
});

test('sair da residência e trocar de partida rapidamente respeita o último pedido', async ({ page }) => {
  test.setTimeout(60_000); await abrir(page,5);
  await page.getByRole('button',{name:'Continuar',exact:true}).click();
  await page.locator('[data-local="solar"]').click();
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__?.residencia?.expostos)).toBe(5);
  await page.evaluate(async () => {
    const h = window.__THREE_GAME_TEST_HOOKS__!;
    const first = h.setState('liga:50:0'); const last = h.setState('treino');
    await Promise.all([first,last]);
  });
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__?.modo)).toBe('treino');
  expect(await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__?.arena.tema)).toBe('RURAL');
});
