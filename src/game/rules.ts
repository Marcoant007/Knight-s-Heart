/**
 * Regras puras da justa: sem Three.js, sem DOM. Tudo determinístico dado o RNG.
 * Testado em tests/rules.spec.ts.
 */
import type { Balanceamento } from '../config/balanceamento';
import type { Stats } from '../data/equipamentos';

export type Zona = 'cabeca' | 'peito' | 'escudo';
export const ZONAS: Zona[] = ['cabeca', 'peito', 'escudo'];
export const NOME_ZONA: Record<Zona, string> = { cabeca: 'Elmo', peito: 'Peito', escudo: 'Escudo' };

export type Impulso = 'nenhum' | 'defesa' | 'velocidade' | 'forca';

export type FaixaMedidor = 'baixa' | 'verde' | 'alta' | 'vermelha';

export function faixaDoMedidor(c: Balanceamento, valor: number): FaixaMedidor {
  const a = c.aceleracao;
  if (valor >= a.zonaVermelhaInicio) return 'vermelha';
  if (valor > a.faixaVerdeFim) return 'alta';
  if (valor >= a.faixaVerdeInicio) return 'verde';
  return 'baixa';
}

/** Aceleração (m/s²) do cavalo dado o valor do medidor de ritmo. */
export function aceleracaoDoMedidor(c: Balanceamento, valor: number): number {
  const a = c.aceleracao;
  switch (faixaDoMedidor(c, valor)) {
    case 'vermelha':
      return -a.freioNaVermelha;
    case 'verde':
      return a.aceleracaoNaVerde;
    case 'alta':
      return a.aceleracaoForaDaVerde;
    case 'baixa': {
      const fracao = valor / Math.max(0.001, a.faixaVerdeInicio);
      return a.aceleracaoForaDaVerde * fracao - a.atritoSemToque * (1 - fracao);
    }
  }
}

export function velocidadeMaxima(c: Balanceamento, stats: Stats, impulso: Impulso): number {
  const base = c.cavalo.velocidadeBaseMs + stats.velocidade * c.cavalo.msPorPontoVelocidade;
  return impulso === 'velocidade' ? base * (1 + c.impulsos.velocidade) : base;
}

export function bonusDeArrancada(c: Balanceamento, reacaoSeg: number): number {
  const l = c.largada;
  const t = 1 - (reacaoSeg - l.reacaoPerfeita) / Math.max(0.001, l.reacaoLimite - l.reacaoPerfeita);
  return l.bonusArrancadaMs * clamp01(t);
}

/** Progresso da mira: 0 quando a mira abre, 1 no impacto. */
export function progressoMira(c: Balanceamento, distancia: number, distanciaImpacto: number): number {
  const inicio = c.pista.distanciaInicioMira;
  return clamp01((inicio - distancia) / Math.max(0.001, inicio - distanciaImpacto));
}

/** Raio do alvo em METROS sobre o corpo do rival (o HUD projeta para pixels). */
export function raioAlvoM(c: Balanceamento, progresso: number, zona: Zona): number {
  const m = c.mira;
  const t = Math.pow(clamp01(progresso), m.curvaEncolhimento);
  const base = m.raioInicialM + (m.raioFinalM - m.raioInicialM) * t;
  const rel = zona === 'cabeca' ? m.raioRelativoCabeca : zona === 'peito' ? m.raioRelativoPeito : m.raioRelativoEscudo;
  return base * rel;
}

export type AlvoTela = { zona: Zona; x: number; y: number; raio: number };

export type Travamento = { zona: Zona | null; qualidade: number; bonusTarde: number; progresso: number };

/**
 * Ao travar o golpe: qual zona foi atingida (a de menor distância relativa
 * dentro do raio) e a qualidade (1 no centro, qualidadeNaBorda na borda).
 */
export function avaliarTravamento(c: Balanceamento, mx: number, my: number, alvos: AlvoTela[], progresso: number): Travamento {
  let melhor: { zona: Zona; rel: number } | null = null;
  for (const alvo of alvos) {
    const rel = Math.hypot(mx - alvo.x, my - alvo.y) / Math.max(1, alvo.raio);
    if (rel <= 1 && (!melhor || rel < melhor.rel)) melhor = { zona: alvo.zona, rel };
  }
  const bonusTarde = c.mira.bonusTravarTardeMax * clamp01(progresso);
  if (!melhor) return { zona: null, qualidade: 0, bonusTarde, progresso };
  const borda = c.mira.qualidadeNaBorda;
  return { zona: melhor.zona, qualidade: 1 - (1 - borda) * melhor.rel, bonusTarde, progresso };
}

export type Golpe = {
  acertou: boolean;
  zona: Zona | null;
  qualidade: number;
  forca: number;
  razao: number;
  derrubou: boolean;
  quebrouLanca: boolean;
  pontos: number;
};

export type EntradaGolpe = {
  zona: Zona | null;
  qualidade: number;
  bonusTarde: number;
  ataque: number;
  velocidadeMs: number;
  impulsoAtacante: Impulso;
  defesaAlvo: number;
  impulsoAlvo: Impulso;
  /** O alvo errou o próprio golpe nesta passada (fica desequilibrado). */
  alvoErrou: boolean;
  /** O atacante foi derrubado no mesmo instante (golpe perde força). */
  atacanteCaiu: boolean;
  /** Número em [0,1) do RNG semeado. */
  sorteio: number;
};

export function multiplicadorZona(c: Balanceamento, zona: Zona): number {
  const i = c.impacto;
  return zona === 'cabeca' ? i.multiplicadorCabeca : zona === 'peito' ? i.multiplicadorPeito : i.multiplicadorEscudo;
}

export function pontosZona(c: Balanceamento, zona: Zona): number {
  const i = c.impacto;
  return zona === 'cabeca' ? i.pontosCabeca : zona === 'peito' ? i.pontosPeito : i.pontosEscudo;
}

export function resolverGolpe(c: Balanceamento, e: EntradaGolpe): Golpe {
  if (!e.zona || e.qualidade <= 0) {
    return { acertou: false, zona: null, qualidade: 0, forca: 0, razao: 0, derrubou: false, quebrouLanca: false, pontos: 0 };
  }
  const i = c.impacto;
  const ataque = e.ataque * (e.impulsoAtacante === 'forca' ? 1 + c.impulsos.forca : 1);
  let forca = ataque * (e.velocidadeMs / c.cavalo.velocidadeReferenciaMs) * e.qualidade * multiplicadorZona(c, e.zona) * (1 + e.bonusTarde);
  if (e.atacanteCaiu) forca *= i.reducaoGolpeDeQuemCai;
  let defesa = e.defesaAlvo * (e.impulsoAlvo === 'defesa' ? 1 + c.impulsos.defesa : 1);
  if (e.alvoErrou) defesa *= 1 - i.penalidadeDefesaAoErrar;
  const razao = forca / Math.max(0.001, defesa);
  const variacao = 1 + i.variacaoAleatoria * (e.sorteio * 2 - 1);
  const derrubou = razao * variacao > i.limiarDerrubada;
  return {
    acertou: true,
    zona: e.zona,
    qualidade: e.qualidade,
    forca,
    razao,
    derrubou,
    quebrouLanca: razao > i.limiarQuebraLanca,
    pontos: pontosZona(c, e.zona),
  };
}

/** Golpe da IA: chance de acerto, zona e qualidade a partir da precisão. */
export function golpeDaIA(precisao: number, rng: () => number): { zona: Zona | null; qualidade: number; bonusTarde: number } {
  const chance = 0.45 + 0.5 * precisao;
  if (rng() > chance) return { zona: null, qualidade: 0, bonusTarde: 0 };
  const r = rng();
  const pCabeca = 0.1 + 0.35 * precisao;
  const pPeito = 0.35;
  const zona: Zona = r < pCabeca ? 'cabeca' : r < pCabeca + pPeito ? 'peito' : 'escudo';
  const qualidade = 0.35 + 0.6 * precisao * (0.6 + 0.4 * rng());
  return { zona, qualidade: Math.min(1, qualidade), bonusTarde: 0.15 * precisao * rng() };
}

export type ResultadoPartida = {
  vitoria: boolean;
  empate: boolean;
  pontosJogador: number;
  pontosOponente: number;
  derrubouOponente: boolean;
  foiDerrubado: boolean;
};

/** Multiplicador de prêmio: cresce a cada liga e a cada oponente dentro dela. */
export function multiplicadorPremio(c: Balanceamento, liga: number, posicao: number): number {
  const e = c.economia;
  return (1 + e.multiplicadorPorLiga * liga) * (1 + e.multiplicadorPorOponente * posicao);
}

export function moedasDaPartida(c: Balanceamento, r: ResultadoPartida, liga: number, posicao: number): number {
  const e = c.economia;
  let base = r.vitoria ? e.moedasVitoria : e.moedasDerrota;
  base += r.pontosJogador * e.moedasPorPonto;
  if (r.derrubouOponente) base += e.bonusDerrubada;
  return Math.round(base * multiplicadorPremio(c, liga, posicao));
}

/** Bônus por vencer o campeão de uma liga pela primeira vez. */
export function premioDeCampeao(c: Balanceamento, liga: number): number {
  return Math.round(c.economia.premioCampeao * multiplicadorPremio(c, liga, 7));
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
