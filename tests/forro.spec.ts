import {expect,test} from '@playwright/test';

test('forro opaco fecha a gola e acompanha tronco e cabeça durante a queda',async({page})=>{
  test.setTimeout(60_000);await page.goto('/');await page.waitForFunction(()=>(window.__THREE_GAME_DIAGNOSTICS__?.frame??0)>10);
  const reports=await page.evaluate(async()=>{
    const path='/tests/forro-harness.ts';const h=await import(/* @vite-ignore */path) as typeof import('./forro-harness');
    const reports=[];
    for(const armadura of ['armadura-01-2','armadura-01-3','armadura-01-8'])for(const proporcao of [{altura:.92,largura:.85},{altura:1.08,largura:1.25}]){
      reports.push(await h.revisar(armadura,proporcao));
    }
    return reports;
  });
  for(const r of reports){
    expect(r.montado.every(n=>n>0),'pescoço preenchido entre elmo e peitoral').toBe(true);
    expect(r.caindo.every(n=>n>0),'gola preenchida na queda').toBe(true);
    expect(r.juntasMontado.every(j=>j.cobertura>0),'ombros, cotovelos e joelhos preenchidos').toBe(true);
    expect(r.juntasCaindo.every(j=>j.cobertura>0),'tecido acompanha as juntas durante a queda').toBe(true);
    expect(r.mistura).toBeGreaterThan(0);expect(r.moveu).toBeGreaterThan(.001);
    expect(r.finite).toBe(true);expect(r.originais).toBe(true);
    expect(r.materiais.every(m=>m.nome==='tecido_forro_cinza'&&m.opacity===1)).toBe(true);
  }
});
