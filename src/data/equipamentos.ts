/**
 * Tabela única de equipamentos. Loja, save e partida leem daqui.
 * `modelo` descreve o visual: por enquanto é um placeholder procedural
 * (cor + variante); quando houver GLB otimizado, use { tipo: 'glb', caminho }.
 */
import type { Heraldica } from './oponentes';
export type Slot = 'cavalo' | 'lanca' | 'armadura' | 'elmo' | 'escudo';

export const SLOTS: Slot[] = ['cavalo', 'lanca', 'armadura', 'elmo', 'escudo'];

export const NOME_SLOT: Record<Slot, string> = {
  cavalo: 'Cavalo',
  lanca: 'Lança',
  armadura: 'Armadura',
  elmo: 'Elmo',
  escudo: 'Escudo',
};

export type Stats = { ataque: number; defesa: number; velocidade: number };

export type ModeloRef =
  | { tipo: 'placeholder'; cor: string; detalhe: string; variante: number }
  | {
      tipo: 'glb';
      caminho: string;
      cor?: string;
      /** Ajuste do modelo ao socket (o pivô do GLB fica no centro da caixa). */
      escala?: number;
      posicao?: [number, number, number];
      rotY?: number;
    };

export type Item = {
  id: string;
  slot: Slot;
  nome: string;
  descricao: string;
  preco: number;
  stats: Stats;
  modelo: ModeloRef;
};

const ph = (cor: string, detalhe: string, variante: number): ModeloRef => ({ tipo: 'placeholder', cor, detalhe, variante });

/** Todos os cavalos usam o modelo de referência; a cor tinge a pelagem. */
export const CAVALO_REFERENCIA = 'models/cavalos/cavalo_referencia.glb';
export const cavaloGlb = (cor: string): ModeloRef => ({ tipo: 'glb', caminho: CAVALO_REFERENCIA, cor });

/** Corpo do cavaleiro do jogador (id em src/data/corpos.ts); a armadura equipada tinge o metal. */
export const CORPO_JOGADOR = 'noxariel';
/** Brasão do jogador (escudo, manta do cavalo). */
export const HERALDICA_JOGADOR: Heraldica = { primaria: '#2f5d8a', secundaria: '#e8c547', padrao: 'partido' };
/** Com este elmo equipado o jogador usa o elmo da própria armadura; com qualquer outro, o da loja. */
export const ELMO_DO_CORPO = 'elmo-capelo';
/** Elmos de blocos foram feitos para a cabeça-esfera; no corpo Talos ficam menores. */
export const ESCALA_ELMO_BLOCOS_TALOS = 0.74;

export const ITENS: Item[] = [
  // Cavalos → velocidade
  { id: 'cavalo-baio', slot: 'cavalo', nome: 'Baio de Estábulo', descricao: 'Firme, mas sem pressa.', preco: 0, stats: { ataque: 0, defesa: 0, velocidade: 10 }, modelo: cavaloGlb('#a8703f') },
  { id: 'cavalo-alazao', slot: 'cavalo', nome: 'Alazão Ligeiro', descricao: 'Arranca rápido na largada.', preco: 180, stats: { ataque: 0, defesa: 0, velocidade: 18 }, modelo: cavaloGlb('#c8622a') },
  { id: 'cavalo-tordilho', slot: 'cavalo', nome: 'Tordilho de Guerra', descricao: 'Peito largo, galope constante.', preco: 450, stats: { ataque: 2, defesa: 2, velocidade: 26 }, modelo: cavaloGlb('#cfd0cc') },
  { id: 'cavalo-murzelo', slot: 'cavalo', nome: 'Murzelo Real', descricao: 'O mais veloz dos estábulos.', preco: 950, stats: { ataque: 3, defesa: 3, velocidade: 36 }, modelo: cavaloGlb('#34302e') },

  // Lanças → ataque
  { id: 'lanca-freixo', slot: 'lanca', nome: 'Lança de Freixo', descricao: 'Madeira simples de treino.', preco: 0, stats: { ataque: 10, defesa: 0, velocidade: 0 }, modelo: ph('#c9a46a', '#6b4a2b', 0) },
  { id: 'lanca-listrada', slot: 'lanca', nome: 'Lança Listrada', descricao: 'Ponta de coroa, golpe mais limpo.', preco: 160, stats: { ataque: 18, defesa: 0, velocidade: 0 }, modelo: ph('#e8e1d0', '#2f5d8a', 1) },
  { id: 'lanca-carvalho', slot: 'lanca', nome: 'Lança de Carvalho', descricao: 'Pesada e difícil de quebrar.', preco: 420, stats: { ataque: 27, defesa: 0, velocidade: -1 }, modelo: ph('#8a5a32', '#7c2f2f', 2) },
  { id: 'lanca-campea', slot: 'lanca', nome: 'Lança do Campeão', descricao: 'Equilíbrio perfeito.', preco: 900, stats: { ataque: 38, defesa: 0, velocidade: 0 }, modelo: ph('#f2efe6', '#c9a227', 3) },

  // Armaduras → defesa
  { id: 'armadura-gibao', slot: 'armadura', nome: 'Gibão Acolchoado', descricao: 'Melhor que nada.', preco: 0, stats: { ataque: 0, defesa: 6, velocidade: 0 }, modelo: ph('#8d8576', '#5c5346', 0) },
  { id: 'armadura-cota', slot: 'armadura', nome: 'Cota de Malha', descricao: 'Anéis de ferro trançados.', preco: 170, stats: { ataque: 0, defesa: 11, velocidade: 0 }, modelo: ph('#8f9499', '#3d4247', 1) },
  { id: 'armadura-placas', slot: 'armadura', nome: 'Armadura de Placas', descricao: 'Aço polido de justa.', preco: 440, stats: { ataque: 0, defesa: 17, velocidade: -1 }, modelo: ph('#b8bec4', '#4b5560', 2) },
  { id: 'armadura-gotica', slot: 'armadura', nome: 'Armadura Nervurada', descricao: 'Nervuras que desviam o golpe.', preco: 920, stats: { ataque: 2, defesa: 24, velocidade: -1 }, modelo: ph('#d4d9de', '#c9a227', 3) },

  // Elmos → defesa (protege a cabeça)
  { id: 'elmo-capelo', slot: 'elmo', nome: 'Elmo de Origem', descricao: 'O elmo da sua própria armadura.', preco: 0, stats: { ataque: 0, defesa: 2, velocidade: 0 }, modelo: ph('#8f9499', '#3d4247', 0) },
  {
    id: 'elmo-crista',
    slot: 'elmo',
    nome: 'Elmo de Crista',
    descricao: 'Bronze polido e crina de cavalo. Primeiro modelo real!',
    preco: 260,
    stats: { ataque: 1, defesa: 7, velocidade: 0 },
    modelo: { tipo: 'glb', caminho: 'models/elmos/talos_elmo.glb', cor: '#8a7a55', escala: 0.93, posicao: [0, 0.039, -0.025] },
  },
  { id: 'elmo-bacinete', slot: 'elmo', nome: 'Bacinete', descricao: 'Viseira pontuda.', preco: 140, stats: { ataque: 0, defesa: 5, velocidade: 0 }, modelo: ph('#a7adb3', '#3d4247', 1) },
  { id: 'elmo-sapo', slot: 'elmo', nome: 'Elmo de Justa', descricao: 'Fenda estreita, crânio reforçado.', preco: 380, stats: { ataque: 0, defesa: 8, velocidade: 0 }, modelo: ph('#c3c8cd', '#7c2f2f', 2) },
  { id: 'elmo-coroado', slot: 'elmo', nome: 'Elmo Coroado', descricao: 'Para quem já venceu tudo.', preco: 820, stats: { ataque: 1, defesa: 12, velocidade: 0 }, modelo: ph('#d9d2bd', '#c9a227', 3) },

  // Escudos → defesa
  { id: 'escudo-tabua', slot: 'escudo', nome: 'Escudo de Tábua', descricao: 'Madeira com reforço de couro.', preco: 0, stats: { ataque: 0, defesa: 2, velocidade: 0 }, modelo: ph('#8a6a45', '#e8e1d0', 0) },
  { id: 'escudo-heraldico', slot: 'escudo', nome: 'Escudo Heráldico', descricao: 'Pintado com suas cores.', preco: 150, stats: { ataque: 0, defesa: 5, velocidade: 0 }, modelo: ph('#2f5d8a', '#e8e1d0', 1) },
  { id: 'escudo-ecranche', slot: 'escudo', nome: 'Escudo de Justa', descricao: 'Recorte para apoiar a lança.', preco: 400, stats: { ataque: 1, defesa: 9, velocidade: 0 }, modelo: ph('#7c2f2f', '#e8e1d0', 2) },
  { id: 'escudo-aco', slot: 'escudo', nome: 'Escudo de Aço', descricao: 'Desvia até o golpe mais forte.', preco: 860, stats: { ataque: 0, defesa: 14, velocidade: -1 }, modelo: ph('#b8bec4', '#c9a227', 3) },
];

export const ITEM_POR_ID = new Map(ITENS.map((item) => [item.id, item]));

export const EQUIPAMENTO_INICIAL: Record<Slot, string> = {
  cavalo: 'cavalo-baio',
  lanca: 'lanca-freixo',
  armadura: 'armadura-gibao',
  elmo: 'elmo-capelo',
  escudo: 'escudo-tabua',
};

export function item(id: string): Item {
  const found = ITEM_POR_ID.get(id);
  if (!found) throw new Error(`Item desconhecido: ${id}`);
  return found;
}

export function somarStats(ids: Iterable<string>): Stats {
  const total: Stats = { ataque: 0, defesa: 0, velocidade: 0 };
  for (const id of ids) {
    const s = item(id).stats;
    total.ataque += s.ataque;
    total.defesa += s.defesa;
    total.velocidade += s.velocidade;
  }
  return total;
}
