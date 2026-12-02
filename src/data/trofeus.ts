import { TOTAL_LIGAS, LIGAS_POR_CATEGORIA, type Metal, type Pedestal } from './ligas';

export const PASTA_TROFEUS = 'models/trofeus/';

/**
 * Acabamento dos troféus. O pacote de 80 GLB recomeça no bronze a cada família
 * (graus I–II bronze, III prata, IV–V ouro), então a Liga da Aldeia I parecia
 * pior que a do Escudeiro V. O jogo repinta as peças de metal com o metal da
 * CATEGORIA (um degrau por categoria, em CATEGORIAS de ligas.ts) e cada liga
 * I–V deixa o metal um pouco mais claro e polido. Embaixo vai um pedestal que
 * também sobe de categoria. Mude as cores à vontade: `cor` em hexadecimal,
 * `rugosidade` 0 (espelho) a 1 (fosco), `brilho` = cor emitida (um leve brilho próprio nas três últimas categorias).
 */
export type AcabamentoMetal = { cor: string; rugosidade: number; brilho?: string };
export const METAIS_TROFEU: Record<Metal, AcabamentoMetal> = {
  cobreFosco: { cor: '#9a5e3e', rugosidade: 0.5 },
  cobre: { cor: '#c27449', rugosidade: 0.45 },
  bronze: { cor: '#b8864a', rugosidade: 0.42 },
  latao: { cor: '#d0a855', rugosidade: 0.4 },
  aco: { cor: '#a9b1b9', rugosidade: 0.4 },
  acoPolido: { cor: '#c2cad2', rugosidade: 0.36 },
  prataVelha: { cor: '#cdc8bd', rugosidade: 0.38 },
  prata: { cor: '#e0e4ea', rugosidade: 0.34 },
  prataPolida: { cor: '#f2f5f8', rugosidade: 0.3 },
  ouroVelho: { cor: '#c9963f', rugosidade: 0.36 },
  ouro: { cor: '#e0b04a', rugosidade: 0.32 },
  ouroPolido: { cor: '#f0c45a', rugosidade: 0.28 },
  ouroReal: { cor: '#f8d06a', rugosidade: 0.26 },
  ouroImperial: { cor: '#ffd877', rugosidade: 0.26, brilho: '#ffbf50' },
  platina: { cor: '#f4f6fa', rugosidade: 0.24, brilho: '#a9c8ff' },
  lenda: { cor: '#ffe398', rugosidade: 0.22, brilho: '#ffc24a' },
};
export type AcabamentoPedestal = { cor: string; rugosidade: number; metalico?: number };
export const PEDESTAIS_TROFEU: Record<Pedestal, AcabamentoPedestal> = {
  madeira: { cor: '#5a3a24', rugosidade: 0.82 },
  pedra: { cor: '#6d6a66', rugosidade: 0.9 },
  pedraClara: { cor: '#b3aa9a', rugosidade: 0.85 },
  marmore: { cor: '#e8e3da', rugosidade: 0.35 },
  marmoreNegro: { cor: '#1f1d22', rugosidade: 0.28 },
  obsidiana: { cor: '#120d1a', rugosidade: 0.08, metalico: 0.3 },
};
/** Materiais do pacote que são o metal do troféu (os outros — madeira, pedra, tinta, gemas, ferro — ficam como estão). */
export const MATERIAIS_DE_METAL = new Set(['copper', 'bronze', 'silver', 'gold', 'bright']);
/** O material "bright" é o detalhe polido: um pouco mais claro e liso que o corpo do troféu. */
export const MATERIAL_DE_REALCE = 'bright';
export type ModeloTrofeu = {
  index: number; family: number; rank: number; theme: string; file: string;
  triangles: number; height: number; bytes: number;
};
export type ManifestoTrofeus = { trophies: ModeloTrofeu[] };

/** The save stays zero-based. Only the asset manifest uses indices 1–80. */
export function associarTrofeus(manifest: ManifestoTrofeus): ReadonlyMap<number, ModeloTrofeu> {
  if (!Array.isArray(manifest.trophies) || manifest.trophies.length !== TOTAL_LIGAS) throw new Error('Manifesto de troféus incompleto');
  const ligas = new Map<number, ModeloTrofeu>();
  for (const trophy of manifest.trophies) {
    const league = trophy.index - 1;
    if (!Number.isInteger(league) || league < 0 || league >= TOTAL_LIGAS || ligas.has(league)
      || trophy.family !== Math.floor(league / LIGAS_POR_CATEGORIA) + 1 || trophy.rank !== league % LIGAS_POR_CATEGORIA + 1
      || !/^models\/[\w-]+\.glb$/.test(trophy.file)) throw new Error('Associação de troféu inválida');
    ligas.set(league, Object.freeze({ ...trophy }));
  }
  return ligas;
}

let pedido: Promise<ReadonlyMap<number, ModeloTrofeu>> | null = null;
export function carregarManifestoTrofeus(): Promise<ReadonlyMap<number, ModeloTrofeu>> {
  pedido ??= fetch(`${import.meta.env.BASE_URL}${PASTA_TROFEUS}manifest.json`)
    .then(async response => {
      if (!response.ok) throw new Error(`Manifesto de troféus: HTTP ${response.status}`);
      return associarTrofeus(await response.json() as ManifestoTrofeus);
    }).catch(error => { pedido = null; throw error; });
  return pedido;
}
