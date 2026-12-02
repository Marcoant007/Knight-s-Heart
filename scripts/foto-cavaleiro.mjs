// Fotografa o cavaleiro do jogador de perto (parado, galopando e caindo).
// Uso: node scripts/foto-cavaleiro.mjs [pasta] [id-do-item ...]   (servidor `npm run dev` rodando)
// Ex.: node scripts/foto-cavaleiro.mjs artifacts/captures/crista elmo-crista cavalo-murzelo
//      node scripts/foto-cavaleiro.mjs artifacts/captures/bento oponente:0   (oponente N da liga)
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const pasta = process.argv[2] ?? 'artifacts/captures/cavaleiro';
const argOponente = process.argv.slice(3).find((a) => a.startsWith('oponente:'));
// personagem:A,L = cria um personagem de teste com altura A e largura L (ex.: personagem:1.08,1.25)
const argPersonagem = process.argv.slice(3).find((a) => a.startsWith('personagem:'));
const argCabeca = process.argv.slice(3).find((a) => a.startsWith('cabeca:'));
const itens = process.argv.slice(3).filter((a) => a !== argOponente && a !== argPersonagem && a !== argCabeca);
const lado = argOponente ? 'oponente' : 'jogador';
const modo = argOponente ? `liga:${argOponente.split(':')[1]}` : 'treino';
fs.mkdirSync(pasta, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
await page.routeWebSocket('**', ws => ws.close());
const erros = [];
page.on('pageerror', (e) => erros.push(e.message));
page.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
const hooks = (fn, ...args) => page.evaluate(([f, a]) => window.__THREE_GAME_TEST_HOOKS__[f](...a), [fn, args]);
const estado = () => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__?.estado);

if (itens.length || argPersonagem || argCabeca) {
  // Equipa os itens pedidos num save novo (sem depender da loja).
  await page.addInitScript(({ ids, pers, cabeca }) => {
    const slot = (id) => (id.startsWith('cavalo') ? 'cavalo' : id.split('-')[0]);
    const equipado = { cavalo: 'cavalo-baio', lanca: 'lanca-freixo', armadura: 'armadura-gibao', elmo: 'elmo-capelo', escudo: 'escudo-tabua' };
    for (const id of ids) equipado[slot(id)] = id;
    const [altura, largura] = (pers ?? '1,1').split(':')[1]?.split(',').map(Number) ?? [1, 1];
    const personagem = pers || cabeca
      ? { nome: 'Teste', casa: 'Casa de Solmar', lema: '', brasao: { primaria: '#b3262e', secundaria: '#e8c547', padrao: 'chefe', figura: 'estrela', corFigura: '#e8c547' }, aparencia: { pele: '#d9a37f', cabelo: 'curto', corCabelo: '#5e3b22', barba: 'curta', olhos: '#5a3b25', altura, largura } }
      : null;
    if (personagem) personagem.aparencia.cabeca = cabeca ?? 'masculino';
    localStorage.setItem('justa-de-ferro/save-v1', JSON.stringify({ versao: 2, personagem, moedas: 0, possui: Object.values(equipado), equipado, liga: 0, vitorias: 0, derrotas: 0 }));
  }, { ids: itens, pers: argPersonagem ?? null, cabeca: argCabeca?.split(':')[1] });
}
await page.goto('http://127.0.0.1:5188/?seed=1');
await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 20);
await hooks('hideDebugUi', true);
await hooks('setState', modo);
await page.addStyleTag({ content: '#ui { display: none !important; }' });
while ((await estado()) !== 'preparar') await page.waitForTimeout(50);

// Espaço do conjunto: +Z frente, direita do cavaleiro = −X.
const vistas = {
  'lado-direito': [-3.2, 1.9, 0.2],
  'lado-esquerdo': [3.2, 1.9, 0.2],
  frente: [0.6, 2.0, 4.2],
  'tres-quartos': [-2.2, 2.4, -2.6],
};
await page.waitForTimeout(400);
for (const [nome, pos] of Object.entries(vistas)) {
  await hooks('cameraFoto', pos, lado);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${pasta}/parado-${nome}.png` });
}

await hooks('cameraFoto', [-3.6, 1.8, 0.4], lado);
while ((await estado()) !== 'carga') await page.waitForTimeout(40);
for (let i = 0; i < 10; i += 1) {
  await page.keyboard.press('Space');
  await page.waitForTimeout(260);
}
await page.screenshot({ path: `${pasta}/galope-1.png` });
await page.waitForTimeout(130);
await page.screenshot({ path: `${pasta}/galope-2.png` });

await hooks('cameraFoto', [-5, 2.2, -1], lado);
await hooks('derrubar', lado);
for (const ms of [250, 500, 900]) {
  await page.waitForTimeout(ms === 250 ? 250 : ms - 250);
  await page.screenshot({ path: `${pasta}/queda-${ms}.png` });
}
console.log('erros', JSON.stringify(erros));
await browser.close();
