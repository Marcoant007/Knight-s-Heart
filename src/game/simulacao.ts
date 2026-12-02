/**
 * Simulador de balanceamento (sem Three.js, sem DOM): joga partidas inteiras só
 * com as regras, com um "jogador modelo" de habilidade 0 a 1. Serve para medir
 * se o jogo está fácil ou difícil demais quando os números do balanceamento mudam.
 *
 * Usado em tests/rules.spec.ts (teste "balanceamento"). O jogador modelo é uma
 * aproximação: não substitui jogar de verdade, mas mostra a TENDÊNCIA.
 */
import type { Balanceamento } from '../config/balanceamento';
import type { Stats } from '../data/equipamentos';
import type { Oponente } from '../data/oponentes';
import {
  bonusDeArrancada,
  clamp01,
  fatorArrancada,
  golpeDaIA,
  miraDeHabilidade,
  resolverGolpe,
  velocidadeMaxima,
  type Impulso,
  type ResultadoPartida,
  type Zona,
} from './rules';

export type JogadorModelo = {
  stats: Stats;
  impulso: Impulso;
  /** 0 = iniciante, 0,5 = médio, 1 = muito bom. */
  habilidade: number;
  /** Peso da lança (mira mais difícil quando pesada). */
  pesoLanca: number;
};

export type PartidaSimulada = ResultadoPartida & { golpesNoElmo: number; acertos: number };

const DT = 1 / 30;
const VELOCIDADE_MINIMA = 2;

/** Velocidades dos dois quando a mira abre (a carga inteira, passo a passo). */
export function simularCarga(c: Balanceamento, j: JogadorModelo, op: Oponente, rng: () => number): { vJ: number; vO: number } {
  const vMaxJ = velocidadeMaxima(c, j.stats, j.impulso);
  const vMaxO = velocidadeMaxima(c, op.stats, op.impulso) * (0.85 + 0.15 * op.ritmo);
  const fJ = fatorArrancada(c, j.stats, j.impulso);
  const fO = fatorArrancada(c, op.stats, op.impulso);
  const reacaoJ = c.largada.reacaoPerfeita + (1 - j.habilidade) * 0.35 + rng() * 0.12;
  const reacaoO = Math.max(0.12, op.reacao * (0.75 + 0.5 * rng()));
  // Quanto do tempo o jogador mantém o medidor na faixa verde.
  const verde = 0.35 + 0.55 * j.habilidade;
  const aJ = fJ * (verde * c.aceleracao.aceleracaoNaVerde + (1 - verde) * c.aceleracao.aceleracaoForaDaVerde);
  const aO = c.aceleracao.aceleracaoNaVerde * (0.5 + 0.5 * op.ritmo) * fO;
  let zJ = c.pista.distanciaLargada;
  let zO = -c.pista.distanciaLargada;
  let vJ = 0;
  let vO = 0;
  for (let t = 0; t < 20 && zJ - zO > c.pista.distanciaInicioMira; t += DT) {
    if (t >= reacaoJ) vJ = vJ === 0 ? Math.max(VELOCIDADE_MINIMA, bonusDeArrancada(c, reacaoJ) * fJ) : Math.min(vMaxJ, vJ + aJ * DT);
    if (t >= reacaoO) vO = vO === 0 ? Math.max(VELOCIDADE_MINIMA, bonusDeArrancada(c, reacaoO) * fO) : Math.min(vMaxO, vO + aO * DT);
    zJ -= vJ * DT;
    zO += vO * DT;
  }
  return { vJ, vO };
}

/** Golpe do jogador modelo: acerto, zona e qualidade pela habilidade e pelo peso da lança. */
export function golpeDoJogador(c: Balanceamento, j: JogadorModelo, rng: () => number): { zona: Zona | null; qualidade: number; bonusTarde: number } {
  const h = j.habilidade;
  const pesoExtra = j.pesoLanca - c.equipamentos.pesoBaseLanca;
  // Lança pesada: mira atrasada e balançando = erra mais e pega pior.
  const penalidade = pesoExtra * (c.mira.balancoPorPesoLanca * 0.25 + c.mira.inerciaPorPesoLanca * 1.2);
  const chance = clamp01(0.62 + 0.33 * h - penalidade);
  if (rng() > chance) return { zona: null, qualidade: 0, bonusTarde: 0 };
  const r = rng();
  const pCabeca = clamp01(0.15 + 0.45 * h - penalidade);
  const zona: Zona = r < pCabeca ? 'cabeca' : r < pCabeca + 0.45 ? 'peito' : 'escudo';
  // Mesma regra de mira da IA (miraDeHabilidade): habilidade igual = golpe igual.
  const mira = miraDeHabilidade(c, h, rng);
  return { zona, qualidade: clamp01(mira.qualidade - penalidade * 0.5), bonusTarde: mira.bonusTarde };
}

/** Uma partida inteira (passadas, desempate, derrubada encerra). */
export function simularPartida(c: Balanceamento, j: JogadorModelo, op: Oponente, rng: () => number): PartidaSimulada {
  let pj = 0;
  let po = 0;
  let golpesNoElmo = 0;
  let acertos = 0;
  let derrubouOponente = false;
  let foiDerrubado = false;
  const total = c.partida.passadas;
  for (let passada = 1; ; passada++) {
    const { vJ, vO } = simularCarga(c, j, op, rng);
    const gj = golpeDoJogador(c, j, rng);
    const gia = golpeDaIA(c, op.precisao, rng);
    const golpeJ = resolverGolpe(c, {
      ...gj,
      ataque: j.stats.ataque,
      velocidadeMs: vJ,
      impulsoAtacante: j.impulso,
      defesaAlvo: op.stats.defesa,
      impulsoAlvo: op.impulso,
      alvoErrou: !gia.zona,
      atacanteCaiu: false,
      sorteio: rng(),
    });
    const golpeO = resolverGolpe(c, {
      ...gia,
      ataque: op.stats.ataque,
      velocidadeMs: vO,
      impulsoAtacante: op.impulso,
      defesaAlvo: j.stats.defesa,
      impulsoAlvo: j.impulso,
      alvoErrou: !golpeJ.acertou,
      atacanteCaiu: golpeJ.derrubou,
      sorteio: rng(),
    });
    pj += golpeJ.pontos;
    po += golpeO.pontos;
    if (golpeJ.acertou) acertos++;
    if (golpeJ.zona === 'cabeca') golpesNoElmo++;
    derrubouOponente ||= golpeJ.derrubou;
    foiDerrubado ||= golpeO.derrubou;
    if (derrubouOponente || foiDerrubado) break;
    if (passada >= total && (pj !== po || passada - total >= c.partida.passadasExtrasMax)) break;
  }
  let vitoria: boolean;
  let empate = false;
  if (derrubouOponente && !foiDerrubado) vitoria = true;
  else if (foiDerrubado && !derrubouOponente) vitoria = false;
  else {
    vitoria = pj > po;
    empate = pj === po;
  }
  return { vitoria, empate, pontosJogador: pj, pontosOponente: po, derrubouOponente, foiDerrubado, golpesNoElmo, acertos };
}

/** Chance de vitória (0 a 1) em n partidas. */
export function chanceDeVitoria(c: Balanceamento, j: JogadorModelo, op: Oponente, n: number, rng: () => number): number {
  let v = 0;
  for (let i = 0; i < n; i++) if (simularPartida(c, j, op, rng).vitoria) v++;
  return v / n;
}
