/**
 * Galeria dos campeões: estátuas em pedestais na cabeceira norte da pista
 * (z negativo, para onde o jogador galopa). Aparecem no menu e ao fundo da carga.
 *
 * `x` posição na fileira (m), `rotY` em graus para o modelo olhar para a pista,
 * `escala` em relação ao tamanho real (1,9 m). Tudo ajustável aqui.
 */
export type DefEstatua = { caminho: string; nome: string; x: number; rotY: number; escala: number };

/** Linha das estátuas (centro dos pedestais) e altura do pedestal. */
export const GALERIA = { z: -58, alturaPedestal: 1.1 };

export const ESTATUAS: DefEstatua[] = [
  { caminho: 'models/cenario/estatua_noxariel.glb', nome: 'A Ceifadora Santa', x: -4.3, rotY: 0, escala: 1.55 },
  { caminho: 'models/cenario/estatua_cavaleiro_santo.glb', nome: 'O Cavaleiro Santo', x: 0, rotY: -90, escala: 1.6 },
  { caminho: 'models/cenario/estatua_veltharion.glb', nome: 'O Cavaleiro do Gelo', x: 4.3, rotY: -40, escala: 1.5 },
];
