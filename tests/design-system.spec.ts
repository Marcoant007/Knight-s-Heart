import { expect, test, type Page } from '@playwright/test';

async function abrir(page: Page) {
  await page.addInitScript(() => localStorage.setItem('justa-de-ferro/save-v1', JSON.stringify({
    versao:3,personagem:{nome:'Afonso',casa:'Casa de Solmar',lema:'Honra',brasao:{primaria:'#a82235',secundaria:'#efe4c5',padrao:'partido',figura:'cruz'},aparencia:{altura:1,largura:1}},
    moedas:6909,possui:[],equipado:{},liga:3,posicao:4,trofeus:[0,1,2].map(liga=>({liga,data:'2026-11-15'})),vitorias:28,derrotas:5,
  })));
  await page.goto('/'); await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
}

test('menu e bandeirolas navegam pelo teclado, mantêm limites e não mudam o save', async ({ page }) => {
  const errors: string[]=[]; page.on('pageerror',e=>errors.push(e.message)); await abrir(page);
  const saved=await page.evaluate(()=>localStorage.getItem('justa-de-ferro/save-v1'));
  await page.getByRole('button',{name:'Novo cavaleiro',exact:true}).click();
  await expect(page.getByRole('button',{name:'Sim, começar do zero'})).toBeVisible();
  await page.getByRole('button',{name:'Cancelar',exact:true}).click();
  await page.getByRole('button',{name:'Continuar',exact:true}).click();
  await page.locator('[data-local="arena"]').click();
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow','4');
  const next=page.getByRole('button',{name:'Próxima liga',exact:true}); await next.focus(); await page.keyboard.press('Enter');
  await expect(page.locator('[data-acao="prejusta"]')).toHaveCount(0);
  const prev=page.getByRole('button',{name:'Liga anterior',exact:true});
  for(let i=0;i<4;i++) await prev.click();
  await expect(prev).toBeDisabled();
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await expect(page.locator('.vila-topo')).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('justa-de-ferro/save-v1'))).toBe(saved); expect(errors).toEqual([]);
});

for (const state of ['vitoria','derrota','campeao'] as const) {
  test(`tela de ${state} preserva dados e ações após a troca de componentes`, async ({ page },info) => {
    await abrir(page); const saved=await page.evaluate(()=>localStorage.getItem('justa-de-ferro/save-v1'));
    await page.evaluate(async tipo=>{ const path='/tests/design-system-harness.ts'; const h=await import(/* @vite-ignore */path) as typeof import('./design-system-harness'); h.mostrarResultado(tipo); },state);
    await expect(page.locator('.resultado .placar-final')).toHaveText(state==='derrota'?'1 × 3':'3 × 1');
    if(state==='campeao') await expect(page.locator('[data-palco-trofeu]')).toHaveAttribute('data-estado','pronto');
    await info.attach(state,{body:await page.screenshot(),contentType:'image/png'});
    if(state==='campeao') {
      await page.getByRole('button',{name:'Voltar à vila',exact:true}).click();
      await expect(page.locator('.vila-topo')).toBeVisible();
    }
    await page.getByRole('button',{name:state==='campeao'?'Voltar ao título':'Menu',exact:true}).click();
    await expect(page.getByRole('button',{name:'Continuar',exact:true})).toBeVisible();
    expect(await page.evaluate(()=>localStorage.getItem('justa-de-ferro/save-v1'))).toBe(saved);
  });
}
