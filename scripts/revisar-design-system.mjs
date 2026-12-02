// Actual game screens, original dynamic state and isolated localStorage.
import { chromium, expect } from '@playwright/test';
import fs from 'node:fs';

const folder = process.argv[2] ?? 'artifacts/captures/design-system';
fs.mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const report = [];
const screens = [];
const fixture = liga => ({ versao:3, personagem:{nome:'Afonso',casa:'Casa de Solmar',lema:'Honra e coragem',brasao:{primaria:'#a82235',secundaria:'#efe4c5',padrao:'partido',figura:'cruz',corFigura:'#efe4c5'},aparencia:{altura:1,largura:1}}, moedas:6909,possui:[],equipado:{},liga,posicao:liga===3?4:0,trofeus:Array.from({length:liga},(_,liga)=>({liga,data:'2026-11-15'})),vitorias:28,derrotas:5 });
try {
  for (const league of [3,80]) {
    const page = await browser.newPage({viewport:{width:1600,height:900}}), errors=[], forbidden=[];
    // A concurrent editor must not reload a scene halfway through a screenshot.
    await page.routeWebSocket('**', ws => ws.close());
    page.on('pageerror', e => errors.push(e.message));
    page.on('request',r=>{if(/preview\.png|demo-village\.webp/.test(r.url()))forbidden.push(r.url());});
    await page.addInitScript(data => localStorage.setItem('justa-de-ferro/save-v1', JSON.stringify(data)), fixture(league));
    await page.goto('http://127.0.0.1:5188/');
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.hideDebugUi(true));
    const saved = await page.evaluate(() => localStorage.getItem('justa-de-ferro/save-v1'));
    const photo = async name => {
      await page.mouse.move(1595,895); await page.waitForTimeout(350);
      const timing=await page.evaluate(()=>new Promise(resolve=>{
        const samples=[];let before=performance.now();
        const frame=now=>{samples.push(now-before);before=now;if(samples.length<90)requestAnimationFrame(frame);else{const sorted=[...samples].sort((a,b)=>a-b);resolve({fps:1000/(samples.reduce((a,b)=>a+b,0)/samples.length),p95:sorted[Math.floor(sorted.length*.95)]});}};
        requestAnimationFrame(frame);
      }));
      await page.screenshot({path:`${folder}/${name}.png`});
      screens.push({name,timing,renderer:await page.evaluate(()=>window.__THREE_GAME_DIAGNOSTICS__.renderer)});
    };
    if (league===3) {
      await photo('menu');
      await page.getByRole('button',{name:'Novo cavaleiro',exact:true}).click();
      await expect(page.getByRole('button',{name:'Sim, começar do zero'})).toBeVisible(); await photo('confirmacao');
      await page.getByRole('button',{name:'Cancelar',exact:true}).click();
    }
    await page.getByRole('button',{name:'Continuar',exact:true}).click();
    if (league===3) {
      await page.waitForTimeout(1000); await photo('vila');
      await page.locator('[data-local="arena"] .placa').click();
      await photo('ligas');
      await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow','4');
      await page.locator('[data-acao="prejusta"][data-p="4"]').click(); await photo('pre-justa');
      await page.getByRole('button',{name:'Voltar',exact:true}).click();
      await page.getByRole('button',{name:'Próxima liga',exact:true}).click(); await photo('liga-futura');
      await expect(page.locator('[data-acao="prejusta"]')).toHaveCount(0);
      await page.getByRole('button',{name:'Voltar',exact:true}).click();
      for(const shop of ['estabulo','armaria','ferraria','escudaria']) {
        await page.locator(`[data-local="${shop}"] .placa`).click();
        await expect(page.locator('.loja-catalogo')).toBeVisible(); await page.waitForTimeout(700); await photo(shop);
        await page.getByRole('button',{name:'Vila',exact:true}).click();
      }
    }
    await page.locator('[data-local="solar"] .placa').click();
    await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__?.residencia?.expostos)).toBe(league);
    await photo(`residencia-${league}`);
    const target = await page.evaluate(liga=>window.__THREE_GAME_TEST_HOOKS__.alvosResidencia().find(t=>t.liga===liga),league-1);
    expect(target.visivel).toBe(true); await page.mouse.click(target.x,target.y-10);
    await expect(page.locator('[data-selecionar-trofeu]')).toHaveValue(String(league-1));
    await expect(page.locator('[data-acao="fechar-trofeu"]')).toBeVisible();
    await page.waitForTimeout(900); await photo(`inspecao-${league}`);
    await page.getByRole('button',{name:'Ver coleção de 80 troféus',exact:true}).click(); await photo(`colecao-${league}`);
    await page.getByRole('button',{name:'Residência',exact:true}).click();
    await page.getByRole('button',{name:'Vila',exact:true}).click();
    await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__?.residencia)).toBe(null);
    const saveUnchanged=saved===await page.evaluate(()=>localStorage.getItem('justa-de-ferro/save-v1'));
    expect(saveUnchanged).toBe(true);expect(errors).toEqual([]);expect(forbidden).toEqual([]);
    report.push({league,errors,forbidden,saveUnchanged,diagnostics:await page.evaluate(()=>window.__THREE_GAME_DIAGNOSTICS__)});
    await page.close();
  }
} finally {
  fs.writeFileSync(`${folder}/verificacao.json`,JSON.stringify(report,null,2));
  fs.writeFileSync(`${folder}/metricas.json`,JSON.stringify({viewport:'1600x900',samplesPerScreen:90,note:'Local headless Chromium GPU; results depend on the machine.',screens},null,2));
  await browser.close();
}
console.log(JSON.stringify(report.map(({league,errors,saveUnchanged})=>({league,errors,saveUnchanged}))));
