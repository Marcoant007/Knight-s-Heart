import type { ArenaProfile } from './ambientes';
import { ESTATUAS } from './cenario';

/** Real files prepared from the user-supplied crowd and Medieval Fayre pack. */
export const ASSETS_ARENA = {
  plebeus: 'models/arena/plebeus.glb',
  camponesa: 'models/arena/camponesa.glb',
  rainha: 'models/arena/corte-real.glb', rei: 'models/arena/rei.glb',
  guarda: 'models/cavaleiros/crimson.glb',
  tenda: 'models/arena/tenda.glb', carroca: 'models/arena/carroca.glb', barril: 'models/arena/barril.glb',
  vila: 'models/arena/vila.glb',
  vilaLod: 'models/arena/vila-lod.glb',
} as const;

export function assetsDoAmbiente(profile: ArenaProfile): string[] {
  return [ASSETS_ARENA.plebeus, ASSETS_ARENA.camponesa, ASSETS_ARENA.tenda, ASSETS_ARENA.barril, ASSETS_ARENA.carroca,
    ...(['FORTIFIED_CITY', 'MOUNTAIN_FORTRESS'].includes(profile.id) ? [ASSETS_ARENA.guarda] : []),
    ...(profile.realeza ? [ASSETS_ARENA.rei, ASSETS_ARENA.rainha, ASSETS_ARENA.guarda, ...ESTATUAS.map(e => e.caminho)] : [])];
}
