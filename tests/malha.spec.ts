import {expect,test} from '@playwright/test';
import fs from 'node:fs';
import crypto from 'node:crypto';

test('camalha mistura cabeça e tronco sem deformar os originais nem descartar o cache',async({page})=>{
  test.setTimeout(90_000);await page.goto('/');await page.waitForFunction(()=>(window.__THREE_GAME_DIAGNOSTICS__?.frame??0)>10);
  for(const corpo of ['vagabundo','noxariel','salvador','korvaden','varkhen','talos']){
    const r=await page.evaluate(async corpo=>{
      const path='/tests/malha-harness.ts',h=await import(/* @vite-ignore */path) as typeof import('./malha-harness');return h.revisar(corpo);
    },corpo);
    expect(r.triangles).toBeGreaterThan(2600);expect(r.triangles).toBeLessThan(3500);
    expect(r.blended).toBeGreaterThan(0);expect(r.head).toBeGreaterThan(0);expect(r.torso).toBeGreaterThan(0);
    expect(r.headMotion).toBeGreaterThan(.001);expect(r.torsoMotion).toBeLessThan(1e-6);
    expect(r.pbr&&r.texturesShared&&r.opaque&&r.finite&&r.cacheIntacto).toBe(true);
    expect(r.spaces).toEqual(['srgb','']);
    expect(r.ownDisposed).toBe(r.owned);expect(r.cacheDisposed).toBe(0);
    if(corpo==='vagabundo'){
      expect(r.centro,'elmo original ao redor da cabeça interna').not.toBeNull();
      expect(Math.abs(r.centro![0]),'sem segunda cabeça deslocada lateralmente').toBeLessThan(.025);
    }
  }
});

test('assets preparados preservam triângulos, procedência e integridade',()=>{
  const manifest=JSON.parse(fs.readFileSync('public/models/malha/manifest.json','utf8'));
  expect(manifest.assets.map((a:{triangles:number})=>a.triangles)).toEqual([798,4688,196464]);
  for(const asset of manifest.assets){
    expect(asset.source.license).toContain('CC-BY-4.0');expect(asset.source.license).not.toMatch(/-NC|-ND/);
    expect(crypto.createHash('sha256').update(fs.readFileSync(`public/${asset.file}`)).digest('hex')).toBe(asset.sha256);
  }
});
