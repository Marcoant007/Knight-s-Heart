// Fotografa as 16 formas de lança de uma categoria em grade (servidor dev rodando).
// Uso: node foto-lancas.mjs <pasta> <categoria> [inteira|guarda|ponta] [quebrada]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const [pasta, categoria = '0', vista = 'inteira', quebrada = ''] = process.argv.slice(2);
fs.mkdirSync(pasta, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const erros = [];
page.on('pageerror', (e) => erros.push(e.message));
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && erros.push(m.text()));
await page.goto('http://127.0.0.1:5188/ferramentas/visualizar.html');
const txt = await (await fetch('http://127.0.0.1:5188/src/assets/Lancas.ts')).text();
const urlThree = txt.match(/from\s+"(\/node_modules\/\.vite\/deps\/three\.js[^"]*)"/)[1];
const txtR = await (await fetch('http://127.0.0.1:5188/src/assets/Retratos.ts')).text();
const urlRoom = txtR.match(/from\s+"([^"]*RoomEnvironment[^"]*)"/)?.[1];
await page.evaluate(async ({ urlThree, urlRoom, categoria, vista, quebrada }) => {
  const THREE = await import(urlThree);
  const { Assets, precarregar } = await import('/src/assets/Assets.ts');
  const { FORMAS, ACABAMENTOS, modeloDaForma } = await import('/src/data/catalogo.ts');
  document.body.innerHTML = '';
  document.body.style.margin = '0';
  const W = 1600, H = 1000;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(W, H);
  renderer.setScissorTest(true);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  document.body.appendChild(renderer.domElement);
  const cena = new THREE.Scene();
  cena.background = new THREE.Color('#56606a');
  if (urlRoom) {
    const { RoomEnvironment } = await import(urlRoom);
    cena.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  }
  const sol = new THREE.DirectionalLight('#fff4e0', 2.4);
  sol.position.set(3, 5, 4);
  cena.add(sol, new THREE.HemisphereLight('#dfe8ff', '#4a3b2a', 1.0));
  const refs = FORMAS.lanca.map((f) => modeloDaForma(f, ACABAMENTOS[Number(categoria)]));
  await precarregar(refs);
  const lancas = refs.map((ref) => {
    const l = Assets.lanca(ref, 4.0, 0.7);
    if (quebrada) { l.frente.visible = false; l.toco.visible = true; }
    l.raiz.rotation.y = Math.PI / 2; // +Z da lança → +X da tela
    l.raiz.rotation.x = -0.25;
    l.raiz.visible = false;
    cena.add(l.raiz);
    return l;
  });
  const [cols, faixa] = vista === 'larga' ? [1, [-3, 3.6]] : vista === 'inteira' ? [2, [-0.85, 3.4]] : vista === 'guarda' ? [4, [-0.35, 1.05]] : [4, [2.35, 3.4]];
  const rows = Math.ceil(16 / cols);
  const cw = W / cols, ch = H / rows;
  const largura = faixa[1] - faixa[0], altura = largura * (ch / cw);
  const camera = new THREE.OrthographicCamera(faixa[0], faixa[1], altura / 2, -altura / 2, 0.1, 50);
  camera.position.set(0, 0, 10);
  lancas.forEach((l, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    lancas.forEach((o) => (o.raiz.visible = o === l));
    renderer.setViewport(c * cw, H - (r + 1) * ch, cw - 2, ch - 2);
    renderer.setScissor(c * cw, H - (r + 1) * ch, cw - 2, ch - 2);
    renderer.render(cena, camera);
  });
  window.__ok = true;
}, { urlThree, urlRoom, categoria, vista, quebrada });
await page.waitForFunction(() => window.__ok);
await page.screenshot({ path: `${pasta}/lancas-cat${categoria}-${vista}${quebrada ? '-quebrada' : ''}.png` });
console.log(erros.slice(0, 10).join('\n') || 'sem erros');
await browser.close();

