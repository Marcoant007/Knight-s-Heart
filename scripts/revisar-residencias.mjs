import { chromium } from '@playwright/test';
import fs from 'node:fs';
const folder = 'artifacts/captures/residencias'; fs.mkdirSync(folder, {recursive:true});
const browser = await chromium.launch({channel:'chromium'}), report=[];
for(const league of [0,5,35,55,80]) {
  const page=await browser.newPage({viewport:{width:1600,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript(liga=>localStorage.setItem('justa-de-ferro/save-v1',JSON.stringify({versao:3,personagem:{nome:'Afonso',casa:'Casa de Solmar',lema:'',brasao:{primaria:'#882c39',secundaria:'#dbbb6c',padrao:'chefe',figura:'coroa',corFigura:'#dbbb6c'},aparencia:{altura:1,largura:1}},moedas:12345,possui:[],equipado:{},liga,posicao:0,trofeus:Array.from({length:liga},(_,liga)=>({liga,data:'2026-11-15'})),vitorias:640,derrotas:11})),league);
  await page.goto('http://127.0.0.1:5188/');await page.waitForFunction(()=>(window.__THREE_GAME_DIAGNOSTICS__?.frame??0)>20);
  await page.evaluate(()=>window.__THREE_GAME_TEST_HOOKS__.hideDebugUi(true));
  await page.screenshot({path:`${folder}/menu-${league}.png`});
  const saved=await page.evaluate(()=>localStorage.getItem('justa-de-ferro/save-v1'));
  await page.getByRole('button',{name:'Continuar',exact:true}).click();await page.waitForTimeout(500);
  await page.screenshot({path:`${folder}/vila-${league}.png`});
  await page.locator('[data-local="solar"]').click();
  await page.waitForFunction(count=>window.__THREE_GAME_DIAGNOSTICS__?.residencia?.expostos===count,league,{timeout:30000});
  await page.waitForTimeout(600);await page.screenshot({path:`${folder}/residencia-${league}.png`});
  if(league){await page.locator('[data-selecionar-trofeu]').selectOption(String(league-1));await page.locator('[data-acao="fechar-trofeu"]').waitFor({state:'visible'});await page.waitForTimeout(900);await page.screenshot({path:`${folder}/inspecao-${league}.png`});}
  report.push({league,errors,saveUnchanged:saved===await page.evaluate(()=>localStorage.getItem('justa-de-ferro/save-v1')),diagnostics:await page.evaluate(()=>window.__THREE_GAME_DIAGNOSTICS__)});
  await page.close();
}
fs.writeFileSync(`${folder}/metrics.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report.map(r=>({league:r.league,errors:r.errors,saveUnchanged:r.saveUnchanged,residencia:r.diagnostics.residencia,renderer:r.diagnostics.renderer}))));await browser.close();
