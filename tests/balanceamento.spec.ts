/**
 * Teste-robô de balanceamento: joga milhares de partidas simuladas com o
 * balanceamento de public/config/balanceamento.json e confere se o jogo está
 * na faixa de dificuldade combinada. Mostra uma tabela no terminal.
 *
 *   npx playwright test tests/balanceamento.spec.ts --project=desktop-chrome
 */
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import { BALANCEAMENTO_PADRAO, definirBalanceamento, mesclarBalanceamento } from '../src/config/balanceamento';
import { fichaDoEquipamento, EQUIPAMENTO_INICIAL } from '../src/data/equipamentos';
import { oponente } from '../src/data/ligas';
import { chanceDeVitoria } from '../src/game/simulacao';
import { simularCampanha } from '../src/game/campanha';
import { createSeededRandom } from '../src/utils/random';

const json = JSON.parse(fs.readFileSync('public/config/balanceamento.json', 'utf8'));
const c = mesclarBalanceamento(BALANCEAMENTO_PADRAO, json);

test.describe('balanceamento (sem navegador)', () => {
  test.beforeAll(() => definirBalanceamento(c));
  test.afterAll(() => definirBalanceamento(structuredClone(BALANCEAMENTO_PADRAO)));

  test('primeira luta: iniciante perde às vezes, jogador bom quase sempre vence', () => {
    const f = fichaDoEquipamento(EQUIPAMENTO_INICIAL);
    const rng = createSeededRandom(7);
    const op = oponente(0, 0);
    const taxa = (h: number) => chanceDeVitoria(c, { stats: f.stats, impulso: 'nenhum', habilidade: h, pesoLanca: f.pesoLanca }, op, 1500, rng);
    const [ini, med, bom] = [taxa(0.2), taxa(0.5), taxa(0.85)];
    console.log(`1ª luta — iniciante ${(ini * 100).toFixed(0)}% · médio ${(med * 100).toFixed(0)}% · bom ${(bom * 100).toFixed(0)}%`);
    expect(ini).toBeGreaterThan(0.3);
    expect(med).toBeGreaterThan(ini);
    expect(bom).toBeGreaterThan(med);
  });

  test('campanha: leva tempo, mas um jogador médio avança', () => {
    test.setTimeout(120_000);
    const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const resumo: Record<number, { vitoria: number; lutas: number; maiorDerrota: number }> = {};
    for (const h of [0.5, 0.8]) {
      const rel = simularCampanha(h, 10, 11);
      resumo[h] = { vitoria: media(rel.map((r) => r.taxaVitoria)), lutas: media(rel.map((r) => r.lutas)), maiorDerrota: Math.min(...rel.map((r) => r.taxaVitoria)) };
      console.log(`\nJogador ${h === 0.5 ? 'médio' : 'bom'} (habilidade ${h})`);
      console.log('cat | lutas | vence o próximo | vence o campeão | moedas | compras | renome | atq/def/vel/arr');
      for (const r of rel) {
        console.log(
          `${String(r.categoria + 1).padStart(3)} | ${String(r.lutas).padStart(5)} | ${(r.taxaVitoria * 100).toFixed(0).padStart(14)}% | ${(r.taxaCampeao * 100).toFixed(0).padStart(14)}% | ${String(r.moedasGanhas).padStart(6)} | ${String(r.compras).padStart(7)} | ${String(r.renomeFinal).padStart(6)} | ${r.stats.ataque}/${r.stats.defesa}/${r.stats.velocidade}/${r.stats.arrancada}`,
        );
      }
      expect(rel.length).toBe(10);
    }
    // Metas (artifacts/proposta-equilibrio.md): médio vence ~55–65% e leva ~50–100 lutas por categoria;
    // o bom vence mais, mas não 100%; ninguém trava (nenhuma categoria abaixo de 35%).
    const medio = resumo[0.5];
    const bom = resumo[0.8];
    expect(medio.vitoria).toBeGreaterThan(0.5);
    expect(medio.vitoria).toBeLessThan(0.72);
    expect(medio.lutas).toBeGreaterThan(50);
    expect(medio.lutas).toBeLessThan(110);
    expect(medio.maiorDerrota).toBeGreaterThan(0.35);
    expect(bom.vitoria).toBeGreaterThan(medio.vitoria + 0.1);
    expect(bom.vitoria).toBeLessThan(0.95);
  });
});
