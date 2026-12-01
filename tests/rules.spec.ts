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

  test('moedas: vitória paga mais e cresce com o nível', () => {
    const r = { vitoria: true, empate: false, pontosJogador: 4, pontosOponente: 2, derrubouOponente: false, foiDerrubado: false };
    expect(moedasDaPartida(c, r, 0)).toBeGreaterThan(moedasDaPartida(c, { ...r, vitoria: false }, 0));
    expect(moedasDaPartida(c, r, 3)).toBeGreaterThan(moedasDaPartida(c, r, 0));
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
});
