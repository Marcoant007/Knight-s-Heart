import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { associarTrofeus, type ManifestoTrofeus } from '../src/data/trofeus';

const root = 'public/models/trofeus';
const manifest = JSON.parse(readFileSync(`${root}/manifest.json`, 'utf8')) as ManifestoTrofeus;
const provenance = JSON.parse(readFileSync(`${root}/provenance.json`, 'utf8')) as {
  assets: { index: number; leagueIndex: number; file: string; bytes: number; sha256: string }[];
};
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

test('manifesto associa 1–80 às ligas 0–79 e os 80 GLBs são cópias integrais', () => {
  const ligas = associarTrofeus({ trophies: [...manifest.trophies].reverse() });
  expect(ligas.size).toBe(80);
  // Imported source hashes remain versioned; the raw pack is not required in a clean checkout.
  expect(provenance.assets).toHaveLength(80);
  const originais = new Map(provenance.assets.map(asset => [asset.leagueIndex, asset]));
  for (let liga = 0; liga < 80; liga++) {
    const modelo = ligas.get(liga)!;
    expect(modelo.index).toBe(liga + 1);
    const original = originais.get(liga)!;
    expect(original.index).toBe(modelo.index); expect(original.file).toBe(modelo.file);
    const published = readFileSync(`${root}/${modelo.file}`);
    expect(published.length).toBe(modelo.bytes); expect(published.length).toBe(original.bytes);
    expect(hash(published)).toBe(original.sha256);
  }
  expect(() => associarTrofeus({ trophies: manifest.trophies.slice(1) })).toThrow();
  expect(() => associarTrofeus({ trophies: manifest.trophies.map((t, i) => i === 79 ? manifest.trophies[0] : t) })).toThrow();
});

async function iniciar(page: Page, conquistados = [0, 1, 2, 3, 4]) {
  await page.addInitScript(trophies => {
    localStorage.setItem('justa-de-ferro/save-v1', JSON.stringify({
      versao: 3, personagem: { nome: 'Afonso', casa: 'Casa de Solmar', lema: '', brasao: { primaria: '#2f5d8a', secundaria: '#e8c547', padrao: 'partido' }, aparencia: { altura: 1, largura: 1 } },
      moedas: 12345, possui: [], equipado: {}, liga: trophies.length, posicao: 0,
      trofeus: trophies.map(liga => ({ liga, data: '2026-11-15' })), vitorias: 640, derrotas: 11,
    }));
  }, conquistados);
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.hideDebugUi(true));
}

test('GLTFLoader mantém a geometria e o cache; só o metal ganha o acabamento da liga', async ({ page }) => {
  await iniciar(page);
  const results = await page.evaluate(async () => {
    const path = '/tests/trofeus-harness.ts';
    const h = await import(/* @vite-ignore */ path) as typeof import('./trofeus-harness');
    const result = [];
    for (const liga of [0, 4, 25, 29, 74, 79]) result.push(await h.conferirModelo(liga));
    return result;
  });
  for (const result of results) {
    expect(result.triangles).toBe(manifest.trophies[result.index - 1].triangles);
    expect(result.height).toBeCloseTo(1, 4); expect(result.minY).toBeCloseTo(0, 4);
    expect(result.originalGeometry).toBe(true); expect(result.originalMaterials).toBe(true);
    expect(result.sharedCache).toBe(true); expect(result.sharedFinish).toBe(true); expect(result.disposed).toBe(0);
  }
});

test('coleção preserva conquistas e progresso; seleção gira em um canvas reutilizado', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const requests: string[] = [];
  page.on('request', r => { if (/\/models\/trofeus\//.test(r.url())) requests.push(r.url()); });
  await iniciar(page);
  expect(requests).toHaveLength(0); // The pack does not delay the game's initial load.
  const before = await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'));
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.locator('[data-local="solar"]').click();
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__?.residencia?.expostos)).toBe(5);
  await page.getByRole('button', { name: 'Ver coleção de 80 troféus' }).click();
  await expect(page.locator('.salao-trofeu')).toHaveCount(80);
  await expect(page.locator('.salao-trofeu.ganho')).toHaveCount(5);
  await expect(page.locator('.salao-trofeu:disabled')).toHaveCount(75);
  await expect(page.locator('img[data-trofeu="0"]')).toHaveClass(/pronto/);
  const loaded = () => requests.filter(url => url.endsWith('.glb'));
  expect(loaded().length).toBeLessThan(80);
  await page.locator('[data-acao="abrir-trofeu"][data-i="0"]').click();
  const palco = page.locator('[data-palco-trofeu]');
  await expect(palco).toHaveAttribute('data-estado', 'pronto');
  await expect(palco).toHaveAttribute('data-modelo-trofeu', '1');
  await expect(page.locator('.trofeu-detalhe')).toContainText('15/11/2026');
  const canvas = page.locator('canvas.trofeu-3d');
  const original = await canvas.elementHandle();
  const photo = await canvas.screenshot();
  await page.waitForTimeout(350);
  expect((await canvas.screenshot()).equals(photo)).toBe(false);
  const bounds = (await canvas.boundingBox())!;
  await page.mouse.move(bounds.x + bounds.width * 0.4, bounds.y + bounds.height * 0.5);
  await page.mouse.down(); await page.mouse.move(bounds.x + bounds.width * 0.75, bounds.y + bounds.height * 0.55, { steps: 10 }); await page.mouse.up();
  await page.locator('[data-acao="abrir-trofeu"][data-i="4"]').click();
  await expect(palco).toHaveAttribute('data-modelo-trofeu', '5');
  expect(await canvas.evaluate((element, previous) => element === previous, original)).toBe(true);
  await info.attach('colecao-glb', { body: await page.screenshot(), contentType: 'image/png' });
  await page.locator('[data-acao="fechar-trofeu"]').click();
  await expect(canvas).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'))).toBe(before);
  expect(errors).toEqual([]);
});

test('seleção rápida ignora cargas antigas e fechar impede a reabertura', async ({ page }) => {
  await iniciar(page);
  const result = await page.evaluate(async () => {
    const path = '/tests/trofeus-harness.ts';
    const h = await import(/* @vite-ignore */ path) as typeof import('./trofeus-harness');
    return h.conferirTrocaRapida();
  });
  expect(result).toEqual({ selected: '80', reused: true, stopped: true });
});

test('falha temporária de um GLB exibe erro e permite abrir novamente', async ({ page }) => {
  await iniciar(page);
  let attempts = 0;
  await page.route(`**/models/trofeus/${manifest.trophies[69].file}`, async route => {
    if (attempts++ === 0) await route.fulfill({ status: 503, body: 'Temporary failure' });
    else await route.continue();
  });
  const result = await page.evaluate(async () => {
    const path = '/src/assets/Trofeus.ts';
    const t = await import(/* @vite-ignore */ path) as typeof import('../src/assets/Trofeus');
    const container = document.createElement('div'); container.style.cssText = 'width:300px;height:220px'; document.body.appendChild(container);
    await t.mostrarTrofeuGirando(container, 69); const failed = container.dataset.estado;
    await t.mostrarTrofeuGirando(container, 69); const recovered = container.dataset.estado;
    t.pararTrofeuGirando(); container.remove();
    return { failed, recovered };
  });
  expect(result).toEqual({ failed: 'erro', recovered: 'pronto' });
  expect(attempts).toBe(2);
});
