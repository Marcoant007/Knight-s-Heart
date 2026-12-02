/** Single source of truth for names, generation prompts, routing and scene residency.
 * A catalog path is a production requirement, NOT evidence that the file exists.
 * AudioBank only requests files marked ready in public/audio/manifest.json.
 */
export type AudioChannel = 'music' | 'sfx' | 'ambience' | 'ui' | 'voice';
export type AudioScene = 'titulo' | 'vila' | 'arena' | 'treino' | 'estabulo' | 'ferraria' | 'armaria' | 'escudaria' | 'solar'
  | 'arena_rural' | 'arena_village' | 'arena_fair' | 'arena_city' | 'arena_mountain' | 'arena_royal' | 'arena_imperial' | 'arena_colosseum';
export const isArenaScene = (scene: AudioScene): boolean => scene === 'arena' || scene.startsWith('arena_');
export type AudioCue = {
  id: string;
  channel: AudioChannel;
  variants: number;
  seconds: number;
  gain: number;
  pitch: number;
  loop: boolean;
  purpose: string;
  prompt: string;
};

const cue = (id: string, seconds: number, purpose: string, prompt: string, gain = 0.55, channel: AudioChannel = 'sfx', loop = false, variants = 2): AudioCue =>
  ({ id, seconds, purpose, prompt, gain, channel, loop, variants, pitch: loop ? 0.015 : channel === 'music' ? 0.01 : 0.045 });

export const AUDIO_CATALOG = {
  hoof: cue('horse_hoof_dirt', 0.5, 'Contato individual do casco com terra; sincronizado à animação.', 'One single close dry warhorse hoof landing on packed dirt, firm natural clop and gritty earth, immediate attack, isolated foley, no repeated steps, no music.', 0.48, 'sfx', false, 4),
  armor: cue('armor_movement', 0.6, 'Placas e couro acompanhando a passada.', 'One brief movement of authentic medieval steel plate armor and leather saddle straps, small heavy metal clink and leather creak, close dry foley, no footsteps.', 0.2, 'sfx', false, 3),
  breath: cue('horse_breath', 1.5, 'Respiração do cavalo em movimento.', 'One natural powerful warhorse exhale and soft snort, close outdoor horse foley, no hooves, no human voices, no music.', 0.25),
  whinny: cue('horse_whinny', 2, 'Relincho antes da passada.', 'One natural brief horse whinny outdoors, realistic close field recording, no music, no human voices.', 0.35),
  wood: cue('impact_wood', 0.8, 'Camada de madeira do impacto.', 'One heavy hardwood jousting lance hitting a wooden shield, immediate sharp wood crack with short splinter tail, isolated realistic dry foley, no metal.', 0.55, 'sfx', false, 3),
  metal: cue('impact_metal', 1, 'Camada de aço do impacto.', 'One powerful jousting blow on a heavy medieval steel breastplate, immediate dull metal clang and short natural ring, isolated close realistic foley, no music.', 0.4, 'sfx', false, 3),
  thud: cue('impact_body', 0.6, 'Camada grave física, sem osciladores.', 'One deep heavy physical body thud into packed earth and padded leather, immediate low resonant impact, realistic acoustic foley, no electronic bass, no music.', 0.6, 'sfx', false, 3),
  break: cue('lance_break', 1.5, 'Lança quebrando e fragmentos.', 'One thick dry ash wood jousting lance snapping explosively, sharp initial crack followed by tiny wooden splinters falling onto dirt, close natural foley.', 0.5, 'sfx', false, 3),
  miss: cue('lance_miss', 0.6, 'Lança passando pelo alvo.', 'One fast heavy wooden pole swishing through air close to the listener, realistic short natural whoosh, no impact, no music.', 0.3),
  fall: cue('knight_fall', 2, 'Queda do cavaleiro.', 'Heavy medieval knight in full steel plate armor falling onto packed dirt, body thud, rattling armor plates, scrape and settling metal, realistic foley.', 0.55),
  cheer: cue('crowd_cheer', 3, 'Reação espacial das arquibancadas.', 'Outdoor medieval tournament spectators suddenly cheering and applauding one impressive jousting strike, natural distant crowd, no intelligible words, no modern sounds.', 0.4),
  boo: cue('crowd_disappointed', 2, 'Reação a erro ou derrota.', 'Small outdoor medieval tournament crowd gives a brief disappointed groan, distant human group reaction, no words, no music or modern sounds.', 0.25),
  horn: cue('herald_start', 2.5, 'Chamado de largada.', 'An original short ceremonial call from one acoustic medieval herald brass trumpet outdoors, commanding two rising notes, natural finish, no accompaniment, no synthesizer.', 0.4),
  victory: cue('victory_fanfare', 4, 'Vitória, canal Music.', 'Original short noble medieval victory flourish, acoustic herald trumpets and low frame drum, triumphant restrained fanfare, clean natural ending, no electronic instruments.', 0.5, 'music'),
  defeat: cue('defeat_flourish', 3, 'Derrota ou empate, canal Music.', 'Original short reflective medieval tournament ending, low acoustic hunting horn and quiet frame drum, dignified descending phrase, clean ending, no electronic instruments.', 0.4, 'music'),
  trophy: cue('trophy_fanfare', 4, 'Entrada no salão de troféus.', 'Original brief regal medieval award fanfare, two natural herald brass trumpets in harmony and one low drum, noble acoustic sound, clean ending, no synthesizers.', 0.4, 'music'),
  purchase: cue('purchase_coins', 1, 'Compra confirmada.', 'Small handful of medieval gold coins dropped onto a thick wooden merchant counter, short satisfying natural metallic jingle, isolated dry foley, no music.', 0.45, 'ui', false, 3),
  select: cue('ui_leather', 0.5, 'Seleção e navegação.', 'One very short subtle tap on a leather bound medieval book cover, warm dry tactile acoustic foley, immediate attack, no beep, no music.', 0.22, 'ui'),
  confirm: cue('ui_buckle', 0.5, 'Equipar e confirmar mira.', 'One small brass buckle clasp closing against leather, short gentle tactile click, natural dry foley, immediate attack, no beep, no music.', 0.25, 'ui'),
  warning: cue('ui_wood', 0.5, 'Aviso de largada ou medidor.', 'One short firm wooden peg tapping a hollow oak box, muted natural acoustic knock, immediate attack, no beep, no music.', 0.25, 'ui'),
  village: cue('amb_village', 12, 'Vila: mercado, pássaros e brisa.', 'Quiet authentic medieval village outdoor ambience, soft indistinct merchants in the distance, sparrows and light wind, no intelligible speech, no modern sounds, no music, seamless loop.', 0.38, 'ambience', true),
  crowd: cue('amb_arena', 12, 'Torcida contínua na arena.', 'Medieval jousting tournament outdoor crowd bed, distant low spectators murmuring in wooden stands, rare soft applause, no words, no horns, no music, no modern sounds, seamless loop.', 0.32, 'ambience', true),
  stable: cue('amb_stable', 12, 'Estábulo: feno, cavalos e madeira.', 'Inside a quiet medieval stable, horses breathing softly and shifting on straw, subtle timber creaks and faint outdoor birds, no music, no voices, seamless natural ambience loop.', 0.38, 'ambience', true),
  woodshop: cue('amb_lance_workshop', 12, 'Lançaria: torno manual e madeira.', 'Medieval lance maker workshop, quiet hand scraping ash wood, soft wooden lathe creaking, falling shavings and room tone, no machines, no voices, no music, seamless natural ambience loop.', 0.35, 'ambience', true),
  smithy: cue('amb_armory', 12, 'Armaria: forja, bigorna e fole.', 'Medieval armorer workshop, gentle coal forge crackle, occasional distant hammer on steel anvil and leather bellows, warm enclosed room tone, no machines, no voices, no music, seamless loop.', 0.35, 'ambience', true),
  shields: cue('amb_shield_workshop', 12, 'Escudaria: couro e escudos.', 'Quiet medieval shield maker workshop, gentle leather stretching and stitching, occasional soft wooden mallet knocks on oak and room tone, no machinery, no voices, no music, seamless loop.', 0.35, 'ambience', true),
  hall: cue('amb_manor', 12, 'Solar: lareira e salão de pedra.', 'Quiet medieval manor stone hall, gentle wood fireplace crackle and soft wind outside narrow windows, subtle spacious indoor room tone, no voices, no music, seamless loop.', 0.35, 'ambience', true),
  field: cue('amb_training_field', 12, 'Treino: campo sem arquibancada.', 'Quiet outdoor medieval practice field, gentle grass wind, occasional distant birds and creaking wooden pennant posts, no crowd, no voices, no music, seamless natural ambience loop.', 0.38, 'ambience', true),
} satisfies Record<string, AudioCue>;

export type CueId = keyof typeof AUDIO_CATALOG;
export const CUE_IDS = Object.keys(AUDIO_CATALOG) as CueId[];
export const AMBIENCE: Record<AudioScene, CueId> = {
  titulo: 'field', vila: 'village', arena: 'crowd', treino: 'field', estabulo: 'stable',
  ferraria: 'woodshop', armaria: 'smithy', escudaria: 'shields', solar: 'hall',
  arena_rural: 'field', arena_village: 'village', arena_fair: 'village', arena_city: 'crowd',
  arena_mountain: 'field', arena_royal: 'crowd', arena_imperial: 'crowd', arena_colosseum: 'crowd',
};
const COMMON: CueId[] = ['select', 'confirm', 'warning', 'purchase'];
const TOURNAMENT: CueId[] = ['hoof', 'armor', 'breath', 'whinny', 'wood', 'metal', 'thud', 'break', 'miss', 'fall', 'horn', 'victory', 'defeat'];
export function sceneCues(scene: AudioScene): CueId[] {
  return [...new Set([AMBIENCE[scene], ...COMMON, ...(isArenaScene(scene) || scene === 'treino' ? [...TOURNAMENT, ...(isArenaScene(scene) ? ['crowd', 'cheer', 'boo'] as CueId[] : [])] : []), ...(scene === 'solar' ? ['trophy'] as CueId[] : [])])];
}
export function audioFiles(id: CueId): string[] {
  const cue = AUDIO_CATALOG[id];
  return Array.from({ length: cue.variants }, (_, i) => `${cue.id}_${String(i + 1).padStart(2, '0')}.mp3`);
}

export type AudioAssetRecord = {
  file: string;
  cue: CueId;
  status: 'planned' | 'ready';
  recommendedSeconds: number;
  purpose?: string;
  prompt?: string;
  channel?: AudioChannel;
  loop?: boolean;
  bytes?: number;
  sha256?: string;
  generatedAt?: string;
  author?: string;
  source?: string;
  license?: string;
  subscriptionTier?: string;
  requestId?: string | null;
  creditCost?: number | null;
};
export type AudioManifest = { version: 1; assets: AudioAssetRecord[] };
