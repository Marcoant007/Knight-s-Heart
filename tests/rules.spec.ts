import { expect, test } from '@playwright/test';
import { BALANCEAMENTO_PADRAO, mesclarBalanceamento } from '../src/config/balanceamento';
import { EQUIPAMENTO_INICIAL, ITENS, SLOTS, somarStats } from '../src/data/equipamentos';
import {
  aceleracaoDoMedidor,
  avaliarTravamento,
  bonusDeArrancada,
  faixaDoMedidor,
  golpeDaIA,
  moedasDaPartida,
  raioAlvoM,
  resolverGolpe,
  type EntradaGolpe,
} from '../src/game/rules';
import { createSeededRandom } from '../src/utils/random';
import { ALTURA, CASAS, LARGURA, nomeCompleto, PERSONAGEM_PADRAO, validarPersonagem } from '../src/data/personagem';
import { LOCAIS } from '../src/data/vila';
import { Save } from '../src/systems/Save';
import { CATEGORIAS, infoLiga, LIGAS_POR_CATEGORIA, oponente, oponentesDaLiga, OPONENTES_POR_LIGA, TOTAL_LIGAS } from '../src/data/ligas';
import fs from 'node:fs';

const c = structuredClone(BALANCEAMENTO_PADRAO);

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

  test('golpe limpo na cabeça derruba um igual; no escudo não', () => {
    expect(resolverGolpe(c, { ...golpeBase, zona: 'cabeca' }).derrubou).toBe(true);
    expect(resolverGolpe(c, { ...golpeBase, zona: 'escudo' }).derrubou).toBe(false);
    expect(resolverGolpe(c, { ...golpeBase, zona: null, qualidade: 0 }).acertou).toBe(false);
  });

  test('quem erra o próprio golpe fica mais fácil de derrubar', () => {
    const firme = resolverGolpe(c, { ...golpeBase, alvoErrou: false });
    const desequilibrado = resolverGolpe(c, { ...golpeBase, alvoErrou: true });
    expect(desequilibrado.razao).toBeGreaterThan(firme.razao);
  });

  test('IA é determinística com a mesma semente', () => {
    const a = golpeDaIA(0.6, createSeededRandom(42));
    const b = golpeDaIA(0.6, createSeededRandom(42));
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
    save.registrarPartida(true, 10, 0, 3); // fora de ordem: não avança
    expect(save.dados.posicao).toBe(0);
    for (let p = 0; p < 7; p++) expect(save.registrarPartida(true, 10, 0, p).campeao).toBe(false);
    expect(save.dados.posicao).toBe(7);
    const antes = save.dados.moedas;
    const r = save.registrarPartida(true, 10, 0, 7, new Date('2026-12-01T12:00:00Z'));
    expect(r.campeao).toBe(true);
    expect(r.premio).toBeGreaterThan(0);
    expect(save.dados.moedas).toBe(antes + 10 + r.premio);
    expect(save.dados).toMatchObject({ liga: 1, posicao: 0, trofeus: [{ liga: 0, data: '2026-12-01' }] });
    // revanche contra o campeão antigo não dá outro troféu
    expect(save.registrarPartida(true, 10, 0, 7).campeao).toBe(false);
    expect(new Save(armazenamento).dados.trofeus).toHaveLength(1);
  });

  test('tabela de equipamentos: um item inicial grátis por slot e ids únicos', () => {
    expect(new Set(ITENS.map((i) => i.id)).size).toBe(ITENS.length);
    for (const slot of SLOTS) {
      const inicial = ITENS.find((i) => i.id === EQUIPAMENTO_INICIAL[slot]);
      expect(inicial?.slot).toBe(slot);
      expect(inicial?.preco).toBe(0);
    }
    expect(somarStats(Object.values(EQUIPAMENTO_INICIAL))).toEqual({ ataque: 10, defesa: 10, velocidade: 10 });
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
      const total = (it: (typeof ITENS)[number]) => it.stats.ataque + it.stats.defesa + it.stats.velocidade;
      for (let n = 1; n < doSlot.length; n++) expect(doSlot[n].preco).toBeGreaterThanOrEqual(doSlot[n - 1].preco);
      // cada forma tem um perfil (leve/pesado), então item a item varia; a média por categoria sempre sobe
      const media = (cat: number) => {
        const l = doSlot.filter((i) => i.categoria === cat);
        return l.reduce((s, i) => s + total(i), 0) / l.length;
      };
      for (let cat = 1; cat < CATEGORIAS.length; cat++) expect(media(cat)).toBeGreaterThan(media(cat - 1));
      // dentro de uma categoria os itens não podem ser todos iguais
      if (esperado[slot] > 3) expect(new Set(doSlot.filter((i) => i.categoria === 0).map((i) => JSON.stringify(i.stats))).size).toBeGreaterThanOrEqual(3);
      // o 1º item à venda é melhor que o inicial; o último acompanha o campeão final
      const inicial = ITENS.find((i) => i.id === EQUIPAMENTO_INICIAL[slot])!;
      expect(total(doSlot[0])).toBeGreaterThan(total(inicial));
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
