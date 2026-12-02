import type { DefCorpo } from './corpos';

export const MALHA = {
  camisa: 'models/malha/hauberk.glb',
  partes: 'models/malha/mughal-partes.glb',
  grandeElmo: 'models/malha/grande-elmo.glb',
};

/** Measured on the supplied, unrigged hauberk; sleeves are bound to the existing ragdoll. */
export const CAMISA_MALHA: DefCorpo = {
  caminho: MALHA.camisa, normalizar: { escala: .0075, y: -.1875 }, escala: 1,
  candidatas: 'geral', elmoProprio: false, tingir: false, clarear: .6, reflexo: .65,
  partes:['tronco','bracoD','antebracoD','bracoE','antebracoE'],
  remover: [[[-2,-2,-2],[2,-.11,2]]],
  articulacoes: {
    tronco: { junta: [0,0,0], fim: [0,.54,0] }, cabeca: { junta: [0,.55,0], fim: [0,.66,0] },
    bracoE: { junta: [.22,.48,0], fim: [.46,.37,0] }, antebracoE: { junta: [.46,.37,0], fim: [.65,.27,0] },
    bracoD: { junta: [-.22,.48,0], fim: [-.46,.37,0] }, antebracoD: { junta: [-.46,.37,0], fim: [-.65,.27,0] },
    coxaE: { junta: [.11,0,0], fim: [.13,-.4,0] }, canelaE: { junta: [.13,-.4,0], fim: [.14,-.85,0] },
    coxaD: { junta: [-.11,0,0], fim: [-.13,-.4,0] }, canelaD: { junta: [-.13,-.4,0], fim: [-.14,-.85,0] },
  },
};
