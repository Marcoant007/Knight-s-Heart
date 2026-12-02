import {chromium,expect} from '@playwright/test';
import fs from 'node:fs';
const folder='artifacts/captures/elmos-editor';fs.mkdirSync(folder,{recursive:true});
const b=await chromium.launch({channel:'chromium'});
try {
  const p=await b.newPage({viewport:{width:1760,height:990}});await p.routeWebSocket('**',ws=>ws.close());
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>localStorage.setItem('justa-de-ferro/save-v1',JSON.stringify({
    versao:3,personagem:{nome:'Afonso',casa:'Casa de Valdoria',lema:'',brasao:{primaria:'#b3262e',secundaria:'#efe6d4',padrao:'cruz'},aparencia:{altura:1,largura:.99,cabeca:'masculino'}},
    moedas:6909,possui:['armadura-01-2','elmo-01-5','elmo-01-7'],equipado:{armadura:'armadura-01-2',elmo:'elmo-capelo'},liga:3,posicao:4,trofeus:[],vitorias:12,derrotas:3,
  })));
  await p.goto('http://127.0.0.1:5188/');await p.waitForFunction(()=>(window.__THREE_GAME_DIAGNOSTICS__?.frame??0)>10);
  await p.evaluate(()=>window.__THREE_GAME_TEST_HOOKS__.hideDebugUi(true));const save=await p.evaluate(()=>localStorage.getItem('justa-de-ferro/save-v1'));
  await p.getByRole('button',{name:'Continuar',exact:true}).click();await p.locator('[data-local="solar"]').click();
  await p.locator('[data-acao="editar-cavaleiro"]').click();await p.getByRole('tab',{name:/Elmo e porte/}).click();await p.waitForTimeout(1000);
  for(const id of ['elmo-capelo','elmo-cruzado','elmo-escudeiro','elmo-01-5','elmo-01-7']){
    await p.locator(`[data-acao="elmo-inicial"][data-id="${id}"]`).click();await p.waitForTimeout(400);await p.mouse.move(1700,950);
    await p.screenshot({path:`${folder}/${id}.png`});
  }
  expect(await p.evaluate(()=>localStorage.getItem('justa-de-ferro/save-v1'))).toBe(save);expect(errors).toEqual([]);
  const result={errors,saveUnchanged:true};fs.writeFileSync(`${folder}/verificacao.json`,JSON.stringify(result,null,2));console.log(JSON.stringify(result));
} finally { await b.close(); }
