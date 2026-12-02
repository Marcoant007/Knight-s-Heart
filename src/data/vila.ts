/**
 * A vila (tela principal depois de criar o cavaleiro).
 *
 * A pintura `public/ui/ambiente_final.png` tem proporção 16:9 (1672×941). Cada
 * local tem uma área clicável em PORCENTAGEM da pintura: [esquerda, topo,
 * largura, altura]. Se a pintura nova tiver os prédios em outro lugar, é só
 * ajustar esses números (ligue `?debug` para ver as áreas desenhadas).
 *
 * Sem a pintura, o jogo desenha uma vila provisória usando essas mesmas áreas.
 */
import type { Slot } from './equipamentos';

export type IdLocal = 'arena' | 'estabulo' | 'ferraria' | 'solar' | 'armaria' | 'escudaria' | 'treino';

/** Mouth anchors in the shop paintings (fractions of the original 1536×1024 image). */
export const BOCAS_LOJISTAS: Partial<Record<IdLocal, [number, number]>> = {
  armaria: [0.20, 0.35], estabulo: [0.20, 0.37], ferraria: [0.19, 0.385], escudaria: [0.18, 0.40],
};

export type Local = {
  id: IdLocal;
  /** Nome na placa. */
  nome: string;
  /** O que acontece ao clicar. */
  acao: 'liga' | 'treino' | 'loja' | 'solar';
  /** Itens vendidos (lojas). */
  slots?: Slot[];
  area: [number, number, number, number];
  /** Onde fica a placa (centro), em % da pintura. */
  placa: [number, number];
  /** Lojista: nome e falas (uma aleatória ao entrar). Retrato em public/ui/lojistas/<id>.webp. */
  lojista?: { nome: string; falas: string[] };
  /** Cores do prédio provisório (sem pintura). */
  provisorio: { parede: string; telhado: string; altura: number };
};

export const LOCAIS: Local[] = [
  {
    id: 'arena',
    nome: 'Arena de Justas',
    acao: 'liga',
    area: [46, 3, 15, 39],
    placa: [53.5, 30],
    provisorio: { parede: '#b9a27e', telhado: '#a33a2c', altura: 0.55 },
  },
  {
    id: 'estabulo',
    nome: 'Estábulo',
    acao: 'loja',
    slots: ['cavalo'],
    area: [25, 20, 13, 37],
    placa: [31.5, 48],
    lojista: { nome: 'Mestre Tadeu, o cavalariço', falas: ['A good horse saves his haste for the right moment.', 'These lads eat more than a bishop. Worth every coin.', 'Take your time. He is the one carrying you towards your rival.'] },
    provisorio: { parede: '#8a6040', telhado: '#5e3b22', altura: 0.4 },
  },
  {
    id: 'ferraria',
    nome: 'Lançaria',
    acao: 'loja',
    slots: ['lanca'],
    area: [38, 27, 11, 29],
    placa: [43.5, 46],
    lojista: { nome: 'Brites, a torneira de lanças', falas: ['Ash or oak. Whatever your arm can handle.', 'A good lance breaks on your rival, not in your hand.', 'Smell that wood. Three winters of seasoning.'] },
    provisorio: { parede: '#c9b08a', telhado: '#7b4a2e', altura: 0.36 },
  },
  {
    id: 'solar',
    nome: 'Sua residência',
    acao: 'solar',
    area: [0, 20, 25, 51],
    placa: [14, 61],
    provisorio: { parede: '#d8cbb0', telhado: '#2f5d8a', altura: 0.5 },
  },
  {
    id: 'armaria',
    nome: 'Armaria',
    acao: 'loja',
    slots: ['armadura', 'elmo'],
    area: [61, 23, 14, 35],
    placa: [68, 50],
    lojista: { nome: 'Gonçalo Malho, armeiro', falas: ['Steel hammered a thousand times. Try it on, no hurry.', 'A proper helmet makes the difference between falling and waking up.', 'If it dents, I fix it. For a price.'] },
    provisorio: { parede: '#9a9a96', telhado: '#3b3f46', altura: 0.42 },
  },
  {
    id: 'escudaria',
    nome: 'Escudaria',
    acao: 'loja',
    slots: ['escudo'],
    area: [75, 23, 13, 37],
    placa: [81.5, 48],
    lojista: { nome: 'Leonel, pintor de brasões', falas: ['Your crest deserves a worthy shield.', 'Gold on blue? A classic. I approve.', 'I can repaint your crest whenever you like.'] },
    provisorio: { parede: '#e2d6bd', telhado: '#8a2f2f', altura: 0.38 },
  },
  {
    id: 'treino',
    nome: 'Campo de Treino',
    acao: 'treino',
    area: [88, 35, 12, 36],
    placa: [94, 53],
    provisorio: { parede: '#8f7a55', telhado: '#6b8f3a', altura: 0.2 },
  },
];

/** Linha da rua na pintura (% de cima): o cavaleiro fica parado aqui, no meio. */
export const RUA_Y = 86;
