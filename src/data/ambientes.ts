import { TOTAL_LIGAS } from './ligas';
import type { AudioScene } from '../audio/catalog';

export const ARENA_THEMES = ['RURAL', 'VILLAGE', 'FAIR', 'FORTIFIED_CITY', 'MOUNTAIN_FORTRESS', 'ROYAL', 'IMPERIAL', 'COLOSSEUM'] as const;
export type ArenaTheme = typeof ARENA_THEMES[number];
export const ARENA_LIGHTS: Record<ArenaTheme, { sol: string; intensidade: number; hemisferio: number; exposicao: number }> = {
  RURAL: { sol: '#fff1cf', intensidade: 2.25, hemisferio: 0.88, exposicao: 0.96 },
  VILLAGE: { sol: '#fff1d5', intensidade: 2.35, hemisferio: 0.92, exposicao: 0.97 },
  FAIR: { sol: '#fff2d1', intensidade: 2.45, hemisferio: 0.90, exposicao: 1.0 },
  FORTIFIED_CITY: { sol: '#eef2ec', intensidade: 2.2, hemisferio: 0.92, exposicao: 0.96 },
  MOUNTAIN_FORTRESS: { sol: '#dce8fa', intensidade: 1.9, hemisferio: 1.05, exposicao: 0.94 },
  ROYAL: { sol: '#fff3da', intensidade: 2.65, hemisferio: 0.82, exposicao: 1.0 },
  IMPERIAL: { sol: '#ffebc0', intensidade: 2.5, hemisferio: 0.8, exposicao: 0.98 },
  COLOSSEUM: { sol: '#ffe8be', intensidade: 2.7, hemisferio: 0.86, exposicao: 1.02 },
};
export type ArenaProfile = {
  id: ArenaTheme; nome: string; pedra: string; telhado: string; tecido: string; destaque: string;
  grama: string; ceu: string; horizonte: string; neblina: [number, number];
  setores: number[]; filas: number; realeza: boolean; audio: AudioScene;
  recuo?: number;
};
const poucos = [-6, -2, 2, 6], medios = [-6, -4, -2, 0, 2, 4, 6], todos = Array.from({ length: 15 }, (_, i) => i - 7);
export const ARENA_PROFILES: Record<ArenaTheme, ArenaProfile> = {
  RURAL: { id: 'RURAL', nome: 'Campo do Escudeiro', pedra: '#b6aa89', telhado: '#75503a', tecido: '#6c4633', destaque: '#d4ad63', grama: '#739551', ceu: '#75b0d4', horizonte: '#d6e1ca', neblina: [155, 360], setores: poucos, filas: 2, realeza: false, audio: 'arena_rural' },
  VILLAGE: { id: 'VILLAGE', nome: 'Torneio da Aldeia', pedra: '#b9ab8d', telhado: '#a45538', tecido: '#497386', destaque: '#deb56c', grama: '#72934d', ceu: '#80b6d3', horizonte: '#d8dfcd', neblina: [145, 350], setores: medios, filas: 2, realeza: false, audio: 'arena_village' },
  FAIR: { id: 'FAIR', nome: 'Grande Feira das Justas', pedra: '#c5b899', telhado: '#aa533e', tecido: '#9b3c55', destaque: '#dda342', grama: '#7e9b51', ceu: '#78b4dc', horizonte: '#e5e5ce', neblina: [155, 360], setores: medios, filas: 3, realeza: false, audio: 'arena_fair' },
  FORTIFIED_CITY: { id: 'FORTIFIED_CITY', nome: 'Liça da Cidade Murada', pedra: '#9fa394', telhado: '#705b4c', tecido: '#95453a', destaque: '#d7b76d', grama: '#6e8250', ceu: '#86b4cc', horizonte: '#d6decf', neblina: [170, 380], setores: todos, filas: 3, realeza: false, audio: 'arena_city' },
  MOUNTAIN_FORTRESS: { id: 'MOUNTAIN_FORTRESS', nome: 'Fortaleza das Montanhas', pedra: '#8c999a', telhado: '#46545a', tecido: '#406473', destaque: '#c8bca1', grama: '#657d5c', ceu: '#90bacb', horizonte: '#dbe2df', neblina: [145, 370], setores: medios, filas: 3, realeza: false, audio: 'arena_mountain' },
  ROYAL: { id: 'ROYAL', nome: 'Torneio da Coroa', pedra: '#c5b896', telhado: '#485c73', tecido: '#315d8f', destaque: '#c9a14f', grama: '#70934e', ceu: '#74acd1', horizonte: '#d8e0cf', neblina: [185, 420], setores: todos, filas: 4, realeza: true, audio: 'arena_royal' },
  IMPERIAL: { id: 'IMPERIAL', nome: 'Campo Imperial', pedra: '#d1c9b5', telhado: '#65485b', tecido: '#743e65', destaque: '#c5a259', grama: '#708652', ceu: '#8db4d0', horizonte: '#e5dfcf', neblina: [180, 420], setores: todos, filas: 4, realeza: true, audio: 'arena_imperial' },
  COLOSSEUM: { id: 'COLOSSEUM', nome: 'Coliseu das Lendas', pedra: '#c5b79a', telhado: '#a2533d', tecido: '#963e3c', destaque: '#d4b35d', grama: '#84965b', ceu: '#84b6d7', horizonte: '#e9e1cc', neblina: [180, 430], setores: todos, filas: 5, realeza: true, audio: 'arena_colosseum' },
};

/** Two existing five-league categories per setting. This never rewrites progression. */
export function ambienteDaLiga(liga: number): ArenaProfile {
  const indice = Math.max(0, Math.min(TOTAL_LIGAS - 1, Math.floor(liga)));
  return ARENA_PROFILES[ARENA_THEMES[Math.floor(indice / 10)]];
}

export const RESIDENCES = ['Cabana', 'Casa do aldeão', 'Casa do cavaleiro', 'Solar nobre', 'Fortaleza', 'Castelo lendário'] as const;
export function residenciaDaLiga(liga: number): { nivel: number; nome: string } {
  const nivel = liga >= 75 ? 5 : liga >= 55 ? 4 : liga >= 35 ? 3 : liga >= 20 ? 2 : liga >= 5 ? 1 : 0;
  return { nivel, nome: RESIDENCES[nivel] };
}
