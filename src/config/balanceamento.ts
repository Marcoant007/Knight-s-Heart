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
  },
  impacto: {
    pontosCabeca: 3,
    pontosPeito: 2,
    pontosEscudo: 1,
    multiplicadorCabeca: 1.3,
    multiplicadorPeito: 1.0,
    multiplicadorEscudo: 0.6,
    limiarDerrubada: 1.15,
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
    moedasVitoria: 120,
    moedasDerrota: 30,
    moedasPorPonto: 10,
    bonusDerrubada: 60,
    multiplicadorPorLiga: 0.08,
    multiplicadorPorOponente: 0.04,
    premioCampeao: 300,
    moedasIniciais: 150,
  },
  ligas: {
    statsInicial: 8,
    statsFinal: 52,
    curvaStats: 0.6,
    variacaoEstilo: 0.18,
    bonusCampeao: 0.12,
    precisaoInicial: 0.28,
    precisaoFinal: 0.9,
    ritmoInicial: 0.55,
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
    precoElmo: 1.0,
    precoEscudo: 1.0,
    precoArmadura: 2.5,
    precoLanca: 2.5,
    precoCavalo: 4,
  },
  impulsos: {
    defesa: 0.25,
    velocidade: 0.1,
    forca: 0.25,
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
