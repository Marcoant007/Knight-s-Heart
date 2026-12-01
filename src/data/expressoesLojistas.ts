import type { MerchantId } from '../audio/merchantCatalog';

/** Crop origins in the original 1536×1024 paintings; each sprite frame is 512². */
export const EXPRESSOES_LOJISTAS: Record<MerchantId, { x: number; y: number; tamanho: number; arquivo: string }> = {
  armaria: { x: 51, y: 102, tamanho: 512, arquivo: 'armaria.webp' },
  estabulo: { x: 51, y: 123, tamanho: 512, arquivo: 'estabulo.webp' },
  ferraria: { x: 36, y: 138, tamanho: 512, arquivo: 'ferraria.webp' },
  escudaria: { x: 20, y: 154, tamanho: 512, arquivo: 'escudaria.webp' },
};
