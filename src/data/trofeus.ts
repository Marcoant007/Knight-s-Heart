import { TOTAL_LIGAS, LIGAS_POR_CATEGORIA } from './ligas';

export const PASTA_TROFEUS = 'models/trofeus/';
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
