import {chromium} from '@playwright/test';
import fs from 'node:fs';

const pasta=process.argv[2]??'artifacts/captures/forro-final';fs.mkdirSync(pasta,{recursive:true});
const browser=await chromium.launch({channel:'chromium'});
try{
  const page=await browser.newPage();await page.routeWebSocket('**',ws=>ws.close());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:5188/');await page.waitForFunction(()=>(window.__THREE_GAME_DIAGNOSTICS__?.frame??0)>10);
  const reports=[];
  for(const id of ['armadura-01-2','armadura-01-3','armadura-01-8']){
    const r=await page.evaluate(async id=>{const h=await import('/tests/forro-harness.ts');return h.revisar(id,{altura:1,largura:1},true);},id);
    for(const [nome,image] of Object.entries(r.fotos))fs.writeFileSync(`${pasta}/${id}-${nome}.png`,Buffer.from(image.split(',')[1],'base64'));
    delete r.fotos;reports.push({id,...r});
  }
  fs.writeFileSync(`${pasta}/verificacao.json`,JSON.stringify({errors,reports},null,2));console.log(JSON.stringify({errors,reports}));
}finally{await browser.close();}
