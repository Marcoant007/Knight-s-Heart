import type { Stats } from './equipamentos';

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
  heraldica: Heraldica;
  corCavalo: string;
  /** Corpo em GLB (id em src/data/corpos.ts); sem ele, cápsulas de blocos. */
  corpo?: string;
  ambiente: 'dia' | 'tarde' | 'entardecer';
};

/** Liga solo: cada vitória libera o próximo. */
export const LIGA: Oponente[] = [
  { id: 'bento', nome: 'Bento', titulo: 'o Escudeiro', stats: { ataque: 8, defesa: 8, velocidade: 8 }, precisao: 0.3, ritmo: 0.55, reacao: 0.45, heraldica: { primaria: '#6b8f3a', secundaria: '#e8e1d0', padrao: 'liso' }, corCavalo: '#b08a5c', corpo: 'vagabundo', ambiente: 'dia' },
  { id: 'ines', nome: 'Dona Inês', titulo: 'de Penalva', stats: { ataque: 14, defesa: 12, velocidade: 14 }, precisao: 0.42, ritmo: 0.65, reacao: 0.38, heraldica: { primaria: '#2f6f73', secundaria: '#f0c94a', padrao: 'faixa' }, corCavalo: '#8a5a38', corpo: 'talos', ambiente: 'dia' },
  { id: 'rodrigo', nome: 'Sir Rodrigo', titulo: 'Mão-de-Ferro', stats: { ataque: 22, defesa: 18, velocidade: 18 }, precisao: 0.52, ritmo: 0.72, reacao: 0.33, heraldica: { primaria: '#4b5560', secundaria: '#d94f35', padrao: 'cruz' }, corCavalo: '#c4c4c0', corpo: 'salvador', ambiente: 'tarde' },
  { id: 'leonor', nome: 'Dama Leonor', titulo: 'a Rubra', stats: { ataque: 30, defesa: 24, velocidade: 26 }, precisao: 0.62, ritmo: 0.8, reacao: 0.29, heraldica: { primaria: '#9e2a2b', secundaria: '#f2efe6', padrao: 'partido' }, corCavalo: '#c8622a', corpo: 'talos', ambiente: 'tarde' },
  { id: 'fernao', nome: 'Sir Fernão', titulo: 'do Vale Escuro', stats: { ataque: 38, defesa: 32, velocidade: 32 }, precisao: 0.72, ritmo: 0.86, reacao: 0.25, heraldica: { primaria: '#2b2d42', secundaria: '#8d99ae', padrao: 'faixa' }, corCavalo: '#3a3430', corpo: 'korvaden', ambiente: 'entardecer' },
  { id: 'sem-brasao', nome: 'O Cavaleiro', titulo: 'Sem Brasão', stats: { ataque: 48, defesa: 40, velocidade: 40 }, precisao: 0.82, ritmo: 0.92, reacao: 0.21, heraldica: { primaria: '#151515', secundaria: '#3a3a3a', padrao: 'liso' }, corCavalo: '#2a2624', corpo: 'varkhen', ambiente: 'entardecer' },
];

/** Alvo do modo treino (não monta, não golpeia). */
export const QUINTAIN_STATS: Stats = { ataque: 0, defesa: 10, velocidade: 0 };
