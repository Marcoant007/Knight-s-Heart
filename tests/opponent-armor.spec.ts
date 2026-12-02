import {expect,test} from '@playwright/test';

test('adversários preservam a armadura original sem segunda cabeça ou corpo interno concorrente',async({page})=>{
  test.setTimeout(60_000);await page.goto('/');await page.waitForFunction(()=>(window.__THREE_GAME_DIAGNOSTICS__?.frame??0)>10);
  for(const corpo of ['vagabundo','salvador','korvaden','varkhen','talos']){
    const r=await page.evaluate(async corpo=>{const path='/tests/opponent-armor-harness.ts',h=await import(/* @vite-ignore */path) as typeof import('./opponent-armor-harness');return h.revisar(corpo);},corpo);
    expect(r.hasAnatomy,`${corpo}: nenhuma cabeça ou corpo humano acrescentado`).toBe(false);
    expect(r.shells).toBeGreaterThan(0);expect(r.lining).toBeGreaterThan(0);
    expect(r.mapsPreserved&&r.interiorsDark&&r.finite).toBe(true);
    expect(r.disposed).toBe(r.owned);expect(r.cacheDisposed).toBe(0);
  }
});
