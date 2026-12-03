// Fotografa as telas do duelo entre amigos (canal local, sem internet).
// Uso, com `npm run dev` rodando: node scripts/fotos-duelo.mjs <pasta> [larguraxaltura]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const pasta = process.argv[2] ?? 'artifacts/duelo';
const [w, h] = (process.argv[3] ?? '1280x720').split('x').map(Number);
mkdirSync(pasta, { recursive: true });
const base = 'http://127.0.0.1:5188/?dueloLocal&semAbertura';

// Afonso (anfitrião) chega com alguns troféus, para a sala do Bento mostrar a vitrine dele.
const TROFEUS_AFONSO = [0, 1, 2, 3, 4, 5, 6, 10, 15];
const save = (nome, primaria) => JSON.stringify({
  versao: 3,
  personagem: { nome, casa: `Casa de ${nome}`, lema: 'Firme', brasao: { primaria, secundaria: '#e8c547', padrao: 'partido', figura: 'estrela', corFigura: '#e8c547' }, aparencia: { altura: 1, largura: 1 } },
  moedas: 500, possui: [], equipado: {}, posicao: 0, vitorias: 0, derrotas: 0,
  ...(nome === 'Afonso' ? { liga: 16, trofeus: TROFEUS_AFONSO.map((liga) => ({ liga, data: '2026-11-01' })) } : { liga: 0, trofeus: [] }),
});

const browser = await chromium.launch({ channel: 'chromium' });
const ctx = await browser.newContext({ viewport: { width: w, height: h } });
async function abrir(nome, cor, url) {
  const p = await ctx.newPage();
  await p.addInitScript(([s]) => localStorage.setItem('justa-de-ferro/save-v1', s), [save(nome, cor)]);
  await p.goto(url);
  await p.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 5, null, { timeout: 60_000 });
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__?.hideDebugUi(true));
  return p;
}
const foto = (p, n) => p.screenshot({ path: `${pasta}/${n}.png` });

const a = await abrir('Afonso', '#2f5d8a', base);
await a.getByRole('button', { name: 'Duelo com um amigo' }).click();
await a.waitForTimeout(300);
await foto(a, '1-inicio');
await a.getByRole('button', { name: 'Criar sala' }).click();
const codigo = (await a.locator('[data-codigo-duelo]').textContent()).trim();
await foto(a, '2-codigo');
const b = await abrir('Bento', '#8a2f2f', `${base}&duelo=${codigo}`);
await a.getByRole('heading', { name: 'Você × Bento' }).waitFor();
await a.locator('[data-acao="duelo-aposta"][data-v="100"]').click();
await a.locator('[data-campo="provocacao"]').fill('Volta pro estábulo, escudeiro!');
await b.locator('[data-campo="provocacao"]').fill('Hoje não, Afonso.');
await a.locator('[data-acao="duelo-impulso"][data-id="forca"]').click();
await a.getByRole('button', { name: 'Estou pronto!' }).click();
await b.getByText('Afonso está pronto').waitFor();
await foto(b, '3-sala-convidado');
await foto(a, '4-sala-anfitriao');
// Bento abre a coleção de troféus do Afonso, olha e fecha com Esc.
await b.locator('[data-acao="duelo-trofeus"]').click();
await b.locator('.duelo-modal').waitFor();
await b.waitForFunction(() => document.querySelectorAll('.duelo-modal img.pronto').length >= 10, null, { timeout: 30_000 }).catch(() => {});
await b.waitForTimeout(400);
await foto(b, '3b-trofeus-do-afonso');
await b.keyboard.press('Escape');
await b.locator('.duelo-modal').waitFor({ state: 'detached' });
await b.getByRole('button', { name: 'Estou pronto!' }).click();
await a.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.estado === 'carga', null, { timeout: 30_000 });
await a.waitForTimeout(1500);
await foto(a, '5-carga');

// Joga a partida até o fim nas duas abas (toca no ritmo, trava a mira) e fotografa o resultado.
const { aceleracao } = await (await fetch('http://127.0.0.1:5188/config/balanceamento.json')).json();
const alvo = (aceleracao.faixaVerdeInicio + aceleracao.faixaVerdeFim) / 2;
async function jogar(p) {
  for (;;) {
    const d = await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    if (d.estado === 'fim') return;
    if ((d.estado === 'carga' && d.medidor < alvo) || (d.estado === 'mira' && !d.ultimoGolpe)) await p.keyboard.press('Space');
    await p.waitForTimeout(90);
  }
}
await Promise.all([jogar(a), jogar(b)]);
await a.locator('.resultado').waitFor({ timeout: 15_000 });
await b.locator('.resultado').waitFor({ timeout: 15_000 });
await a.waitForTimeout(600);
await foto(a, '6-resultado-afonso');
await foto(b, '7-resultado-bento');
await browser.close();
console.log('fotos em', pasta);
