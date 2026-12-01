/** Ícones SVG simples e originais, herdam a cor do texto (currentColor). */
const ICONES: Record<string, string> = {
  escudo: '<path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3z"/>',
  cavalo: '<path d="M6 3h3v7a3 3 0 0 0 6 0V3h3v7a6 6 0 0 1-12 0V3z"/><rect x="5" y="17" width="4" height="4" rx="1"/><rect x="15" y="17" width="4" height="4" rx="1"/>',
  forca: '<path d="M3 21 15 9l-1.5-1.5L17 4l3 3-3.5 3.5L15 9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="m3 21 4-1-3-3-1 4z"/>',
  sair: '<path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  moeda: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.6"/>',
  cadeado: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  check: '<path d="m5 12 5 5 9-10" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
};

export function icone(nome: string, classe = 'icone'): string {
  return `<svg class="${classe}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONES[nome] ?? ''}</svg>`;
}
