import type { Stats } from './equipamentos';
import type { Impulso } from '../game/rules';

export type Heraldica = {
  primaria: string;
  secundaria: string;
  /** Divisão do campo (lista com nomes em src/data/personagem.ts). `faixa` = diagonal. */
  padrao: 'liso' | 'partido' | 'cortado' | 'esquartelado' | 'faixa' | 'pala' | 'chefe' | 'divisa' | 'cruz' | 'aspa';
  /** Figura no centro (id em FIGURAS de src/data/personagem.ts). */
  figura?: string;
  corFigura?: string;
};

export type Oponente = {
  id: string;
  nome: string;
  titulo: string;
  stats: Stats;
  /** 0..1: chance e qualidade do golpe da IA. */
  precisao: number;
  /** 0..1: quão bem a IA mantém o ritmo da carga. */
  ritmo: number;
  /** Tempo médio de reação à largada (s). */
  reacao: number;
  /** Impulso que ele usa nesta luta (campeões sempre usam). Aparece antes da justa. */
  impulso: Impulso;
  heraldica: Heraldica;
  corCavalo: string;
  /** Corpo em GLB (id em src/data/corpos.ts); sem ele, cápsulas de blocos. */
  corpo?: string;
  ambiente: 'dia' | 'tarde' | 'entardecer';
};

// As ligas e os oponentes ficam em src/data/ligas.ts.

/** Alvo do modo treino (não monta, não golpeia). */
export const QUINTAIN_STATS: Stats = { ataque: 0, defesa: 10, velocidade: 0, arrancada: 0 };
