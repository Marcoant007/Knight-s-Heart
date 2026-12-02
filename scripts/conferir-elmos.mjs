import {chromium} from '@playwright/test';import fs from 'node:fs';
const folder=process.argv[2]??'artifacts/captures/elmos-encaixe';fs.mkdirSync(folder,{recursive:true});
const browser=await chromium.launch({channel:'chromium'}),report=[];
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});await page.routeWebSocket('**',ws=>ws.close());
 await page.goto('http://127.0.0.1:5188/');await page.waitForFunction(()=>(window.__THREE_GAME_DIAGNOSTICS__?.frame??0)>10);
 const ids=process.argv.slice(3);if(!ids.length)ids.push('elmo-capelo','elmo-cruzado','elmo-escudeiro','elmo-01-5','elmo-01-7');
 for(const face of ['masculino','feminino'])for(const id of ids){
   const result=await page.evaluate(async({id,face})=>{const path='/tests/helmet-fit-harness.ts';const h=await import(path);return h.conferir(id,face);},{id,face});
   fs.writeFileSync(`${folder}/${id}-${face}.png`,Buffer.from(result.image.split(',')[1],'base64'));delete result.image;report.push(result);
 }
 fs.writeFileSync(`${folder}/verificacao.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report.map(({id,face,coverage,triangleCount})=>({id,face,covered:coverage.map(c=>c.covered),triangleCount}))));
}finally{await browser.close();}
