import { expect, test } from '@playwright/test';
import { FORMAS } from '../src/data/catalogo';
import { ITENS } from '../src/data/equipamentos';

test('todos os formatos de elmo mantêm a anatomia e cabem na cabeça em ambos os portes', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/ferramentas/visualizar.html');
  const ids = FORMAS.elmo.map(f => ITENS.find(i => i.slot === 'elmo' && i.modelo.tipo === 'glb' && i.modelo.caminho === f.glb?.caminho)!.id);
  ids.push(...ITENS.filter(i => i.slot === 'elmo' && i.categoria === undefined).map(i => i.id));
  const results = await page.evaluate(async ids => {
    const path = '/tests/equipment-review-harness.ts';
    const { revisar } = await import(/* @vite-ignore */ path) as typeof import('./equipment-review-harness');
    const results = [];
    for (const face of ['masculino', 'feminino'] as const) for (const [altura, largura] of [[.92, .85], [1.08, 1.25]]) for (const elmo of ids) {
      results.push(await revisar({ elmo, face, altura, largura, fotos: false }));
    }
    return results;
  }, ids);
  for (const r of results) {
    const label = `${r.elmo}, ${r.face}, ${r.altura}`;
    expect(r.humanHead && r.humanBody, `${label}: pessoa inteira sob o equipamento`).toBe(true);
    expect(r.head.size[0], label).toBeGreaterThan(.12);
    expect(r.head.size[0], label).toBeLessThan(.18);
    expect(r.helmet.size[0], label).toBeLessThan(.37); // Inclui as asas laterais.
    expect(r.helmet.size[1], label).toBeLessThan(.53); // Inclui a pluma.
    expect(r.containment.every(p => p.covered), `${label}: crânio dentro do casco (${JSON.stringify(r.containment)})`).toBe(true);
    if (r.elmo === 'elmo-16-8') {
      expect(r.liningCoverage.every(p => p.covered), `${label}: metal cobre também a coifa nas têmporas e nuca ${JSON.stringify(r.liningCoverage)}`).toBe(true);
    }
    expect(r.headDistance, label).toBeLessThan(1e-6);
  }
});

test('armaduras novas preservam o peitoral à frente do corpo e a cabeça na queda', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/ferramentas/visualizar.html');
  const results = await page.evaluate(async () => {
    const path = '/tests/equipment-review-harness.ts';
    const { revisar } = await import(/* @vite-ignore */ path) as typeof import('./equipment-review-harness');
    const results = [];
    for (const armadura of ['armadura-01-1', 'armadura-01-3', 'armadura-01-5']) for (const [altura, largura] of [[.92, .85], [1.08, 1.25]]) {
      results.push(await revisar({ armadura, elmo: 'elmo-01-8', altura, largura, fotos: false, queda: true }));
    }
    return results;
  });
  for (const r of results) {
    expect(r.humanHead && r.humanBody, r.corpo).toBe(true);
    expect(r.chest.every(p => p.covered), `${r.corpo}: peitoral sobre o corpo ${JSON.stringify(r.chest)}`).toBe(true);
    expect(r.headDistance, `${r.corpo}: cabeça acompanha a queda`).toBeLessThan(1e-6);
  }
});
