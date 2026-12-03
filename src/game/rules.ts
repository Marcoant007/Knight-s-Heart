/**
 * Regras puras da justa: sem Three.js, sem DOM. Tudo determinístico dado o RNG.
 * Testado em tests/rules.spec.ts.
 */
import type { Balanceamento } from '../config/balanceamento';
import type { Stats } from '../data/equipamentos';

export type Zona = 'cabeca' | 'peito' | 'escudo';
export const ZONAS: Zona[] = ['cabeca', 'peito', 'escudo'];
export const NOME_ZONA: Record<Zona, string> = { cabeca: 'Elmo', peito: 'Peito', escudo: 'Escudo' };

export type Impulso = 'nenhum' | 'defesa' | 'velocidade' | 'forca' | 'arrancada';
export type ImpulsoReal = Exclude<Impulso, 'nenhum'>;
export const IMPULSOS: ImpulsoReal[] = ['arrancada', 'velocidade', 'forca', 'defesa'];
/** Nome e efeito de cada impulso (aparecem na bolsa e nos espólios). */
export const INFO_IMPULSO: Record<ImpulsoReal, { nome: string; efeito: string }> = {
  arrancada: { nome: 'Aveia de Corrida', efeito: '+arrancada na largada' },
  velocidade: { nome: 'Ferraduras Novas', efeito: '+velocidade máxima' },
  forca: { nome: 'Manopla Encerada', efeito: '+força no golpe' },
  defesa: { nome: 'Bênção do Capelão', efeito: '+defesa' },
};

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

/**
 * Quanto o cavalo sai e acelera (1 = normal). Multiplica o impulso da largada e
 * a aceleração do medidor. Vem da arrancada (cavalo menos a perda por peso).
 */
export function fatorArrancada(c: Balanceamento, stats: Stats, impulso: Impulso): number {
  const base = Math.max(0.2, c.cavalo.arrancadaBase + stats.arrancada * c.cavalo.arrancadaPorPonto);
  return impulso === 'arrancada' ? base * (1 + c.impulsos.arrancada) : base;
}

/**
 * Atributos "de ficha" com o impulso aplicado, para mostrar nas barras de
 * comparação. Força e defesa multiplicam o atributo; velocidade e arrancada
 * viram os pontos que dariam o mesmo cavalo (mesma velocidade máxima / mesma saída).
 */
export function statsComImpulso(c: Balanceamento, stats: Stats, impulso: Impulso): Stats {
  if (impulso === 'nenhum') return stats;
  const s = { ...stats };
  const cv = c.cavalo;
  if (impulso === 'forca') s.ataque = Math.round(stats.ataque * (1 + c.impulsos.forca));
  if (impulso === 'defesa') s.defesa = Math.round(stats.defesa * (1 + c.impulsos.defesa));
  if (impulso === 'velocidade') s.velocidade = Math.round((velocidadeMaxima(c, stats, 'velocidade') - cv.velocidadeBaseMs) / cv.msPorPontoVelocidade);
  if (impulso === 'arrancada') s.arrancada = Math.round((fatorArrancada(c, stats, 'arrancada') - cv.arrancadaBase) / cv.arrancadaPorPonto);
  return s;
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

/**
 * Qualidade e bônus de travar tarde de quem mira com esta habilidade (0 a 1).
 * Usa a MESMA regra do clique do jogador (avaliarTravamento): o quão longe do
 * centro do alvo o golpe pegou. Vale para a IA (habilidade = precisão) e para o
 * jogador modelo do simulador, então um rival de precisão 0,5 bate tão bem
 * quanto um jogador médio — e os stats dele passam a pesar de verdade.
 */
export function miraDeHabilidade(c: Balanceamento, habilidade: number, rng: () => number): { qualidade: number; bonusTarde: number } {
  const h = clamp01(habilidade);
  // Distância relativa ao centro do alvo: 0 = no meio, 1 = na borda.
  const rel = clamp01((1 - h) * (0.25 + 0.75 * rng()));
  const qualidade = 1 - (1 - c.mira.qualidadeNaBorda) * rel;
  const bonusTarde = c.mira.bonusTravarTardeMax * clamp01(0.25 + 0.6 * h * rng());
  return { qualidade, bonusTarde };
}

/** Golpe da IA: chance de acerto, zona e qualidade a partir da precisão. */
export function golpeDaIA(c: Balanceamento, precisao: number, rng: () => number): { zona: Zona | null; qualidade: number; bonusTarde: number } {
  // Mesmo um rival fraco quase sempre acerta alguma coisa (o escudo, ao menos):
  // ~76% no começo da campanha, ~94% no fim.
  const chance = 0.62 + 0.35 * precisao;
  if (rng() > chance) return { zona: null, qualidade: 0, bonusTarde: 0 };
  const r = rng();
  const pCabeca = 0.1 + 0.35 * precisao;
  const pPeito = 0.35;
  const zona: Zona = r < pCabeca ? 'cabeca' : r < pCabeca + pPeito ? 'peito' : 'escudo';
  return { zona, ...miraDeHabilidade(c, precisao, rng) };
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
  return crescimentoDoPremio(c, liga, e.lutaAcompanhaPremio) * (1 + e.multiplicadorPorOponente * posicao);
}

/**
 * Quanto o prêmio de campeão cresceu da 1ª liga até `liga` (liga 2 = 5000/3000…),
 * vezes `ritmo` (1 = mesmo ritmo; 0 = não cresce). Lutas e loja seguem esta curva.
 */
export function crescimentoDoPremio(c: Balanceamento, liga: number, ritmo = 1): number {
  const e = c.economia;
  return 1 + (e.premioCampeaoPorLiga / Math.max(1, e.premioCampeao)) * ritmo * liga;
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
  // premioCampeao é o valor da 1ª liga; cada liga seguinte soma premioCampeaoPorLiga (3k, 5k, 7k…).
  return Math.round(c.economia.premioCampeao + c.economia.premioCampeaoPorLiga * liga);
}

// ------------------------------------------------------------------ renome e espólios

/** Nomes dos níveis de renome (0 a 4). */
export const NIVEIS_RENOME = ['Desconhecido', 'Notado na Vila', 'Favorito do Povo', 'Herói do Torneio', 'Lenda Viva'];

export function nivelRenome(c: Balanceamento, renome: number): number {
  const r = c.renome;
  return renome >= r.nivel4 ? 4 : renome >= r.nivel3 ? 3 : renome >= r.nivel2 ? 2 : renome >= r.nivel1 ? 1 : 0;
}

/** Renome mínimo de um nível (para a barra "faltam X para o próximo"). */
export function limiarNivel(c: Balanceamento, nivel: number): number {
  const r = c.renome;
  return [0, r.nivel1, r.nivel2, r.nivel3, r.nivel4][Math.max(0, Math.min(4, nivel))];
}

/** Moedas extras por luta pelo renome (0,2 = +20%). */
export function bolsaDoRenome(c: Balanceamento, nivel: number): number {
  const r = c.renome;
  return [0, r.bolsaNivel1, r.bolsaNivel2, r.bolsaNivel3, r.bolsaNivel4][Math.max(0, Math.min(4, nivel))];
}

/** Desconto nas lojas pelo renome (0,1 = 10%). */
export function descontoDoRenome(c: Balanceamento, nivel: number): number {
  const r = c.renome;
  return [0, 0, r.descontoNivel2, r.descontoNivel3, r.descontoNivel4][Math.max(0, Math.min(4, nivel))];
}

export type EntradaEspolios = ResultadoPartida & {
  liga: number;
  posicao: number;
  /** Golpes do jogador que acertaram o elmo / que acertaram algo. */
  golpesNoElmo: number;
  acertos: number;
  /** Este oponente já tinha sido vencido antes (revanche). */
  revanche: boolean;
  /** Venceu o campeão da liga pela primeira vez. */
  campeaoPrimeiraVez: boolean;
  renome: number;
};

export type Premio =
  | { tipo: 'impulso'; impulso: ImpulsoReal }
  | { tipo: 'nobre'; moedas: number }
  /** Um item da loja; o Save escolhe qual (ou troca por moedas se não houver). */
  | { tipo: 'item' };

export type Espolios = {
  /** Prêmio da luta antes do renome. */
  moedasBase: number;
  /** Bônus do renome (bolsa). */
  moedasRenome: number;
  renomeAntes: number;
  renomeDepois: number;
  /** Por que o renome mudou: [texto, pontos]. */
  motivos: Array<[string, number]>;
  nivelAntes: number;
  nivelDepois: number;
  /** O que caiu além das moedas (vazio = nada desta vez). */
  premios: Premio[];
  revanche: boolean;
};

/**
 * Tudo o que a luta rende: moedas (com bônus de renome), mudança de renome e,
 * às vezes, um prêmio sorteado. Determinístico dado o rng.
 */
export function calcularEspolios(c: Balanceamento, e: EntradaEspolios, rng: () => number): Espolios {
  const r = c.renome;
  const esp = c.espolios;
  const nivelAntes = nivelRenome(c, e.renome);
  let moedasBase = moedasDaPartida(c, e, e.liga, e.posicao);
  if (e.revanche) moedasBase = Math.round(moedasBase * esp.revancheMoedas);
  const moedasRenome = Math.round(moedasBase * bolsaDoRenome(c, nivelAntes));

  const motivos: Array<[string, number]> = [];
  if (e.vitoria) {
    if (e.revanche) motivos.push(['Revanche vencida', r.revancheVencida]);
    else {
      motivos.push(['Vitória', r.vitoria]);
      if (e.derrubouOponente) motivos.push(['Derrubou o rival', r.porDerrubada]);
      if (e.golpesNoElmo > 0) motivos.push([`Golpe${e.golpesNoElmo > 1 ? 's' : ''} no elmo`, r.porGolpeNoElmo * e.golpesNoElmo]);
      if (e.campeaoPrimeiraVez) motivos.push(['Campeão da liga', r.campeao]);
    }
  } else if (!e.empate) {
    if (e.revanche) motivos.push(['Perdeu para quem já tinha vencido', r.derrotaParaQuemJaVenceu]);
    else if (e.foiDerrubado) motivos.push(['Derrota no chão', r.derrotaDerrubado]);
    else motivos.push(['Derrota', r.derrota]);
  }
  if (!e.vitoria && e.acertos === 0) motivos.push(['Nenhum golpe acertado', r.semNenhumAcerto]);
  // Saturação: quanto mais famoso, menos cada feito soma (as perdas não diminuem).
  // Assim o renome reflete a fase do jogador: para ficar no topo é preciso seguir vencendo.
  const fatorGanho = Math.max(0.05, 1 - r.saturacao * (e.renome / Math.max(1, r.maximo)));
  for (const m of motivos) if (m[1] > 0) m[1] = Math.max(1, Math.round(m[1] * fatorGanho));
  const delta = motivos.reduce((soma, [, v]) => soma + v, 0);
  const renomeDepois = Math.max(0, Math.min(r.maximo, Math.round(e.renome + delta)));

  // Sorteio do espólio (sempre consome 2 números do rng, para ficar estável).
  const sorte = rng();
  const escolha = rng();
  const premios: Premio[] = [];
  const impulsoSorteado = IMPULSOS[Math.min(IMPULSOS.length - 1, Math.floor(escolha * IMPULSOS.length))];
  if (e.vitoria) {
    const fatorRevanche = e.revanche ? esp.revancheEspolios : 1;
    const totalBase = esp.chanceImpulso + esp.chanceBolsaNobre + esp.chanceItem;
    const fatorRenome = totalBase > 0 ? (totalBase + r.espolioPorNivel * nivelAntes) / totalBase : 1;
    const f = fatorRevanche * fatorRenome;
    const pItem = esp.chanceItem * f;
    const pNobre = esp.chanceBolsaNobre * f;
    const pImpulso = esp.chanceImpulso * f;
    if (sorte < pItem) premios.push({ tipo: 'item' });
    else if (sorte < pItem + pNobre) premios.push({ tipo: 'nobre', moedas: Math.max(10, Math.round(moedasBase * esp.bolsaNobre)) });
    else if (sorte < pItem + pNobre + pImpulso) premios.push({ tipo: 'impulso', impulso: impulsoSorteado });
    if (e.campeaoPrimeiraVez && !premios.some((p) => p.tipo === 'item')) premios.unshift({ tipo: 'item' });
  } else if (!e.empate && sorte < esp.chanceConsolacao) {
    premios.push({ tipo: 'impulso', impulso: impulsoSorteado });
  }

  return {
    moedasBase,
    moedasRenome,
    renomeAntes: e.renome,
    renomeDepois,
    motivos,
    nivelAntes,
    nivelDepois: nivelRenome(c, renomeDepois),
    premios,
    revanche: e.revanche,
  };
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
