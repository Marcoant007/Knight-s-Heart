import coin from './design-system/assets/coin.svg';
import trophy from './design-system/assets/trophy.svg';
import shield from './design-system/assets/shield.svg';
import swords from './design-system/assets/swords.svg';
import lance from './design-system/assets/lance.svg';
import speed from './design-system/assets/speed.svg';
import lock from './design-system/assets/lock.svg';
import check from './design-system/assets/check.svg';

const KIT: Record<string, string> = { moeda: coin, trofeu: trophy, escudo: shield, forca: swords, lanca: lance, cavalo: speed, cadeado: lock, check };
/** Kit icons first; retain the game's semantic icons where the kit has no equivalent. */
const ICONES: Record<string, string> = {
  silenciar: '<path d="M4 9h4l5-4v14l-5-4H4V9Zm12 0 6 6m0-6-6 6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  voz: '<path d="m4 9 4 0 5-4v14l-5-4H4V9Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  elmo: '<path d="M5 11V9a7 7 0 0 1 14 0v9l-5 4H7l-2-4v-7Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M5 11h14M12 11v10M5 16h7m3-2h2" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  armadura: '<path d="m8 3-5 3 2 5 3-1-1 10 5 2 5-2-1-10 3 1 2-5-5-3a4 4 0 0 1-8 0Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 8v12M8 13l4 2 4-2" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  lanca: '<path d="m19 2 3 1-1 6-3-3 1-4ZM3 22 19 5M9 13l3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  escudo: '<path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3z"/>',
  cavalo: '<path d="M6 3h3v7a3 3 0 0 0 6 0V3h3v7a6 6 0 0 1-12 0V3z"/><rect x="5" y="17" width="4" height="4" rx="1"/><rect x="15" y="17" width="4" height="4" rx="1"/>',
  forca: '<path d="M3 21 15 9l-1.5-1.5L17 4l3 3-3.5 3.5L15 9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="m3 21 4-1-3-3-1 4z"/>',
  sair: '<path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  moeda: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.6"/>',
  cadeado: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  trofeu: '<path d="M7 3h10v5a5 5 0 0 1-10 0V3z"/><path d="M7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 13h2v4h-2z"/><path d="M7 21v-2a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2z"/>',
  coroa: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z"/>',
  check: '<path d="m5 12 5 5 9-10" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
  /** Raio: arrancada. */
  arrancada: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z"/>',
  /** Estrela: renome. */
  renome: '<path d="m12 2 3 6.5 7 .8-5.2 4.8 1.5 7L12 17.6 5.7 21l1.5-7L2 9.3l7-.8L12 2z"/>',
  /** Peso de ferro: peso da peça. */
  peso: '<path d="M9 7a3 3 0 0 1 6 0h3l3 14H3L6 7h3zm2 0h2a1 1 0 0 0-2 0z"/>',
  /** Sela: carga do cavalo. */
  carga: '<path d="M3 10c3 0 4-3 9-3s6 3 9 3v3c-3 0-4 2-9 2s-6-2-9-2v-3z"/><path d="M11 15h2v6h-2z"/>',
  /** Casinha: voltar à vila. */
  vila: '<path d="M3 11.5 12 4l9 7.5V21h-6.5v-6h-5v6H3z"/><path d="M15 6V3h3v5.5" />',
  /** Flâmula: a liga (lista de oponentes). */
  liga: '<path d="M5 2h2v20H5z"/><path d="M7 3h13l-3.5 4.5L20 12H7z"/>',
  /** Três linhas: menu principal. */
  menu: '<path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  /** Saco de moedas: bolsa de nobre. */
  bolsa: '<path d="M9 3h6l-2 3h-2L9 3z"/><path d="M8 7h8c3 3 5 6 5 9a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5c0-3 2-6 5-9z"/>',
};

export function icone(nome: string, classe = 'icone'): string {
  if (KIT[nome]) return `<img class="${classe}" src="${KIT[nome]}" alt="" aria-hidden="true">`;
  return `<svg class="${classe}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONES[nome] ?? ''}</svg>`;
}
