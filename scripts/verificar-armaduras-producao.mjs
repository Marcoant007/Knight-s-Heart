// Run `npm run build` and `npm run preview -- --port 5191` first.
import {chromium} from '@playwright/test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
const folder='artifacts/captures/armaduras-producao';fs.mkdirSync(folder,{recursive:true});
const manifest=JSON.parse(fs.readFileSync('public/models/malha/manifest.json','utf8'));
for(const a of [...manifest.assets,...manifest.detailBake.files])assert.equal(crypto.createHash('sha256').update(fs.readFileSync(`dist/${a.file}`)).digest('hex'),a.sha256);
const browser=await chromium.launch({channel:'chromium'});
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[],failed=[],requests=new Set();
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('request',r=>requests.add(new URL(r.url()).pathname));page.on('response',r=>{if(r.status()>=400)failed.push([r.status(),r.url()]);});
  await page.goto('http://127.0.0.1:5191/');await page.waitForFunction(()=>(window.__THREE_GAME_DIAGNOSTICS__?.frame??0)>15);
  await page.evaluate(()=>{window.__THREE_GAME_TEST_HOOKS__.hideDebugUi(true);window.__THREE_GAME_TEST_HOOKS__.setState('liga:0');});
  await page.waitForFunction(()=>window.__THREE_GAME_DIAGNOSTICS__?.estado==='preparar');
  await page.evaluate(()=>window.__THREE_GAME_TEST_HOOKS__.cameraFoto([.6,2,4.2],'oponente'));
  await page.waitForTimeout(300);await page.screenshot({path:`${folder}/adversario.png`});
  await page.evaluate(()=>window.__THREE_GAME_TEST_HOOKS__.derrubar('oponente'));await page.waitForTimeout(500);
  await page.screenshot({path:`${folder}/queda.png`});
  for(const a of manifest.assets)assert(requests.has(`/${a.file}`),`GLB solicitado: ${a.file}`);
  for(const a of manifest.detailBake.files)assert(requests.has(`/${a.file}`),`Mapa solicitado: ${a.file}`);
  assert(![...requests].some(p=>p.startsWith('/src/malha/')));assert.deepEqual(failed,[]);assert.deepEqual(errors,[]);
  const report={errors,failed,rawAssetsRequested:false,assetsVerified:true,diagnostics:await page.evaluate(()=>window.__THREE_GAME_DIAGNOSTICS__)};
  fs.writeFileSync(`${folder}/verificacao.json`,JSON.stringify(report,null,2));console.log(JSON.stringify({errors,failed,assetsVerified:true}));
}finally{await browser.close();}
