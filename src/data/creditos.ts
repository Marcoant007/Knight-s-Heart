/**
 * Créditos exibidos na tela "Créditos". Só entram aqui os assets que o jogo
 * realmente usa (copiar autor/licença/link de assets-raw/CREDITS.md).
 */
export type Credito = { obra: string; autor: string; licenca: string; link: string; uso: string };

export const CREDITOS_ASSETS: Credito[] = [
  // Elmos da Armaria baixados do Sketchfab (scripts/baixar-sketchfab.mjs).
  { obra: '15th century Italian Sallet', autor: 'Pratas', licenca: 'CC-BY-4.0', link: 'https://sketchfab.com/3d-models/15th-century-italian-sallet-1d9ad0c80a6945f1bdac705d51fdad11', uso: 'Celada Italiana da Armaria; texturas 1k WebP.' },
  { obra: 'Gilded German Sallet', autor: 'Pratas', licenca: 'CC-BY-4.0', link: 'https://sketchfab.com/3d-models/gilded-german-sallet-570d748ad2e747999d34a7ecbfe9f0f0', uso: 'Celada Dourada da Armaria; malha reduzida, texturas 1k WebP.' },
  { obra: 'Visored Barbute Helmet', autor: 'D3', licenca: 'CC-BY-4.0', link: 'https://sketchfab.com/3d-models/visored-barbute-helmet-5e3d0edb528e429e8f2e7b705423b0a9', uso: 'Barbuta de Viseira da Armaria; malha reduzida, texturas 1k WebP.' },
  { obra: 'Savoy Helmet - Visored Close Helm', autor: 'The Oakeshott Institute', licenca: 'CC-BY-4.0', link: 'https://sketchfab.com/3d-models/savoy-helmet-visored-close-helm-f1bcc72b25d04f2c9c5c4d4a82c29d86', uso: 'Elmo de Saboia da Armaria; malha reduzida, texturas 1k WebP.' },
  { obra: 'Knight Helmet', autor: 'Auto_Potato', licenca: 'CC-BY-4.0', link: 'https://sketchfab.com/3d-models/knight-helmet-67ab3ef6093b43df8633c45b6e85669c', uso: 'Elmo Fechado da Armaria; malha reduzida, texturas 1k WebP.' },
  { obra: 'Medieval Jousting Helm', autor: 'JonasApessos', licenca: 'CC-BY-4.0', link: 'https://sketchfab.com/3d-models/medieval-jousting-helm-a800eb049d5f4ccaa85649d23ccd117f', uso: 'Elmo de Justa da Armaria; texturas 1k WebP.' },
  { obra: 'Lance - Mythical Beasts Jousting Assets', autor: 'ikapoura', licenca: 'CC-BY-4.0', link: 'https://sketchfab.com/3d-models/lance-mythical-beasts-jousting-assets-d9c840ba7ee34b2ba23ed5531d1fd069', uso: 'Lança de Torneio da Ferraria; a espiral é repintada com as cores de cada categoria.' },
  { obra: 'Lance/Joust Weapon', autor: 'Rio.Puntar', licenca: 'CC-BY-4.0', link: 'https://sketchfab.com/3d-models/lancejoust-weapon-0ec7373fe51441b9b91f712d6924af6c', uso: 'Lança de Liça; só a versão low poly, repintada por categoria e com o cabo encurtado.' },
  { obra: 'Red -lance', autor: 'Okayest', licenca: 'CC-BY-4.0', link: 'https://sketchfab.com/3d-models/red-lance-2ef6e7e090bb4510b033fd798ce98e63', uso: 'Lança do Arauto; só a lança (o escudo do arquivo foi descartado), simplificada e tingida por categoria.' },
  { obra: 'Lance', autor: 'fly4xy', licenca: 'CC-BY-4.0', link: 'https://sketchfab.com/3d-models/lance-6a078b667da44feaabeabfb0b7a23cc6', uso: 'Lança Lavrada; ganhou uma guarda de justa feita no código, tingida por categoria.' },
  { obra:'Hauberk', autor:'askei', licenca:'CC-BY-4.0', link:'https://sketchfab.com/3d-models/hauberk-8881e32f0595469fa12b18e28155cc78', uso:'Camisa sob as placas e mapas ORM da camalha. Topologia original de 798 triângulos, sem simplificação; ajuste de volume, recorte da cintura coberta e skinning para o ragdoll.' },
  { obra:'Mughal late medieval helmet', autor:'D3xix', licenca:'CC-BY-4.0', link:'https://sketchfab.com/3d-models/mughal-late-medieval-helmet-6c666a2ba10040d88a78993a44091447', uso:'Contorno da camalha articulada sob a armadura; o elmo Mughal foi retirado das opções de equipamento. Um anel original de 200 triângulos foi usado para bake repetível de normal e cor/alpha (512px), compartilhado pela camisa e camalha. Sem milhares de anéis geométricos no jogo.' },
  {
    obra: 'Armadura Milanesa',
    autor: 'Gerada com Tripo Studio na conta conectada do autor do jogo',
    licenca: 'Termos do plano Tripo da conta de origem',
    link: 'https://www.tripo3d.ai',
    uso: 'Armadura completa da Armaria; GLB e texturas originais preservados, sem simplificação. Ajustes de articulação para montaria e elmo independente. Procedência em models/armaduras/manifest.json.',
  },
  {
    obra: 'knights_heart_trofeus — 80 troféus GLB',
    autor: 'Pack fornecido pelo autor do jogo; modelos procedurais conforme README',
    licenca: 'Não informada no pack fornecido',
    link: 'models/trofeus/README.md',
    uso: '80 troféus da progressão, copiados integralmente com geometrias e materiais originais. Índice 1–80 do manifesto corresponde à liga 0–79 do save.',
  },
  {
    obra: 'Medieval Fayre - free game assets',
    autor: 'Andy Woodhead', licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/medieval-fayre-free-game-assets-595624e5bd7543fe968bd8b2e3280196',
    uso: 'Tendas, carroças, barris e textura de pedra na arena; peças extraídas e texturas comprimidas',
  },
  {
    obra: 'Plateias 3D e vila do torneio',
    autor: 'Modelos Tripo AI fornecidos pelo autor do jogo',
    licenca: 'Termos do plano Tripo da conta de origem', link: 'https://www.tripo3d.ai',
    uso: 'Plebeus, camponesas, rei e rainha; personagens instanciados, roupas com variações de cor, texturas da plateia sem perda na resolução original e redução com erro de UV/normais. Procedência em models/arena/manifest.json',
  },
  {
    obra: 'Iron Sentinel',
    autor: 'ebblender',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/iron-sentinel-fdf709c49c7e45a58cf741a92ea53f5c',
    uso: 'Peitoral e ombreiras da Armaria, ajustados ao tronco; malha reduzida e texturas comprimidas',
  },
  {
    obra: 'Crimson Death Knight - Dual Falchions',
    autor: 'Pigcraft',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/crimson-death-knight-dual-falchions-08a29190cc7d458dbaf1085991520ef5',
    uso: 'Armaduras carmesim da Armaria, com juntas próprias, armas removidas e elmo independente; malha reduzida e texturas comprimidas',
  },
  {
    obra: 'Realistic Male Character – Survivor',
    autor: 'alveszzf93',
    licenca: 'Sketchfab Standard (conforme metadados do arquivo fornecido)',
    link: 'https://sketchfab.com/3d-models/realistic-male-character-survivor-e1a2b448d2a84b3db288eff3b619fcdb',
    uso: 'Cabeça masculina e corpo humano completo sob as armaduras; pesos do esqueleto preservados e adaptados ao ragdoll, malha ajustada ao equipamento e texturas comprimidas',
  },
  {
    obra: 'Character head 3d model free',
    autor: 'iRahulRajput',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/character-head-3d-model-free-1d0ea8f5c0fe49fd85ed61855afee552',
    uso: 'Cabeça feminina sob os elmos; malha reduzida, cabelo ajustado à cavidade e texturas comprimidas',
  },
  {
    obra: 'Talos - full plate armor',
    autor: 'tobiaszz',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/talos-full-plate-armor-8a2db56028c14401ad36906b95abec2d',
    uso: 'Armaduras da Armaria e corpo de oponentes da liga (peças presas às cápsulas do ragdoll); texturas reduzidas e comprimidas',
  },
  {
    obra: 'Horse Rigged(Game Ready)',
    autor: 'abhayexe',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/horse-riggedgame-ready-bc64f4ff7966474ca9bacd42fa73a754',
    uso: 'Todos os cavalos (pelagem tingida, trechos da animação reaproveitados, texturas comprimidas)',
  },
  {
    obra: 'IRON VAGABOND // The Nameless Swordsman',
    autor: 'Atahan3D',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/iron-vagabond-the-nameless-swordsman-783b74be12b04acdbe45a1f10547babd',
    uso: 'Armaduras da Armaria e corpo de oponentes da liga e Elmo de Escudeiro (malha reduzida, espada removida, posto na pose de montaria)',
  },
  {
    obra: 'THE SAVIOR // Dark Fantasy Paladin',
    autor: 'Atahan.Danaci',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/the-savior-dark-fantasy-paladin-f6d775c421654b1eb4a4fdd8e7c85959',
    uso: 'Armaduras da Armaria e corpo de oponentes da liga e Elmo de Cruzado (machado removido, posto na pose de montaria)',
  },
  {
    obra: 'KORVADEN // The Runebound Axemaster',
    autor: 'Atahan3D',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/korvaden-the-runebound-axemaster-56b55945548942f28359c76820b4e910',
    uso: 'Armaduras da Armaria e corpo de oponentes da liga (malha reduzida, machados e parte da capa removidos, posto na pose de montaria)',
  },
  {
    obra: 'VARKHEN // The Obsidian Oathbreaker',
    autor: 'Atahan3D',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/varkhen-the-obsidian-oathbreaker-c06ecee8c0094af0a7ed643b261a2ca5',
    uso: 'Armaduras da Armaria e corpo de oponentes da liga, entre eles The Black Knight (malha reduzida, espada e parte da capa removidas, posto na pose de montaria)',
  },
  {
    obra: 'THE HOLY RIDER // Mounted Crusader',
    autor: 'Atahan.Danaci',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/the-holy-rider-mounted-crusader-5211aa7a71c343f0aa11c8cc8c5daf1b',
    uso: 'Estátua "O Cavaleiro Santo" na galeria dos campeões (malha reduzida)',
  },
  {
    obra: 'VELTHARION // The Frostbound Cavalier',
    autor: 'Atahan3D',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/veltharion-the-frostbound-cavalier-c8841ad3814847b4848d526f71a4064f',
    uso: 'Estátua "O Cavaleiro do Gelo" na galeria dos campeões (malha reduzida)',
  },
  {
    obra: 'NOXARIEL // The Sanctified Deathbringer',
    autor: 'Atahan3D',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/noxariel-the-sanctified-deathbringer-be5e75eee7ff470189ba6a0035c67c79',
    uso: 'Cavaleiro do jogador (foice removida, posto na pose de montaria) e estátua "A Ceifadora Santa" na galeria dos campeões (malha reduzida)',
  },
  {
    obra: 'Elmos da loja (10 formas: Capacete Nasal, Bacinete, Bacinete de Focinho, Armete, Elmo de Penacho, Elmo de Torneio, Elmo Alado, Elmo do Dragão, Elmo Real, Elmo Imortal)',
    autor: "Feitos para Knight's Heart: imagem de referência gerada com OpenAI (Codex), modelo 3D gerado com Tripo AI",
    licenca: 'Gerado com IA nas contas do autor do jogo (conferir os termos do plano Tripo antes de uso comercial)',
    link: 'https://www.tripo3d.ai',
    uso: 'Elmos à venda na Armaria; malha reduzida, texturas 1k WebP, metal tingido pela categoria da liga',
  },
];

export const CREDITOS_TECNOLOGIA = ['Three.js (MIT)', 'Rapier — física (Apache-2.0)', 'Vite (MIT)', 'lil-gui (MIT)'];

/** Quem fez o jogo: aparece no topo dos Créditos, no fim da campanha e no README. */
export const CRIADOR = 'Marco Antônio De Araujo Junior';
/** As IAs que criaram o jogo junto com o autor, e o que cada uma fez. */
export const IAS_COCRIADORAS: Array<{ nome: string; papel: string }> = [
  { nome: 'Claude (Anthropic)', papel: 'código, sistemas de jogo, física, áudio e testes' },
  { nome: 'Codex e ChatGPT (OpenAI)', papel: 'identidade visual, ilustrações e imagens de referência' },
  { nome: 'Tripo AI', papel: 'modelos 3D de armaduras, elmos, troféus e plateia' },
  { nome: 'ElevenLabs', papel: 'trilhas, efeitos sonoros e vozes dos lojistas' },
];
