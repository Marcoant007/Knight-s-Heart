import {expect,test} from '@playwright/test';

test('elmos protegem o rosto masculino e feminino nas alturas permitidas',async({page})=>{
  test.setTimeout(180_000); await page.goto('/');await page.waitForFunction(()=>(window.__THREE_GAME_DIAGNOSTICS__?.frame??0)>10);
  const results=await page.evaluate(async()=>{
    const path='/tests/helmet-fit-harness.ts';const h=await import(/* @vite-ignore */path) as typeof import('./helmet-fit-harness');
    const reports=[];
    const ids=['elmo-capelo','elmo-cruzado',
      ...[3,5,6,7,8].map(i=>`elmo-01-${i}`),...Array.from({length:8},(_,i)=>`elmo-16-${i+1}`)];
    for(const face of ['masculino','feminino'] as const)for(const altura of [.92,1.08])for(const id of ids){
      const {image,...r}=await h.conferir(id,face,altura,1.25);void image;reports.push(r);
    }
    return reports;
  });
  for(const r of results){
    expect(r.triangleCount,`${r.id}: metal presente`).toBeGreaterThan(700);
    expect(r.coverage.every(c=>c.covered),`${r.id}, ${r.face}, altura ${r.altura}: rosto atrás da proteção`).toBe(true);
    expect(r.headBounds.every(Number.isFinite)).toBe(true);
  }
});
