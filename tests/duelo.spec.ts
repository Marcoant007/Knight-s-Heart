import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Duelo entre amigos, de ponta a ponta: duas abas do mesmo navegador conversam
 * pelo canal local (`?dueloLocal`, BroadcastChannel) em vez do WebRTC, então o
 * teste não depende da internet. O protocolo e a justa são os mesmos.
 */

const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);

function save(nome: string, primaria: string) {
  return JSON.stringify({
    versao: 3,
    personagem: { nome, casa: `Casa de ${nome}`, lema: 'Firme', brasao: { primaria, secundaria: '#e8c547', padrao: 'partido', figura: 'estrela', corFigura: '#e8c547' }, aparencia: { altura: 1, largura: 1 } },
    moedas: 500, possui: [], equipado: {}, liga: 0, posicao: 0, trofeus: [], vitorias: 0, derrotas: 0,
  });
}

async function abrir(browser: Browser, nome: string, cor: string, url: string): Promise<{ page: Page; erros: string[] }> {
  const ctx = browser.contexts()[0] ?? (await browser.newContext());
  const page = await ctx.newPage();
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && erros.push(m.text()));
  // Cada aba tem o próprio cavaleiro (o localStorage é do contexto, então grava antes de carregar).
  await page.addInitScript(([s]) => localStorage.setItem('justa-de-ferro/save-v1', s), [save(nome, cor)]);
  await page.goto(url);
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 5, null, { timeout: 30_000 });
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.hideDebugUi(true));
  return { page, erros };
}

/** Joga a partida sozinho: toca no ritmo na carga e trava a mira no peito. */
async function jogar(page: Page, alvoMedidor: number): Promise<void> {
  const inicio = Date.now();
  for (;;) {
    const d = await diag(page);
    if (d.estado === 'fim') return;
    if (Date.now() - inicio > 120_000) throw new Error(`partida não terminou (estado ${d.estado})`);
    if (d.estado === 'carga' && d.medidor < alvoMedidor) await page.keyboard.press('Space');
    else if (d.estado === 'mira' && !d.ultimoGolpe) await page.keyboard.press('Space');
    await page.waitForTimeout(90);
  }
}

test('duelo entre amigos: sala, pronto, justa sincronizada, revanche e saída', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop-chrome', 'duas abas com WebGL: só no desktop');
  test.setTimeout(240_000);
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 620 } });
  const { aceleracao } = await (await ctx.request.get('http://127.0.0.1:5188/config/balanceamento.json')).json();
  const alvo = (aceleracao.faixaVerdeInicio + aceleracao.faixaVerdeFim) / 2;

  // --- Anfitrião cria a sala
  const a = await abrir(ctx.browser()!, 'Afonso', '#2f5d8a', 'http://127.0.0.1:5188/?dueloLocal&semAbertura');
  await a.page.getByRole('button', { name: 'Duelo com um amigo' }).click();
  await a.page.getByRole('button', { name: 'Criar sala' }).click();
  const codigo = (await a.page.locator('[data-codigo-duelo]').textContent({ timeout: 10_000 }))!.trim();
  expect(codigo).toMatch(/^[A-Z0-9]{5}$/);

  // --- Convidado entra pelo link de convite
  const b = await abrir(ctx.browser()!, 'Bento', '#8a2f2f', `http://127.0.0.1:5188/?dueloLocal&semAbertura&duelo=${codigo}`);
  await expect(b.page.getByRole('heading', { name: 'Você × Afonso' })).toBeVisible({ timeout: 10_000 });
  await expect(a.page.getByRole('heading', { name: 'Você × Bento' })).toBeVisible({ timeout: 10_000 });

  // --- Aposta: o convidado fica pronto, o anfitrião muda o valor e o "pronto" dele cai
  await expect(b.page.getByText('Na brotheragem: vale só a honra.')).toBeVisible();
  await b.page.getByRole('button', { name: 'Estou pronto!' }).click();
  await expect(a.page.getByText('Bento está pronto, sem impulso')).toBeVisible();
  await a.page.locator('[data-acao="duelo-aposta"][data-v="100"]').click();
  await expect(b.page.getByText('Valendo 100 moedas: quem vencer leva 200.')).toBeVisible();
  await expect(b.page.getByRole('button', { name: 'Estou pronto!' })).toBeVisible();
  await expect(a.page.getByText('Bento está escolhendo o impulso')).toBeVisible();

  // --- Mensagens de vitória, impulso e pronto
  await a.page.locator('[data-campo="provocacao"]').fill('Volta pro estábulo, escudeiro!');
  await b.page.locator('[data-campo="provocacao"]').fill('Hoje não, Afonso.');
  await a.page.locator('[data-acao="duelo-impulso"][data-id="forca"]').click();
  await a.page.getByRole('button', { name: 'Estou pronto!' }).click();
  await expect(b.page.getByText('Afonso está pronto, com')).toBeVisible();
  // O redesenho da sala não apaga o que o convidado estava digitando.
  await expect(b.page.locator('[data-campo="provocacao"]')).toHaveValue('Hoje não, Afonso.');
  await b.page.getByRole('button', { name: 'Estou pronto!' }).click();

  await a.page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.modo === 'duelo', null, { timeout: 20_000 });
  await b.page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.modo === 'duelo', null, { timeout: 20_000 });

  // --- A justa: cada aba joga a sua parte ao mesmo tempo
  await Promise.all([jogar(a.page, alvo), jogar(b.page, alvo)]);
  const [da, db] = [await diag(a.page), await diag(b.page)];
  // O placar de um é o espelho do placar do outro, e as quedas também.
  expect(da.pontos).toEqual([db.pontos[1], db.pontos[0]]);
  expect(da.derrubado).toEqual({ jogador: db.derrubado.oponente, oponente: db.derrubado.jogador });
  expect(da.passada).toBe(db.passada);

  // --- Resultado: a aposta muda de bolsa e quem perdeu lê a provocação de quem venceu
  await expect(a.page.getByRole('button', { name: 'Revanche' })).toBeVisible({ timeout: 10_000 });
  await expect(b.page.getByText('Duelo contra Afonso')).toBeVisible({ timeout: 10_000 });
  // (as duas abas dividem o localStorage; as moedas vêm da memória de cada jogo)
  const [ma, mb] = [(await diag(a.page)).moedas, (await diag(b.page)).moedas];
  if (ma === mb) {
    expect([ma, mb]).toEqual([500, 500]); // empate: cada um pegou a sua de volta
  } else {
    const afonsoVenceu = ma > mb;
    expect(afonsoVenceu ? [ma, mb] : [mb, ma]).toEqual([600, 400]);
    const [vencedor, perdedor, recado] = afonsoVenceu ? [a, b, 'Volta pro estábulo, escudeiro!'] : [b, a, 'Hoje não, Afonso.'];
    await expect(perdedor.page.locator('.duelo-recado')).toContainText(recado);
    await expect(perdedor.page.getByText('Você perdeu 100 moedas na aposta.')).toBeVisible();
    await expect(vencedor.page.getByText('Você ganhou 100 moedas na aposta!')).toBeVisible();
  }
  // --- Revanche valendo 100 de novo; o anfitrião larga a justa no meio e o convidado leva a aposta
  await a.page.getByRole('button', { name: 'Revanche' }).click();
  await b.page.getByRole('button', { name: 'Revanche' }).click();
  await expect(a.page.getByRole('button', { name: 'Estou pronto!' })).toBeVisible();
  await expect(b.page.getByText('Valendo 100 moedas')).toBeVisible();
  await expect(a.page.locator('[data-campo="provocacao"]')).toHaveValue('Volta pro estábulo, escudeiro!');
  await a.page.getByRole('button', { name: 'Estou pronto!' }).click();
  await b.page.getByRole('button', { name: 'Estou pronto!' }).click();
  await a.page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.estado === 'carga', null, { timeout: 30_000 });
  const antesB = (await diag(b.page)).moedas;
  expect((await diag(a.page)).moedas).toBe(ma - 100); // a aposta já saiu da bolsa na largada
  await a.page.getByRole('button', { name: 'Sair da justa' }).click();
  await expect(b.page.getByText('Você levou as 100 moedas da aposta.').first()).toBeVisible({ timeout: 10_000 });
  expect((await diag(b.page)).moedas).toBe(antesB + 200);
  expect((await diag(a.page)).moedas).toBe(ma - 100);
  await expect(b.page.getByText('Seu amigo desistiu do duelo').first()).toBeVisible();

  expect(a.erros, a.erros.join('\n')).toEqual([]);
  expect(b.erros, b.erros.join('\n')).toEqual([]);
  await ctx.close();
});
