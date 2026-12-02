// Existing dev server required. Captures native armor, deformation checks and a controlled render comparison.
import {chromium} from '@playwright/test';
import fs from 'node:fs';
const folder=process.argv[2]??'artifacts/captures/malha-final';fs.mkdirSync(folder,{recursive:true});
const browser=await chromium.launch({channel:'chromium'}),reports=[];
try{
  const page=await browser.newPage();await page.routeWebSocket('**',ws=>ws.close());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:5188/');await page.waitForFunction(()=>(window.__THREE_GAME_DIAGNOSTICS__?.frame??0)>10);
  for(const corpo of ['vagabundo','noxariel','salvador','korvaden','varkhen','talos']){
    const r=await page.evaluate(async corpo=>{const h=await import('/tests/malha-harness.ts');return h.revisar(corpo,true);},corpo);
    for(const [view,data] of Object.entries(r.fotos))fs.writeFileSync(`${folder}/${corpo}-${view}.png`,Buffer.from(data.split(',')[1],'base64'));
    delete r.fotos;reports.push(r);
  }
  fs.writeFileSync(`${folder}/verificacao.json`,JSON.stringify({errors,reports},null,2));console.log(JSON.stringify({errors,reports}));
}finally{await browser.close();}
