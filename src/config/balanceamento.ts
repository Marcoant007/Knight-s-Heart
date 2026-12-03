/**
 * Valores PADRÃO de balanceamento. Para ajustar o jogo, NÃO edite este arquivo:
 * edite `public/config/balanceamento.json` e recarregue a página (F5).
 * Qualquer valor que faltar no JSON usa o padrão daqui.
 */
export const BALANCEAMENTO_PADRAO = {
  largada: {
    atrasoSinalMin: 1.0,
    atrasoSinalMax: 2.4,
    reacaoPerfeita: 0.18,
    reacaoLimite: 0.8,
    bonusArrancadaMs: 4.0,
    penalidadeQueimarSeg: 0.9,
  },
  aceleracao: {
    faixaVerdeInicio: 0.55,
    faixaVerdeFim: 0.8,
    zonaVermelhaInicio: 0.93,
    ganhoPorToque: 0.11,
    quedaPorSegundo: 0.42,
    aceleracaoNaVerde: 5.0,
    aceleracaoForaDaVerde: 1.8,
    freioNaVermelha: 4.0,
    atritoSemToque: 1.2,
  },
  cavalo: {
    velocidadeBaseMs: 11.0,
    msPorPontoVelocidade: 0.15,
    velocidadeReferenciaMs: 13.0,
    passadaMetros: 3.2,
    arrancadaBase: 0.85,
    arrancadaPorPonto: 0.01,
    perdaPorPesoExcedente: 0.06,
    arrancadaMinima: 0.35,
  },
  pista: {
    distanciaLargada: 42,
    distanciaInicioMira: 20,
    afastamentoDaBarreira: 0.9,
    comprimentoLanca: 4.0,
    empunhaduraLanca: 0.7,
  },
  mira: {
    raioInicialM: 1.0,
    raioFinalM: 0.12,
    raioMinimoPx: 10,
    curvaEncolhimento: 1.3,
    balancoMaxM: 0.09,
    camaraLentaMira: 0.35,
    bonusTravarTardeMax: 0.3,
    raioRelativoCabeca: 0.55,
    raioRelativoPeito: 0.8,
    raioRelativoEscudo: 1.0,
    qualidadeNaBorda: 0.3,
    inerciaPorPesoLanca: 0.025,
    balancoPorPesoLanca: 0.1,
  },
  impacto: {
    pontosCabeca: 3,
    pontosPeito: 2,
    pontosEscudo: 1,
    multiplicadorCabeca: 1.3,
    multiplicadorPeito: 1.0,
    multiplicadorEscudo: 0.6,
    limiarDerrubada: 1.4,
    variacaoAleatoria: 0.15,
    limiarQuebraLanca: 0.35,
    penalidadeDefesaAoErrar: 0.35,
    reducaoGolpeDeQuemCai: 0.5,
    impulsoRagdoll: 260,
    impulsoSemDerrubar: 60,
    hitstopMs: 90,
    tremorCamera: 0.6,
    tremorDerrubada: 0.9,
    socoFov: 7,
  },
  camaraLenta: {
    escala: 0.25,
    duracaoSeg: 2.4,
  },
  partida: {
    passadas: 3,
    passadasExtrasMax: 2,
  },
  economia: {
    moedasVitoria: 70,
    moedasDerrota: 10,
    moedasPorPonto: 5,
    bonusDerrubada: 25,
    multiplicadorPorLiga: 0.08,
    multiplicadorPorOponente: 0.04,
    premioCampeao: 3000,
    premioCampeaoPorLiga: 2000,
    moedasIniciais: 600,
  },
  ligas: {
    statsInicial: 10,
    statsFinal: 52,
    curvaStats: 0.6,
    variacaoEstilo: 0.18,
    bonusCampeao: 0.2,
    precisaoInicial: 0.4,
    precisaoFinal: 0.9,
    ritmoInicial: 0.6,
    ritmoFinal: 0.96,
    reacaoInicial: 0.45,
    reacaoFinal: 0.19,
  },
  equipamentos: {
    lancaInicial: 12,
    lancaFinal: 56,
    cavaloInicial: 12,
    cavaloFinal: 56,
    armaduraInicial: 7,
    armaduraFinal: 26,
    elmoInicial: 3,
    elmoFinal: 14,
    escudoInicial: 3,
    escudoFinal: 16,
    curvaStats: 0.6,
    precoElmo: 12,
    precoEscudo: 12,
    precoArmadura: 24,
    precoLanca: 24,
    precoCavalo: 36,
    precoItemMaisBarato: 0.7,
    precoAcompanhaPremio: 1,
    pesoBaseArmadura: 6,
    pesoBaseElmo: 3,
    pesoBaseEscudo: 4,
    pesoBaseLanca: 4,
    pesoPorPontoDeLeveza: 2,
    bonusPorPeso: 0.04,
    cargaCorredor: 12,
    cargaCorcel: 15,
    cargaDestrier: 20,
  },
  impulsos: {
    defesa: 0.25,
    velocidade: 0.1,
    forca: 0.25,
    arrancada: 0.3,
    iniciais: 1,
    chanceOponente: 0.35,
  },
  renome: {
    vitoria: 10,
    porDerrubada: 6,
    porGolpeNoElmo: 2,
    campeao: 30,
    revancheVencida: 1,
    derrota: -8,
    derrotaDerrubado: -14,
    derrotaParaQuemJaVenceu: -15,
    semNenhumAcerto: -3,
    maximo: 1000,
    nivel1: 100,
    nivel2: 250,
    nivel3: 500,
    nivel4: 800,
    bolsaNivel1: 0.05,
    bolsaNivel2: 0.1,
    bolsaNivel3: 0.2,
    bolsaNivel4: 0.3,
    descontoNivel2: 0.05,
    descontoNivel3: 0.1,
    descontoNivel4: 0.15,
    espolioPorNivel: 0.05,
    saturacao: 1,
  },
  espolios: {
    chanceImpulso: 0.3,
    chanceBolsaNobre: 0.1,
    chanceItem: 0.05,
    bolsaNobre: 0.5,
    chanceConsolacao: 0.1,
    revancheMoedas: 0.2,
    revancheEspolios: 0.5,
  },
  treino: {
    camaraLentaMiraExtra: 0.7,
    forcaMinimaParaGirar: 0.35,
    giroPorForca: 9.0,
  },
};

export type Balanceamento = typeof BALANCEAMENTO_PADRAO;

let atual: Balanceamento = structuredClone(BALANCEAMENTO_PADRAO);

/** Configuração em uso (padrão + o que veio do JSON). */
export function cfg(): Balanceamento {
  return atual;
}

/** Usado por testes e pelo painel ?debug. */
export function definirBalanceamento(valor: Balanceamento): void {
  atual = valor;
}

/**
 * Mescla um objeto vindo do JSON sobre os padrões. Ignora chaves que começam
 * com "_" (comentários), avisa sobre chaves desconhecidas e tipos errados.
 */
export function mesclarBalanceamento(base: Balanceamento, entrada: unknown, avisos: string[] = []): Balanceamento {
  const resultado = structuredClone(base) as Record<string, Record<string, number>>;
  if (!entrada || typeof entrada !== 'object') return resultado as unknown as Balanceamento;
  for (const [secao, valores] of Object.entries(entrada as Record<string, unknown>)) {
    if (secao.startsWith('_')) continue;
    if (!(secao in resultado)) {
      avisos.push(`seção desconhecida "${secao}"`);
      continue;
    }
    if (!valores || typeof valores !== 'object') continue;
    for (const [chave, valor] of Object.entries(valores as Record<string, unknown>)) {
      if (chave.startsWith('_')) continue;
      if (!(chave in resultado[secao])) {
        avisos.push(`chave desconhecida "${secao}.${chave}"`);
        continue;
      }
      if (typeof valor !== 'number' || !Number.isFinite(valor)) {
        avisos.push(`"${secao}.${chave}" precisa ser um número`);
        continue;
      }
      resultado[secao][chave] = valor;
    }
  }
  return resultado as unknown as Balanceamento;
}

export async function carregarBalanceamento(url = `${import.meta.env.BASE_URL}config/balanceamento.json`): Promise<string[]> {
  const avisos: string[] = [];
  try {
    const resposta = await fetch(url, { cache: 'no-store' });
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    const json: unknown = await resposta.json();
    atual = mesclarBalanceamento(BALANCEAMENTO_PADRAO, json, avisos);
  } catch (erro) {
    avisos.push(`não foi possível ler balanceamento.json (${String(erro)}); usando padrões`);
    atual = structuredClone(BALANCEAMENTO_PADRAO);
  }
  for (const aviso of avisos) console.warn(`[balanceamento] ${aviso}`);
  return avisos;
}
