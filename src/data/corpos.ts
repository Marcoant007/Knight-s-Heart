import type { ParteId } from '../entities/Ragdoll';

/**
 * Corpos de cavaleiro em GLB "vestidos" nas cápsulas do ragdoll
 * (ver src/assets/CorpoArticulado.ts).
 *
 * Cada modelo vem de pé. `articulacoes` diz onde fica cada articulação NO
 * MODELO, em metros (+Y cima, +Z frente, +X = esquerda do cavaleiro), já com
 * `normalizar` aplicado. Para medir: `node scripts/foto-gabarito.mjs <glb>`
 * (grade de 0,1 m, frente e lado). `fim` da cabeça é só o topo da cabeça.
 *
 * Ajustes finos sem mexer em código:
 * - `escala`: tamanho do modelo em relação às cápsulas (≈ 0,51 ÷ comprimento do tronco no modelo).
 * - `remover`: caixas [min, max] — triângulos com centro dentro somem (armas, pontas de capa).
 * - `corte`: triângulos mais longe que isso (m) de qualquer osso somem.
 */
type V3 = [number, number, number];
export type Articulacao = { junta: V3; fim?: V3 };

export type DefCorpo = {
  caminho: string;
  /** Converte o GLB bruto para metros, pés em y≈−0,95 (só se vier em outra escala). */
  normalizar?: { escala: number; y: number; rotY?: number };
  escala: number;
  articulacoes: Record<ParteId, Articulacao>;
  /** 'material': braços/pernas separados por material (arms/legs/chest). 'geral': cápsula mais próxima. */
  candidatas: 'material' | 'geral';
  /** Garments can exclude anatomy they do not cover, e.g. a shirt never follows the head. */
  partes?: readonly ParteId[];
  pesosOriginais?: boolean;
  corteCabeca?: number;
  /** Limite traseiro do recorte em relação ao eixo da cabeça (preserva capas nos corpos antigos). */
  corteCabecaTras?: number;
  remover?: Array<[V3, V3]>;
  corte?: number;
  /**
   * O modelo já tem cabeça/elmo: não põe elmo da loja nem capuz.
   * Exceção: no jogador, se ele equipar um elmo comprado, a cabeça do modelo
   * some e o elmo da loja entra no lugar (ver `ELMO_DO_CORPO` em equipamentos.ts).
   */
  elmoProprio: boolean;
  /** Tinge o metal com a cor da armadura equipada (só o corpo do jogador). */
  tingir: boolean;
  /** Multiplica a cor base e o reflexo do ambiente (texturas muito escuras). */
  clarear: number;
  reflexo: number;
  /** Força metálica (0 a 1) no lugar da do modelo: aço polido fica preto no ambiente fraco da justa. */
  metal?: number;
  /**
   * Usa o PADRÃO de proporção (CorpoArticulado): membros esticados até o tamanho das
   * cápsulas e tronco alargado até os ombros do esqueleto. `largura` engorda/afina tudo.
   */
  padrao?: { largura?: number };
};

export const CORPOS: Record<string, DefCorpo> = {
  milanesa: {
    caminho:'models/armaduras/milanesa.glb', normalizar:{escala:1.9,y:0,rotY:-Math.PI/2}, escala:0.82,
    candidatas:'geral',elmoProprio:true,tingir:false,clarear:1,reflexo:1,
    articulacoes:{
      tronco:{junta:[0,0.04,0],fim:[0,0.66,0]},cabeca:{junta:[0,0.68,0],fim:[0,0.94,0]},
      bracoE:{junta:[0.24,0.60,0],fim:[0.50,0.50,0]},antebracoE:{junta:[0.50,0.50,0],fim:[0.73,0.43,0]},
      bracoD:{junta:[-0.24,0.60,0],fim:[-0.50,0.50,0]},antebracoD:{junta:[-0.50,0.50,0],fim:[-0.73,0.43,0]},
      coxaE:{junta:[0.12,0,0],fim:[0.14,-0.44,0.01]},canelaE:{junta:[0.14,-0.44,0.01],fim:[0.15,-0.87,-0.04]},
      coxaD:{junta:[-0.12,0,0],fim:[-0.14,-0.44,0.01]},canelaD:{junta:[-0.14,-0.44,0.01],fim:[-0.15,-0.87,-0.04]},
    },
  },
  crimson: {
    corteCabeca: 0.59,
    caminho: 'models/cavaleiros/crimson.glb', normalizar: { escala: 2, y: -0.95 }, escala: 0.86,
    candidatas: 'geral', elmoProprio: true, tingir: false, clarear: 1, reflexo: 1,
    corte: 0.27,
    remover: [[[-1, -1.1, -1], [1, -0.15, -0.13]], [[-1, -1.1, 0.22], [1, 0, 1]]],
    articulacoes: {
      tronco: { junta: [0, 0.04, 0], fim: [0, 0.64, 0] }, cabeca: { junta: [0, 0.66, 0], fim: [0, 0.94, 0] },
      bracoE: { junta: [0.27, 0.55, 0], fim: [0.43, 0.28, 0] }, antebracoE: { junta: [0.43, 0.28, 0], fim: [0.48, -0.04, 0.08] },
      bracoD: { junta: [-0.27, 0.55, 0], fim: [-0.43, 0.28, 0] }, antebracoD: { junta: [-0.43, 0.28, 0], fim: [-0.48, -0.04, 0.08] },
      coxaE: { junta: [0.15, 0, 0], fim: [0.26, -0.42, 0.03] }, canelaE: { junta: [0.26, -0.42, 0.03], fim: [0.34, -0.87, 0.03] },
      coxaD: { junta: [-0.15, 0, 0], fim: [-0.26, -0.42, 0.03] }, canelaD: { junta: [-0.26, -0.42, 0.03], fim: [-0.34, -0.87, 0.03] },
    },
  },
  // Armaduras baixadas do Sketchfab (CC-BY), poses assadas com scripts/assar-pose.mjs e
  // preparadas com `preparar-corpo.mjs --altura 1.9` (já em metros, pés em y = −0,95).
  // ARNÊS LISO (SlagPerch 3D): placas de aço lisas e saia curta de malha.
  arnesLiso: {
    corteCabecaTras: -0.4,
    caminho: 'models/cavaleiros/arnes_liso.glb', escala: 0.83, padrao: { largura: 0.88 }, corteCabeca: 0.62,
    remover: [[[-0.3, 0.7, -0.5], [0.3, 1.1, -0.05]]], // sobra do penacho atrás da cabeça
    candidatas: 'geral', elmoProprio: true, tingir: true, clarear: 2.2, reflexo: 2, metal: 0.4,
    articulacoes: {
      tronco: { junta: [0, 0.15, -0.035], fim: [0, 0.60, -0.035] }, cabeca: { junta: [0, 0.63, -0.04], fim: [0, 0.95, -0.04] },
      bracoE: { junta: [0.2, 0.5, 0], fim: [0.35, 0.27, -0.02] }, antebracoE: { junta: [0.35, 0.27, -0.02], fim: [0.39, -0.07, 0.05] },
      bracoD: { junta: [-0.2, 0.5, 0], fim: [-0.35, 0.27, -0.02] }, antebracoD: { junta: [-0.35, 0.27, -0.02], fim: [-0.39, -0.07, 0.05] },
      coxaE: { junta: [0.1, -0.02, 0], fim: [0.12, -0.41, 0.01] }, canelaE: { junta: [0.12, -0.41, 0.01], fim: [0.13, -0.87, -0.02] },
      coxaD: { junta: [-0.1, -0.02, 0], fim: [-0.12, -0.41, 0.01] }, canelaD: { junta: [-0.12, -0.41, 0.01], fim: [-0.13, -0.87, -0.02] },
    },
  },
  // CAVALEIRO ESCULTURA (by__Rx): aço com filetes de bronze, pose em A.
  escultura: {
    corteCabecaTras: -0.4,
    caminho: 'models/cavaleiros/cavaleiro_escultura.glb', escala: 0.85, padrao: {}, corteCabeca: 0.6,
    candidatas: 'geral', elmoProprio: true, tingir: true, clarear: 2.2, reflexo: 2, metal: 0.4,
    articulacoes: {
      tronco: { junta: [0, 0.12, 0], fim: [0, 0.6, 0] }, cabeca: { junta: [0, 0.61, 0], fim: [0, 0.95, 0] },
      bracoE: { junta: [0.24, 0.53, 0], fim: [0.43, 0.35, 0] }, antebracoE: { junta: [0.43, 0.35, 0], fim: [0.66, 0.08, 0.06] },
      bracoD: { junta: [-0.24, 0.53, 0], fim: [-0.43, 0.35, 0] }, antebracoD: { junta: [-0.43, 0.35, 0], fim: [-0.66, 0.08, 0.06] },
      coxaE: { junta: [0.12, -0.02, 0], fim: [0.13, -0.4, 0.02] }, canelaE: { junta: [0.13, -0.4, 0.02], fim: [0.16, -0.85, -0.03] },
      coxaD: { junta: [-0.12, -0.02, 0], fim: [-0.13, -0.4, 0.02] }, canelaD: { junta: [-0.13, -0.4, 0.02], fim: [-0.16, -0.85, -0.03] },
    },
  },
  // GUARDA DOURADO (DM-913): placas douradas, pose em T (a lança foi tirada no preparo).
  guardaDourado: {
    corteCabecaTras: -0.4,
    caminho: 'models/cavaleiros/guarda_dourado.glb', normalizar: { escala: 1, y: 0, rotY: Math.PI }, escala: 0.77, padrao: {}, corteCabeca: 0.64,
    candidatas: 'geral', elmoProprio: true, tingir: false, clarear: 1.9, reflexo: 2, metal: 0.4,
    articulacoes: {
      tronco: { junta: [0, -0.04, 0], fim: [0, 0.63, 0] }, cabeca: { junta: [0, 0.64, 0], fim: [0, 0.95, 0] },
      bracoE: { junta: [0.17, 0.53, 0], fim: [0.43, 0.52, 0] }, antebracoE: { junta: [0.43, 0.52, 0], fim: [0.88, 0.52, 0] },
      bracoD: { junta: [-0.17, 0.53, 0], fim: [-0.43, 0.52, 0] }, antebracoD: { junta: [-0.43, 0.52, 0], fim: [-0.88, 0.52, 0] },
      coxaE: { junta: [0.1, -0.06, 0], fim: [0.1, -0.45, 0.02] }, canelaE: { junta: [0.1, -0.45, 0.02], fim: [0.1, -0.87, 0] },
      coxaD: { junta: [-0.1, -0.06, 0], fim: [-0.1, -0.45, 0.02] }, canelaD: { junta: [-0.1, -0.45, 0.02], fim: [-0.1, -0.87, 0] },
    },
  },
  // REI ANTIGO (Pedro B. Goulart): arnês negro com faixas de ouro, calção e botas.
  reiAntigo: {
    corteCabecaTras: -0.4,
    caminho: 'models/cavaleiros/rei_antigo.glb', escala: 0.83, padrao: {}, corteCabeca: 0.62,
    candidatas: 'geral', elmoProprio: true, tingir: false, clarear: 1, reflexo: 1,
    articulacoes: {
      tronco: { junta: [0, 0.12, -0.12], fim: [0, 0.62, -0.10] }, cabeca: { junta: [0, 0.63, -0.085], fim: [0, 0.95, -0.085] },
      bracoE: { junta: [0.22, 0.52, -0.10], fim: [0.35, 0.25, -0.02] }, antebracoE: { junta: [0.35, 0.25, -0.02], fim: [0.39, -0.07, 0.18] },
      bracoD: { junta: [-0.22, 0.52, -0.10], fim: [-0.35, 0.25, -0.02] }, antebracoD: { junta: [-0.35, 0.25, -0.02], fim: [-0.38, -0.05, 0.18] },
      coxaE: { junta: [0.12, -0.02, -0.12], fim: [0.15, -0.45, -0.12] }, canelaE: { junta: [0.15, -0.45, -0.12], fim: [0.16, -0.87, -0.12] },
      coxaD: { junta: [-0.12, -0.02, -0.12], fim: [-0.15, -0.45, -0.12] }, canelaD: { junta: [-0.15, -0.45, -0.12], fim: [-0.16, -0.87, -0.12] },
    },
  },
  humano: {
    padrao: {},
    pesosOriginais: true,
    caminho: 'models/cavaleiros/corpo_humano.glb', escala: 0.9,
    candidatas: 'geral', elmoProprio: false, tingir: false, clarear: 1, reflexo: 0.5,
    articulacoes: {
      tronco: { junta: [0, 0, 0], fim: [0, 0.57, -0.03] },
      cabeca: { junta: [0, 0.57, -0.031], fim: [0, 0.64, -0.008] },
      bracoE: { junta: [0.203, 0.476, -0.054], fim: [0.343, 0.219, -0.031] },
      antebracoE: { junta: [0.343, 0.219, -0.031], fim: [0.491, 0.021, 0.03] },
      bracoD: { junta: [-0.203, 0.476, -0.054], fim: [-0.344, 0.219, -0.031] },
      antebracoD: { junta: [-0.344, 0.219, -0.031], fim: [-0.501, 0.007, 0.032] },
      coxaE: { junta: [0.125, -0.023, 0], fim: [0.164, -0.5, 0] },
      canelaE: { junta: [0.164, -0.5, 0], fim: [0.211, -0.968, -0.054] },
      coxaD: { junta: [-0.125, -0.023, 0], fim: [-0.164, -0.5, 0] },
      canelaD: { junta: [-0.164, -0.5, 0], fim: [-0.211, -0.968, -0.054] },
    },
  },
  talos: {
    caminho: 'models/cavaleiros/talos_corpo.glb',
    escala: 0.93,
    candidatas: 'material',
    elmoProprio: false,
    tingir: true,
    clarear: 2.4,
    reflexo: 1.8,
    articulacoes: {
      tronco: { junta: [0, 0.05, -0.06], fim: [0, 0.6, -0.08] },
      cabeca: { junta: [0, 0.6, -0.09] },
      bracoE: { junta: [0.19, 0.5, -0.1], fim: [0.37, 0.29, -0.1] },
      antebracoE: { junta: [0.37, 0.29, -0.1], fim: [0.52, 0.1, 0.14] },
      bracoD: { junta: [-0.19, 0.5, -0.1], fim: [-0.37, 0.29, -0.1] },
      antebracoD: { junta: [-0.37, 0.29, -0.1], fim: [-0.52, 0.1, 0.14] },
      coxaE: { junta: [0.1, 0.0, -0.05], fim: [0.16, -0.45, -0.06] },
      canelaE: { junta: [0.16, -0.45, -0.06], fim: [0.17, -0.88, -0.1] },
      coxaD: { junta: [-0.1, 0.0, -0.05], fim: [-0.16, -0.45, -0.06] },
      canelaD: { junta: [-0.16, -0.45, -0.06], fim: [-0.17, -0.88, -0.1] },
    },
  },

  // NOXARIEL (Atahan3D, CC-BY) — armadura negra e dourada de cruzes. Cavaleiro do jogador
  // (o mesmo arquivo da estátua "A Ceifadora Santa"). Veio com 1,3 m: normalizado.
  noxariel: {
    caminho: 'models/cenario/estatua_noxariel.glb',
    normalizar: { escala: 1.39, y: 0.05 },
    escala: 0.85,
    candidatas: 'geral',
    elmoProprio: true,
    tingir: true,
    clarear: 1.35,
    reflexo: 1.4,
    remover: [
      [[-1.3, 0.62, -1], [-0.16, 1.4, 1.5]], // lâmina da foice, no alto
      [[-1.3, -0.1, -1], [-0.53, 0.62, 1.5]], // curva da lâmina, à direita
      [[-0.8, -1.1, 0.4], [-0.38, 0.29, 1]], // cabo abaixo da mão
      [[-0.8, 0.45, 0.4], [-0.38, 1.4, 1]], // cabo acima da mão
      [[-1, -1.1, -1], [1, -0.05, 0.17]], // manto atrás das pernas
    ],
    corte: 0.16,
    articulacoes: {
      tronco: { junta: [-0.075, 0.0, 0.3], fim: [-0.075, 0.6, 0.3] },
      cabeca: { junta: [-0.075, 0.62, 0.33], fim: [-0.075, 0.86, 0.36] },
      bracoE: { junta: [0.07, 0.52, 0.3], fim: [0.2, 0.32, 0.33] },
      antebracoE: { junta: [0.2, 0.32, 0.33], fim: [0.17, 0.04, 0.42] },
      bracoD: { junta: [-0.22, 0.52, 0.3], fim: [-0.34, 0.33, 0.38] },
      antebracoD: { junta: [-0.34, 0.33, 0.38], fim: [-0.46, 0.36, 0.6] },
      coxaE: { junta: [0.02, 0.0, 0.3], fim: [0.08, -0.4, 0.33] },
      canelaE: { junta: [0.08, -0.4, 0.33], fim: [0.12, -0.84, 0.3] },
      coxaD: { junta: [-0.17, 0.0, 0.3], fim: [-0.24, -0.4, 0.33] },
      canelaD: { junta: [-0.24, -0.4, 0.33], fim: [-0.26, -0.84, 0.3] },
    },
  },

  // IRON VAGABOND (Atahan3D, CC-BY) — escudeiro de roupa de couro e elmo simples.
  vagabundo: {
    caminho: 'models/cavaleiros/vagabundo.glb',
    escala: 0.84,
    candidatas: 'geral',
    elmoProprio: true,
    tingir: false,
    clarear: 1,
    reflexo: 1,
    // a lâmina da espada (mão direita) sai para fora do corpo
    remover: [[[-0.8, -0.02, -0.6], [-0.36, 0.35, 0.6]]],
    corte: 0.3,
    articulacoes: {
      // The source's anatomical axis is at x≈0.11, not at the file origin.
      tronco: { junta: [0.12, -0.03, -0.1], fim: [0.12, 0.6, -0.05] },
      cabeca: { junta: [0.10, 0.62, -0.05], fim: [0.10, 0.91, 0.0] },
      bracoE: { junta: [0.38, 0.50, -0.07], fim: [0.48, 0.27, 0.03] },
      antebracoE: { junta: [0.48, 0.27, 0.03], fim: [0.50, 0.02, 0.30] },
      bracoD: { junta: [-0.11, 0.51, -0.12], fim: [-0.20, 0.27, -0.19] },
      antebracoD: { junta: [-0.20, 0.27, -0.19], fim: [-0.29, 0.04, -0.25] },
      coxaE: { junta: [0.23, -0.06, -0.1], fim: [0.43, -0.45, -0.06] },
      canelaE: { junta: [0.43, -0.45, -0.06], fim: [0.53, -0.88, -0.06] },
      coxaD: { junta: [0.015, -0.06, -0.1], fim: [-0.15, -0.45, -0.06] },
      canelaD: { junta: [-0.15, -0.45, -0.06], fim: [-0.24, -0.88, -0.06] },
    },
  },

  // THE SAVIOR (Atahan3D, CC-BY) — cruzado de tabardo com cruzes vermelhas.
  // Veio em centímetros/12: normalizado para 1,9 m.
  salvador: {
    caminho: 'models/cavaleiros/salvador.glb',
    normalizar: { escala: 15.8, y: -0.95 },
    escala: 0.82,
    candidatas: 'geral',
    elmoProprio: true,
    tingir: false,
    clarear: 1.1,
    reflexo: 1.2,
    // machado apoiado no chão à frente (cabo e lâminas)
    remover: [[[-0.3, -1.0, 0.14], [0.3, 0.28, 0.6]]],
    corte: 0.3,
    articulacoes: {
      tronco: { junta: [0, -0.03, -0.04], fim: [0, 0.6, -0.02] },
      cabeca: { junta: [0, 0.62, -0.02], fim: [0, 0.86, 0.0] },
      bracoE: { junta: [0.25, 0.5, -0.05], fim: [0.32, 0.28, -0.02] },
      antebracoE: { junta: [0.32, 0.28, -0.02], fim: [0.04, 0.34, 0.22] },
      bracoD: { junta: [-0.24, 0.5, -0.05], fim: [-0.28, 0.27, -0.02] },
      antebracoD: { junta: [-0.28, 0.27, -0.02], fim: [-0.03, 0.34, 0.22] },
      coxaE: { junta: [0.1, -0.03, -0.03], fim: [0.18, -0.42, 0.0] },
      canelaE: { junta: [0.18, -0.42, 0.0], fim: [0.2, -0.85, -0.02] },
      coxaD: { junta: [-0.1, -0.03, -0.03], fim: [-0.16, -0.42, 0.0] },
      canelaD: { junta: [-0.16, -0.42, 0.0], fim: [-0.18, -0.85, -0.02] },
    },
  },

  // KORVADEN (Atahan3D, CC-BY) — armadura rúnica, chifres, capa azul. Postura aberta.
  korvaden: {
    caminho: 'models/cavaleiros/korvaden.glb',
    escala: 0.8,
    candidatas: 'geral',
    elmoProprio: true,
    tingir: false,
    clarear: 1,
    reflexo: 1.2,
    remover: [
      [[-1, -1, 0.3], [1, 0.0, 1]], // lâminas dos machados, à frente
      [[-1, -1, -1], [1, 0.2, -0.25]], // cabo de trás e capa abaixo da cintura
      [[0.6, -0.5, -1], [1, 0.0, 1]], // machado da mão esquerda
      [[-1, -1, -1], [-0.42, 0.1, 1]], // aba da capa do lado direito
      [[-0.7, 0.07, -1], [-0.4, 0.3, 1]], // ponta de cima do cabo direito
    ],
    corte: 0.3,
    articulacoes: {
      tronco: { junta: [0.11, -0.05, -0.05], fim: [0.17, 0.6, 0.08] },
      cabeca: { junta: [0.17, 0.62, 0.1], fim: [0.18, 0.85, 0.15] },
      bracoE: { junta: [0.37, 0.47, 0.02], fim: [0.52, 0.25, 0.05] },
      antebracoE: { junta: [0.52, 0.25, 0.05], fim: [0.57, 0.04, 0.15] },
      bracoD: { junta: [-0.05, 0.47, 0.0], fim: [-0.3, 0.27, 0.05] },
      antebracoD: { junta: [-0.3, 0.27, 0.05], fim: [-0.36, 0.06, 0.15] },
      coxaE: { junta: [0.22, -0.08, -0.05], fim: [0.5, -0.33, 0.1] },
      canelaE: { junta: [0.5, -0.33, 0.1], fim: [0.52, -0.76, -0.05] },
      coxaD: { junta: [0.0, -0.08, -0.05], fim: [-0.26, -0.41, 0.1] },
      canelaD: { junta: [-0.26, -0.41, 0.1], fim: [-0.39, -0.76, -0.05] },
    },
  },

  // VARKHEN (Atahan3D, CC-BY) — cavaleiro negro de capa longa. Chefe final.
  varkhen: {
    caminho: 'models/cavaleiros/varkhen.glb',
    escala: 0.84,
    candidatas: 'geral',
    elmoProprio: true,
    tingir: false,
    clarear: 1.5,
    reflexo: 1.6,
    remover: [
      [[-0.7, -1, -0.6], [-0.2, -0.12, 0.6]], // espada (mão direita, ponta no chão)
      [[-1, -1, -1], [1, -0.05, -0.14]], // capa atrás das pernas
      [[0.25, -1, -1], [1, -0.1, 1]], // aba da capa do lado esquerdo
    ],
    corte: 0.3,
    articulacoes: {
      tronco: { junta: [0, -0.03, -0.03], fim: [0, 0.6, -0.03] },
      cabeca: { junta: [0, 0.6, -0.03], fim: [0, 0.86, -0.02] },
      bracoE: { junta: [0.19, 0.5, -0.05], fim: [0.29, 0.28, 0.02] },
      antebracoE: { junta: [0.29, 0.28, 0.02], fim: [0.27, 0.03, 0.2] },
      bracoD: { junta: [-0.19, 0.5, -0.05], fim: [-0.24, 0.27, -0.1] },
      antebracoD: { junta: [-0.24, 0.27, -0.1], fim: [-0.24, 0.0, -0.18] },
      coxaE: { junta: [0.1, -0.05, -0.02], fim: [0.12, -0.47, 0.0] },
      canelaE: { junta: [0.12, -0.47, 0.0], fim: [0.15, -0.85, -0.02] },
      coxaD: { junta: [-0.1, -0.05, -0.02], fim: [-0.1, -0.47, 0.0] },
      canelaD: { junta: [-0.1, -0.47, 0.0], fim: [-0.15, -0.85, -0.02] },
    },
  },
};
