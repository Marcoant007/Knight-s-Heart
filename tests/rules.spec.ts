import { expect, test } from '@playwright/test';
import { cronicaDoTrofeu, dataAntiga } from '../src/ui/cronicaTrofeu';
import { BALANCEAMENTO_PADRAO, mesclarBalanceamento } from '../src/config/balanceamento';
import { ELMO_INICIAL, EQUIPAMENTO_INICIAL, fichaDoEquipamento, ITENS, item, SLOTS, somarStats } from '../src/data/equipamentos';
import {
  aceleracaoDoMedidor,
  avaliarTravamento,
  bonusDeArrancada,
  calcularEspolios,
  faixaDoMedidor,
  fatorArrancada,
  nivelRenome,
  golpeDaIA,
  moedasDaPartida,
  raioAlvoM,
  resolverGolpe,
  type EntradaEspolios,
  type EntradaGolpe,
} from '../src/game/rules';
import { createSeededRandom } from '../src/utils/random';
import { ALTURA, CASAS, LARGURA, nomeCompleto, PERSONAGEM_PADRAO, validarPersonagem } from '../src/data/personagem';
import { LOCAIS } from '../src/data/vila';
import { Save, type PartidaJogada } from '../src/systems/Save';
import { CATEGORIAS, infoLiga, LIGAS_POR_CATEGORIA, oponente, oponentesDaLiga, OPONENTES_POR_LIGA, TOTAL_LIGAS } from '../src/data/ligas';
import fs from 'node:fs';

const c = structuredClone(BALANCEAMENTO_PADRAO);

const vitoria: PartidaJogada = { vitoria: true, empate: false, pontosJogador: 3, pontosOponente: 0, derrubouOponente: false, foiDerrubado: false, golpesNoElmo: 0, acertos: 2 };
const derrota: PartidaJogada = { ...vitoria, vitoria: false, pontosJogador: 0, pontosOponente: 3, acertos: 0 };

function saveNaMemoria(): { save: Save; armazenamento: Storage; dados: Map<string, string> } {
  const dados = new Map<string, string>();
  const armazenamento = { getItem: (k: string) => dados.get(k) ?? null, setItem: (k: string, v: string) => void dados.set(k, v) } as unknown as Storage;
  return { save: new Save(armazenamento), armazenamento, dados };
}

const golpeBase: EntradaGolpe = {
  zona: 'peito',
  qualidade: 1,
  bonusTarde: 0,
  ataque: 10,
  velocidadeMs: c.cavalo.velocidadeReferenciaMs,
  impulsoAtacante: 'nenhum',
  defesaAlvo: 10,
  impulsoAlvo: 'nenhum',
  alvoErrou: false,
  atacanteCaiu: false,
  sorteio: 0.5,
};

test.describe('regras da justa (sem navegador)', () => {
  test('o JSON de balanceamento tem exatamente as chaves do padrão', () => {
    const json = JSON.parse(fs.readFileSync('public/config/balanceamento.json', 'utf8'));
    const avisos: string[] = [];
    const mesclado = mesclarBalanceamento(BALANCEAMENTO_PADRAO, json, avisos);
    expect(avisos).toEqual([]);
    for (const [secao, valores] of Object.entries(BALANCEAMENTO_PADRAO)) {
      for (const chave of Object.keys(valores)) {
        expect(json[secao]?.[chave], `${secao}.${chave} falta no JSON`).not.toBeUndefined();
      }
    }
    expect(mesclado).toEqual(BALANCEAMENTO_PADRAO);
  });

  test('mesclar ignora comentários e rejeita valores inválidos', () => {
    const avisos: string[] = [];
    const r = mesclarBalanceamento(BALANCEAMENTO_PADRAO, { _ajuda: 'x', mira: { _ajuda: 'y', raioFinalM: 'grande', raioInicialM: 1.2 }, foo: {} }, avisos);
    expect(r.mira.raioInicialM).toBe(1.2);
    expect(r.mira.raioFinalM).toBe(BALANCEAMENTO_PADRAO.mira.raioFinalM);
    expect(avisos).toHaveLength(2);
  });

  test('medidor: faixas e aceleração', () => {
    expect(faixaDoMedidor(c, 0.2)).toBe('baixa');
    expect(faixaDoMedidor(c, 0.6)).toBe('verde');
    expect(faixaDoMedidor(c, 0.85)).toBe('alta');
    expect(faixaDoMedidor(c, 0.95)).toBe('vermelha');
    expect(aceleracaoDoMedidor(c, 0.6)).toBe(c.aceleracao.aceleracaoNaVerde);
    expect(aceleracaoDoMedidor(c, 0.95)).toBeLessThan(0);
    expect(aceleracaoDoMedidor(c, 0)).toBeLessThan(0);
    expect(aceleracaoDoMedidor(c, 0.6)).toBeGreaterThan(aceleracaoDoMedidor(c, 0.4));
  });

  test('reação mais rápida dá mais arrancada', () => {
    expect(bonusDeArrancada(c, 0.1)).toBe(c.largada.bonusArrancadaMs);
    expect(bonusDeArrancada(c, 0.4)).toBeLessThan(bonusDeArrancada(c, 0.25));
    expect(bonusDeArrancada(c, 2)).toBe(0);
  });

  test('alvo encolhe e cabeça é menor que escudo', () => {
    expect(raioAlvoM(c, 1, 'escudo')).toBeLessThan(raioAlvoM(c, 0, 'escudo'));
    expect(raioAlvoM(c, 0.5, 'cabeca')).toBeLessThan(raioAlvoM(c, 0.5, 'escudo'));
  });

  test('travamento: centro = qualidade 1, fora = erro, tarde = bônus', () => {
    const alvos = [{ zona: 'cabeca' as const, x: 100, y: 100, raio: 20 }];
    expect(avaliarTravamento(c, 100, 100, alvos, 0.2).qualidade).toBeCloseTo(1);
    expect(avaliarTravamento(c, 140, 100, alvos, 0.2).zona).toBeNull();
    expect(avaliarTravamento(c, 100, 100, alvos, 1).bonusTarde).toBeGreaterThan(avaliarTravamento(c, 100, 100, alvos, 0.2).bonusTarde);
  });

  test('derrubar um igual exige golpe na cabeça travado tarde; no escudo não derruba', () => {
    expect(resolverGolpe(c, { ...golpeBase, zona: 'cabeca', bonusTarde: c.mira.bonusTravarTardeMax }).derrubou).toBe(true);
    expect(resolverGolpe(c, { ...golpeBase, zona: 'cabeca' }).derrubou).toBe(false);
    expect(resolverGolpe(c, { ...golpeBase, zona: 'escudo' }).derrubou).toBe(false);
    expect(resolverGolpe(c, { ...golpeBase, zona: null, qualidade: 0 }).acertou).toBe(false);
  });

  test('quem erra o próprio golpe fica mais fácil de derrubar', () => {
    const firme = resolverGolpe(c, { ...golpeBase, alvoErrou: false });
    const desequilibrado = resolverGolpe(c, { ...golpeBase, alvoErrou: true });
    expect(desequilibrado.razao).toBeGreaterThan(firme.razao);
  });

  test('IA é determinística com a mesma semente', () => {
    const a = golpeDaIA(c, 0.6, createSeededRandom(42));
    const b = golpeDaIA(c, 0.6, createSeededRandom(42));
    expect(a).toEqual(b);
  });

  test('moedas: vitória paga mais e cresce com a liga e o oponente', () => {
    const r = { vitoria: true, empate: false, pontosJogador: 4, pontosOponente: 2, derrubouOponente: false, foiDerrubado: false };
    expect(moedasDaPartida(c, r, 0, 0)).toBeGreaterThan(moedasDaPartida(c, { ...r, vitoria: false }, 0, 0));
    expect(moedasDaPartida(c, r, 0, 3)).toBeGreaterThan(moedasDaPartida(c, r, 0, 0));
    expect(moedasDaPartida(c, r, 10, 0)).toBeGreaterThan(moedasDaPartida(c, r, 0, 7));
  });

  test('ligas: 80 ligas de 8, nomes únicos na liga, sempre iguais, campeão mais forte', () => {
    expect(TOTAL_LIGAS).toBe(80);
    let anterior = 0;
    for (let l = 0; l < TOTAL_LIGAS; l++) {
      const ops = oponentesDaLiga(l);
      expect(ops).toHaveLength(OPONENTES_POR_LIGA);
      expect(new Set(ops.map((o) => o.nome)).size).toBe(OPONENTES_POR_LIGA);
      for (const o of ops) expect(o.nome).not.toMatch(/Dama|Dona/);
      const soma = (o: (typeof ops)[number]) => o.stats.ataque + o.stats.defesa + o.stats.velocidade;
      expect(soma(ops[7])).toBeGreaterThan(soma(ops[6]));
      expect(soma(ops[0]) + 6).toBeGreaterThanOrEqual(anterior);
      anterior = soma(ops[0]);
      expect(infoLiga(l).nome).toMatch(/ (I|II|III|IV|V)$/);
    }
    expect(oponente(12, 3)).toEqual(oponente(12, 3));
    expect(infoLiga(0).nome).toBe('Liga do Escudeiro I');
    expect(oponente(TOTAL_LIGAS - 1, 7).nome).toBe('The Black Knight');
  });

  test('liga: vencer em ordem avança; o campeão dá troféu, prêmio e abre a próxima liga', () => {
    const dados = new Map<string, string>();
    const armazenamento = { getItem: (k: string) => dados.get(k) ?? null, setItem: (k: string, v: string) => void dados.set(k, v) } as unknown as Storage;
    const save = new Save(armazenamento);
    expect(save.liberado(0, 1)).toBe(false);
    save.registrarPartida(vitoria, 0, 3); // fora de ordem: não avança
    expect(save.dados.posicao).toBe(0);
    for (let p = 0; p < 7; p++) expect(save.registrarPartida(vitoria, 0, p).campeao).toBe(false);
    expect(save.dados.posicao).toBe(7);
    const antes = save.dados.moedas;
    const r = save.registrarPartida({ ...vitoria, derrubouOponente: true, golpesNoElmo: 2 }, 0, 7, new Date('2026-12-01T12:00:00Z'));
    expect(r.campeao).toBe(true);
    expect(r.premio).toBeGreaterThan(0);
    expect(r.moedas).toBeGreaterThan(r.premio);
    expect(save.dados.moedas).toBe(antes + r.moedas);
    // 1ª vez campeão: sempre ganha um item da categoria
    expect(r.itemGanho).not.toBeNull();
    expect(save.possui(r.itemGanho!)).toBe(true);
    expect(save.dados).toMatchObject({ liga: 1, posicao: 0, trofeus: [{ liga: 0, data: '2026-12-01' }] });
    // revanche contra o campeão antigo não dá outro troféu
    expect(save.registrarPartida(vitoria, 0, 7).campeao).toBe(false);
    expect(new Save(armazenamento).dados.trofeus).toHaveLength(1);
    // a placa do troféu lembra como foi a luta, mesmo depois de recarregar
    const t = new Save(armazenamento).dados.trofeus[0];
    expect(t).toEqual({ liga: 0, data: '2026-12-01', placar: [3, 0], derrubou: true, elmo: 2 });
    const cr = cronicaDoTrofeu(t, null);
    expect(cr.capitular + cr.texto).toContain('Sir Roderick Ironhand, campeão da Liga do Escudeiro I, e o venceu por 3 a 0, lançando-o ao chão da liça, com 2 golpes certeiros no elmo.');
    expect(cr.texto).toContain('no primeiro dia do mês de dezembro do Ano da Graça de 2026');
    expect(cr.caminho).toHaveLength(7);
    expect(cr.caminho[0]).toBe('Sir Edwin of Lowmere');
    // troféu de save antigo (sem placar nem data) ainda tem texto
    expect(cronicaDoTrofeu({ liga: 0, data: '' }, null).texto).toContain('o venceu diante de toda a vila.');
    expect(dataAntiga('2026-03-14')).toBe('aos 14 dias do mês de março do Ano da Graça de 2026');
  });

  test('tabela de equipamentos: um item inicial grátis por slot e ids únicos', () => {
    expect(new Set(ITENS.map((i) => i.id)).size).toBe(ITENS.length);
    for (const slot of SLOTS) {
      const inicial = ITENS.find((i) => i.id === EQUIPAMENTO_INICIAL[slot]);
      expect(inicial?.slot).toBe(slot);
      expect(inicial?.preco).toBe(0);
    }
    expect(somarStats(Object.values(EQUIPAMENTO_INICIAL))).toEqual({ ataque: 10, defesa: 10, velocidade: 10, arrancada: 10 });
    // O equipamento inicial cabe na carga do cavalo inicial (sem perder arrancada).
    const f = fichaDoEquipamento(EQUIPAMENTO_INICIAL);
    expect(f.pesoCorpo).toBeLessThanOrEqual(f.carga);
    expect(f.stats.arrancada).toBe(10);
  });

  test('catálogo: por categoria 8 elmos/escudos/lanças/armaduras e 3 cavalos, nomes únicos, mais forte e mais caro a cada liga', () => {
    const esperado: Record<string, number> = { elmo: 8, escudo: 8, lanca: 8, armadura: 8, cavalo: 3 };
    expect(new Set(ITENS.map((i) => i.nome)).size).toBe(ITENS.length);
    for (const slot of SLOTS) {
      const doSlot = ITENS.filter((i) => i.slot === slot && i.categoria !== undefined);
      expect(doSlot).toHaveLength(esperado[slot] * CATEGORIAS.length);
      for (let cat = 0; cat < CATEGORIAS.length; cat++) {
        const daCat = doSlot.filter((i) => i.categoria === cat);
        expect(daCat).toHaveLength(esperado[slot]);
        for (const it of daCat) {
          expect(it.ligaMinima).toBeGreaterThanOrEqual(cat * LIGAS_POR_CATEGORIA);
          expect(it.ligaMinima).toBeLessThan((cat + 1) * LIGAS_POR_CATEGORIA);
        }
      }
      expect(doSlot[0].ligaMinima).toBe(0);
      const total = (it: (typeof ITENS)[number]) => it.stats.ataque + it.stats.defesa + it.stats.velocidade + it.stats.arrancada;
      // Dentro da categoria o preço sobe; o item mais caro de cada categoria custa mais que o da anterior.
      for (let cat = 0; cat < CATEGORIAS.length; cat++) {
        const daCat = doSlot.filter((i) => i.categoria === cat);
        for (let n = 1; n < daCat.length; n++) expect(daCat[n].preco).toBeGreaterThanOrEqual(daCat[n - 1].preco);
        if (cat > 0) expect(daCat.at(-1)!.preco).toBeGreaterThan(doSlot.filter((i) => i.categoria === cat - 1).at(-1)!.preco);
      }
      // cada forma tem um perfil (leve/pesado), então item a item varia; a média por categoria sempre sobe
      const media = (cat: number) => {
        const l = doSlot.filter((i) => i.categoria === cat);
        return l.reduce((s, i) => s + total(i), 0) / l.length;
      };
      for (let cat = 1; cat < CATEGORIAS.length; cat++) expect(media(cat)).toBeGreaterThanOrEqual(media(cat - 1));
      expect(media(CATEGORIAS.length - 1)).toBeGreaterThan(media(0) * 2);
      // dentro de uma categoria os itens não podem ser todos iguais
      if (esperado[slot] > 3) expect(new Set(doSlot.filter((i) => i.categoria === 0).map((i) => JSON.stringify(i.stats))).size).toBeGreaterThanOrEqual(3);
      // o 1º item à venda é melhor que o inicial; o último acompanha o campeão final
      const inicial = ITENS.find((i) => i.id === EQUIPAMENTO_INICIAL[slot])!;
      expect(total(doSlot[0])).toBeGreaterThanOrEqual(total(inicial));
      expect(Math.max(...doSlot.filter((i) => i.categoria === 0).map(total))).toBeGreaterThan(total(inicial));
    }
  });

  test('loja: item de liga futura não pode ser comprado; ao chegar na liga, pode', () => {
    const dados = new Map<string, string>();
    const armazenamento = { getItem: (k: string) => dados.get(k) ?? null, setItem: (k: string, v: string) => void dados.set(k, v) } as unknown as Storage;
    const save = new Save(armazenamento);
    const futuro = ITENS.find((i) => i.ligaMinima === 5 && i.slot === 'elmo')!;
    save.dados.moedas = 1_000_000;
    expect(save.desbloqueado(futuro.id)).toBe(false);
    expect(save.comprar(futuro.id)).toBe(false);
    expect(save.possui(futuro.id)).toBe(false);
    save.dados.liga = 5;
    expect(save.comprar(futuro.id)).toBe(true);
    expect(save.dados.equipado.elmo).toBe(futuro.id);
  });

  test('save com itens antigos (antes do catálogo) devolve o preço em moedas uma vez só', () => {
    const dados = new Map<string, string>();
    const armazenamento = { getItem: (k: string) => dados.get(k) ?? null, setItem: (k: string, v: string) => void dados.set(k, v) } as unknown as Storage;
    const equipado = { ...EQUIPAMENTO_INICIAL, elmo: 'elmo-crista' };
    dados.set('justa-de-ferro/save-v1', JSON.stringify({ versao: 3, moedas: 100, possui: [...Object.values(EQUIPAMENTO_INICIAL), 'elmo-crista', 'lanca-campea'], equipado, liga: 0, posicao: 0, trofeus: [] }));
    const save = new Save(armazenamento);
    expect(save.dados.moedas).toBe(100 + 260 + 900);
    expect(save.dados.equipado.elmo).toBe(EQUIPAMENTO_INICIAL.elmo);
    expect(save.possui('elmo-crista')).toBe(false);
    expect(new Save(armazenamento).dados.moedas).toBe(100 + 260 + 900);
  });

  test('todo novo cavaleiro recebe apenas o bacinete padrão como elmo', () => {
    const save = new Save(null);
    expect(save.dados.equipado.elmo).toBe(ELMO_INICIAL);
    expect(save.dados.possui.filter(id => item(id).slot === 'elmo')).toEqual([ELMO_INICIAL]);
    expect(item(ELMO_INICIAL).nome).toBe('Bacinete de Ferro');
    expect(item(ELMO_INICIAL).modelo.tipo).toBe('glb');
  });

  for (const removido of ['elmo-grande-ferro', 'elmo-escudeiro', 'elmo-mughal']) test(`${removido} sai do save preservando progresso e equipamentos válidos`, () => {
    for (const anterior of [removido, 'elmo-01-5']) {
    const dados = new Map<string, string>();
    const armazenamento = { getItem: (k: string) => dados.get(k) ?? null, setItem: (k: string, v: string) => void dados.set(k, v) } as unknown as Storage;
    dados.set('justa-de-ferro/save-v1', JSON.stringify({ versao: 3, moedas: 12345, possui: [...Object.values(EQUIPAMENTO_INICIAL), removido, 'elmo-01-5'], equipado: { ...EQUIPAMENTO_INICIAL, elmo: anterior }, liga: 12, posicao: 3, vitorias: 7, derrotas: 2 }));
    const save = new Save(armazenamento);
    const esperado = anterior === removido ? ELMO_INICIAL : anterior;
    expect(ITENS.some(i => i.id === removido)).toBe(false);
    expect(save.dados.equipado.elmo).toBe(esperado);
    expect(save.dados.possui).not.toContain(removido);
    expect(save.possui('elmo-01-5')).toBe(true);
    expect([save.dados.moedas, save.dados.liga, save.dados.posicao, save.dados.vitorias, save.dados.derrotas]).toEqual([12345, 12, 3, 7, 2]);
    const salvo = JSON.parse(dados.get('justa-de-ferro/save-v1')!);
    expect(salvo.equipado.elmo).toBe(esperado);
    expect(salvo.possui).not.toContain(removido);
    }
  });

  test('cavalo: Corredor arranca mais, Destrier é mais veloz e leva mais peso; peso demais tira arrancada', () => {
    const [corredor, corcel, destrier] = ['cavalo-01-1', 'cavalo-01-2', 'cavalo-01-3'].map(item);
    expect(corredor.perfil).toBe('corredor');
    expect(destrier.perfil).toBe('destrier');
    expect(corredor.stats.arrancada).toBeGreaterThan(corcel.stats.arrancada);
    expect(corcel.stats.arrancada).toBeGreaterThan(destrier.stats.arrancada);
    expect(destrier.stats.velocidade).toBeGreaterThan(corredor.stats.velocidade);
    expect(destrier.carga!).toBeGreaterThan(corredor.carga!);
    // mais arrancada = sai mais rápido e acelera mais
    const zero = { ataque: 0, defesa: 0, velocidade: 0, arrancada: 0 };
    expect(fatorArrancada(c, { ...zero, arrancada: 40 }, 'nenhum')).toBeGreaterThan(fatorArrancada(c, { ...zero, arrancada: 10 }, 'nenhum'));
    expect(fatorArrancada(c, { ...zero, arrancada: 10 }, 'arrancada')).toBeGreaterThan(fatorArrancada(c, { ...zero, arrancada: 10 }, 'nenhum'));
    // armadura mais pesada do catálogo com o cavalo inicial passa da carga e perde arrancada
    const pesadas = ITENS.filter((i) => i.slot === 'armadura' && i.categoria === 15).sort((a, b) => b.peso! - a.peso!);
    const escudoPesado = ITENS.filter((i) => i.slot === 'escudo' && i.categoria === 15).sort((a, b) => b.peso! - a.peso!)[0];
    const f = fichaDoEquipamento({ ...EQUIPAMENTO_INICIAL, armadura: pesadas[0].id, escudo: escudoPesado.id });
    expect(f.pesoCorpo).toBeGreaterThan(f.carga);
    expect(f.stats.arrancada).toBeLessThan(f.arrancadaCavalo);
    // e o pesado é mais forte que o leve da mesma categoria
    const leve = [...pesadas].sort((a, b) => a.peso! - b.peso!)[0];
    expect(pesadas[0].peso!).toBeGreaterThan(leve.peso!);
  });

  test('lança: pesada bate mais forte (mesma categoria)', () => {
    const lancas = ITENS.filter((i) => i.slot === 'lanca' && i.categoria === 8);
    const maisPesada = [...lancas].sort((a, b) => b.peso! - a.peso!)[0];
    const maisLeve = [...lancas].sort((a, b) => a.peso! - b.peso!)[0];
    expect(maisPesada.peso!).toBeGreaterThan(maisLeve.peso!);
    for (const l of lancas) expect(l.peso!).toBeGreaterThanOrEqual(1);
  });

  test('renome: vitória sobe, derrota desce, mais renome = ganho menor; níveis', () => {
    const base: EntradaEspolios = { ...vitoria, liga: 0, posicao: 0, revanche: false, campeaoPrimeiraVez: false, renome: 0 };
    const rng = createSeededRandom(3);
    const v = calcularEspolios(c, { ...base, derrubouOponente: true, golpesNoElmo: 1 }, rng);
    expect(v.renomeDepois).toBe(c.renome.vitoria + c.renome.porDerrubada + c.renome.porGolpeNoElmo);
    const d = calcularEspolios(c, { ...base, ...derrota, renome: 50 }, rng);
    expect(d.renomeDepois).toBeLessThan(50);
    const caiu = calcularEspolios(c, { ...base, ...derrota, foiDerrubado: true, renome: 50 }, rng);
    expect(caiu.renomeDepois).toBeLessThan(d.renomeDepois);
    // nunca abaixo de zero
    expect(calcularEspolios(c, { ...base, ...derrota, renome: 0 }, rng).renomeDepois).toBe(0);
    // saturação: famoso ganha menos por vitória
    const famoso = calcularEspolios(c, { ...base, renome: 900 }, rng);
    expect(famoso.renomeDepois - 900).toBeLessThan(c.renome.vitoria);
    // revanche: quase nada de renome; perder para quem já venceu dói mais
    expect(calcularEspolios(c, { ...base, revanche: true }, rng).renomeDepois).toBe(c.renome.revancheVencida);
    expect(calcularEspolios(c, { ...base, ...derrota, revanche: true, renome: 100 }, rng).renomeDepois).toBeLessThan(d.renomeDepois + 50);
    expect(nivelRenome(c, 0)).toBe(0);
    expect(nivelRenome(c, c.renome.nivel2)).toBe(2);
    expect(nivelRenome(c, c.renome.maximo)).toBe(4);
  });

  test('espólios: nem sempre cai prêmio; revanche paga pouco; derrota quase nunca dá prêmio', () => {
    const base: EntradaEspolios = { ...vitoria, liga: 3, posicao: 2, revanche: false, campeaoPrimeiraVez: false, renome: 0 };
    const rng = createSeededRandom(99);
    const n = 4000;
    let comPremio = 0;
    let itens = 0;
    let premioDerrota = 0;
    for (let i = 0; i < n; i++) {
      const e = calcularEspolios(c, base, rng);
      if (e.premios.length) comPremio++;
      if (e.premios.some((p) => p.tipo === 'item')) itens++;
      if (calcularEspolios(c, { ...base, ...derrota }, rng).premios.length) premioDerrota++;
    }
    const total = c.espolios.chanceImpulso + c.espolios.chanceBolsaNobre + c.espolios.chanceItem;
    expect(comPremio / n).toBeGreaterThan(total - 0.04);
    expect(comPremio / n).toBeLessThan(total + 0.04);
    expect(comPremio).toBeLessThan(n);
    expect(itens / n).toBeLessThan(c.espolios.chanceItem + 0.02);
    expect(premioDerrota / n).toBeLessThan(c.espolios.chanceConsolacao + 0.03);
    const normal = calcularEspolios(c, base, createSeededRandom(1));
    const revanche = calcularEspolios(c, { ...base, revanche: true }, createSeededRandom(1));
    expect(revanche.moedasBase).toBeLessThan(normal.moedasBase * 0.5);
    // renome alto dá bolsa extra
    expect(calcularEspolios(c, { ...base, renome: c.renome.nivel3 }, createSeededRandom(1)).moedasRenome).toBeGreaterThan(0);
  });

  test('bolsa de impulsos: começa com alguns, gasta 1 por luta, não gasta o que não tem; save antigo ganha a bolsa', () => {
    const { save, armazenamento, dados } = saveNaMemoria();
    expect(save.dados.impulsos.forca).toBe(c.impulsos.iniciais);
    expect(save.gastarImpulso('forca')).toBe(true);
    expect(save.dados.impulsos.forca).toBe(c.impulsos.iniciais - 1);
    while (save.dados.impulsos.forca > 0) save.gastarImpulso('forca');
    expect(save.gastarImpulso('forca')).toBe(false);
    expect(save.gastarImpulso('nenhum')).toBe(true);
    expect(new Save(armazenamento).dados.impulsos.forca).toBe(0);
    // save sem renome/impulsos (antes desta versão)
    dados.set('justa-de-ferro/save-v1', JSON.stringify({ versao: 3, moedas: 500, possui: Object.values(EQUIPAMENTO_INICIAL), equipado: EQUIPAMENTO_INICIAL, liga: 2, posicao: 1, trofeus: [] }));
    const antigo = new Save(armazenamento);
    expect(antigo.dados.moedas).toBe(500);
    expect(antigo.dados.renome).toBe(0);
    expect(antigo.dados.impulsos.arrancada).toBe(c.impulsos.iniciais);
  });

  test('derrota tira renome; revanche vencida quase não paga', () => {
    const { save } = saveNaMemoria();
    save.dados.renome = 100;
    save.registrarPartida(derrota, 0, 0);
    expect(save.dados.renome).toBeLessThan(100);
    for (let p = 0; p < 3; p++) save.registrarPartida(vitoria, 0, p);
    const normal = save.registrarPartida(vitoria, 0, 3);
    const revanche = save.registrarPartida(vitoria, 0, 0);
    expect(revanche.espolios!.revanche).toBe(true);
    expect(revanche.espolios!.moedasBase).toBeLessThan(normal.espolios!.moedasBase);
  });

  test('oponente: campeão sempre usa impulso; o resto às vezes; sempre o mesmo para a mesma luta', () => {
    for (let l = 0; l < 10; l++) expect(oponente(l, 7).impulso).not.toBe('nenhum');
    const comuns = Array.from({ length: 40 }, (_, l) => oponente(l, 6).impulso);
    expect(comuns.some((i) => i === 'nenhum')).toBe(true);
    expect(oponente(5, 6).impulso).toBe(oponente(5, 6).impulso);
    expect(oponente(0, 0).impulso).toBe('nenhum');
  });

  test('personagem: valida, corta excessos e recusa sem nome', () => {
    expect(validarPersonagem({ ...PERSONAGEM_PADRAO, nome: '   ' })).toBeNull();
    expect(validarPersonagem(null)).toBeNull();
    const p = validarPersonagem({
      nome: 'Afonso Henriques de Tal e Coisa e Mais',
      casa: 'Casa de Valdoria',
      lema: 'x',
      brasao: { primaria: 'vermelho', secundaria: '#e8c547', padrao: 'xadrez', figura: 'unicornio' },
      aparencia: { altura: 9, largura: -2 },
    })!;
    expect(p.nome.length).toBeLessThanOrEqual(20);
    expect(p.brasao.primaria).toMatch(/^#[0-9a-f]{6}$/i);
    expect(p.brasao.padrao).toBe('liso');
    expect(p.brasao.figura).toBe('nenhuma');
    expect(p.aparencia.altura).toBe(ALTURA.max);
    expect(p.aparencia.largura).toBe(LARGURA.min);
    expect(p.aparencia.cabeca).toBe('masculino');
    expect(validarPersonagem({ ...p, aparencia: { ...p.aparencia, cabeca: 'feminino' } })!.aparencia.cabeca).toBe('feminino');
    expect(validarPersonagem({ ...p, aparencia: { ...p.aparencia, cabeca: 'invalido' } })!.aparencia.cabeca).toBe('masculino');
    expect(nomeCompleto({ ...p, nome: 'Afonso', casa: 'Casa Montargil' })).toBe('Afonso de Montargil');
    expect(nomeCompleto({ ...p, nome: 'Duarte', casa: 'Casa de Solmar' })).toBe('Duarte de Solmar');
    for (const casa of CASAS) expect(validarPersonagem({ ...PERSONAGEM_PADRAO, nome: 'A', casa: casa.nome, brasao: casa.brasao })?.brasao).toEqual(casa.brasao);
  });

  test('save antigo (v1) continua valendo (progresso vira a liga 1) e ganha personagem vazio; personagem novo é salvo', () => {
    const dados = new Map<string, string>();
    const armazenamento = {
      getItem: (k: string) => dados.get(k) ?? null,
      setItem: (k: string, v: string) => void dados.set(k, v),
    } as unknown as Storage;
    const equipado = { ...EQUIPAMENTO_INICIAL };
    dados.set('justa-de-ferro/save-v1', JSON.stringify({ versao: 1, moedas: 777, possui: Object.values(equipado), equipado, liga: 2, vitorias: 3, derrotas: 1 }));
    const save = new Save(armazenamento);
    expect(save.dados.personagem).toBeNull();
    expect(save.dados.moedas).toBe(777);
    expect(save.dados.liga).toBe(0);
    expect(save.dados.posicao).toBe(2);
    expect(save.definirPersonagem({ ...PERSONAGEM_PADRAO, nome: 'Beatriz' })).toBe(true);
    const relido = new Save(armazenamento);
    expect(relido.dados.personagem?.nome).toBe('Beatriz');
    expect(relido.dados.versao).toBe(3);
    expect(relido.dados.moedas).toBe(777);
  });

  test('vila: áreas dentro da pintura, placas dentro da área e toda loja vende algo', () => {
    expect(new Set(LOCAIS.map((l) => l.id)).size).toBe(LOCAIS.length);
    for (const l of LOCAIS) {
      const [x, y, w, h] = l.area;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(100);
      expect(y + h).toBeLessThanOrEqual(100);
      expect(l.placa[0]).toBeGreaterThanOrEqual(x);
      expect(l.placa[0]).toBeLessThanOrEqual(x + w);
      if (l.acao === 'loja') expect(l.slots?.length).toBeGreaterThan(0);
    }
    const vendidos = new Set(LOCAIS.flatMap((l) => l.slots ?? []));
    for (const slot of SLOTS) expect(vendidos.has(slot)).toBe(true);
  });
});
