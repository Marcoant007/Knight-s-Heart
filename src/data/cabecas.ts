export const CABECAS = {
  masculino: { nome: 'Masculino', caminho: 'models/cabecas/masculino.glb' },
  feminino: { nome: 'Feminino', caminho: 'models/cabecas/feminino.glb' },
} as const;

export type CabecaId = keyof typeof CABECAS;
export const CABECA_PADRAO: CabecaId = 'masculino';
