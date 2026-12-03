/** Calibrated in head-socket metres. Decorations never define the skull size. */
export const AJUSTES_ELMOS_CORPO: Record<string, { escala: [number,number,number]; posicao: [number,number,number]; limiteX?: [number,number] }> = {
  noxariel: { escala:[1.37,1.15,1.37], posicao:[-0.027,-0.025,-0.04], limiteX:[-0.10,0.12] },
  salvador: { escala:[1.25,1.02,1.30], posicao:[0,0.025,0.075], limiteX:[-0.10,0.10] },
  vagabundo: { escala:[1,1,1.12], posicao:[0,0,0.02] },
};
