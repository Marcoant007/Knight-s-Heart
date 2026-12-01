/**
 * Créditos exibidos na tela "Créditos". Só entram aqui os assets que o jogo
 * realmente usa (copiar autor/licença/link de assets-raw/CREDITS.md).
 */
export type Credito = { obra: string; autor: string; licenca: string; link: string; uso: string };

export const CREDITOS_ASSETS: Credito[] = [
  {
    obra: 'Talos - full plate armor',
    autor: 'tobiaszz',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/talos-full-plate-armor-8a2db56028c14401ad36906b95abec2d',
    uso: 'Corpo de Dona Inês e Dama Leonor (peças presas às cápsulas do ragdoll) e Elmo de Crista; texturas reduzidas e comprimidas',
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
    uso: 'Bento, o Escudeiro (malha reduzida, espada removida, posto na pose de montaria)',
  },
  {
    obra: 'THE SAVIOR // Dark Fantasy Paladin',
    autor: 'Atahan.Danaci',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/the-savior-dark-fantasy-paladin-f6d775c421654b1eb4a4fdd8e7c85959',
    uso: 'Sir Rodrigo Mão-de-Ferro (machado removido, posto na pose de montaria)',
  },
  {
    obra: 'KORVADEN // The Runebound Axemaster',
    autor: 'Atahan3D',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/korvaden-the-runebound-axemaster-56b55945548942f28359c76820b4e910',
    uso: 'Sir Fernão do Vale Escuro (malha reduzida, machados e parte da capa removidos, posto na pose de montaria)',
  },
  {
    obra: 'VARKHEN // The Obsidian Oathbreaker',
    autor: 'Atahan3D',
    licenca: 'CC-BY-4.0',
    link: 'https://sketchfab.com/3d-models/varkhen-the-obsidian-oathbreaker-c06ecee8c0094af0a7ed643b261a2ca5',
    uso: 'O Cavaleiro Sem Brasão (malha reduzida, espada e parte da capa removidas, posto na pose de montaria)',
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
];

export const CREDITOS_TECNOLOGIA = ['Three.js (MIT)', 'Rapier — física (Apache-2.0)', 'Vite (MIT)', 'lil-gui (MIT)'];
