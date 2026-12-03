/**
 * Catálogo da loja. Cada uma das 16 categorias de liga vende:
 *   8 elmos, 8 escudos, 8 lanças, 8 armaduras e 3 cavalos.
 *
 * Um item = FORMA (o modelo: "Bacinete", "Grande Elmo"…) + ACABAMENTO da
 * categoria (as cores/o metal). Nome: "<forma> <categoria>", ex. "Bacinete do Barão".
 *
 * Cada slot tem 16 formas, das mais simples para as mais nobres. A categoria 1
 * usa as formas 1–8, e a janela anda até a última categoria, que usa as 9–16:
 * formas novas vão aparecendo nas ligas mais altas.
 *
 * Para trocar o visual de uma forma por um modelo 3D de verdade, preencha `glb`
 * nela: todos os itens daquela forma (em todas as categorias) passam a usá-lo.
 * Atributos e preços NÃO ficam aqui: vêm de `equipamentos` em
 * public/config/balanceamento.json.
 */
import type { AjusteLancaGlb, EncaixeElmo, ModeloRef, Slot, Stats } from './equipamentos';

/** Quantos itens de cada slot cada categoria vende. */
export const ITENS_POR_CATEGORIA: Record<Slot, number> = { elmo: 8, escudo: 8, lanca: 8, armadura: 8, cavalo: 3 };

/** Cores de cada categoria, na mesma ordem de CATEGORIAS (src/data/ligas.ts). */
export type Acabamento = { cor: string; detalhe: string };
export const ACABAMENTOS: Acabamento[] = [
  { cor: '#7d7466', detalhe: '#4a3b2a' }, // Escudeiro: ferro velho e couro
  { cor: '#8c6a3f', detalhe: '#5a3d22' }, // Aldeia: bronze
  { cor: '#b0864f', detalhe: '#7c2f2f' }, // Andante: bronze polido
  { cor: '#8f9499', detalhe: '#3d4247' }, // Feira: ferro
  { cor: '#a7adb3', detalhe: '#2f5d8a' }, // Vila: aço
  { cor: '#b8bec4', detalhe: '#7c2f2f' }, // Castelo: aço temperado
  { cor: '#c9ced3', detalhe: '#2f5d8a' }, // Estandarte: prata
  { cor: '#d4d9de', detalhe: '#4b2f6b' }, // Condado: prata lavrada
  { cor: '#dfe3e8', detalhe: '#9e2a2b' }, // Barão: prata nobre
  { cor: '#c9a227', detalhe: '#7c2f2f' }, // Conde: ouro
  { cor: '#d8b13a', detalhe: '#2b2d42' }, // Duque: ouro lavrado
  { cor: '#e2c05a', detalhe: '#6b1d1d' }, // Coroa: ouro claro e carmim
  { cor: '#a8802a', detalhe: '#3a2a1a' }, // Rei: ouro velho
  { cor: '#b38f3a', detalhe: '#1f3b5a' }, // Reino: ouro velho e azul
  { cor: '#e6e8ea', detalhe: '#8fb3c9' }, // Reinos: platina
  { cor: '#2a2a33', detalhe: '#d94f35' }, // Lendas: obsidiana e brasa
];

export type Forma = {
  nome: string;
  descricao: string;
  /** Desenho provisório (0 a 3) enquanto não há modelo 3D. */
  variante: number;
  /** Cor própria da forma; o acabamento da categoria é misturado por cima. */
  tom: string;
  /** Quanto do acabamento entra na cor (0 = só o tom da forma, 1 = só o acabamento). */
  mistura?: number;
  /**
   * Perfil da forma: pontos somados ao atributo principal do item. Leve = mais
   * velocidade; pesado = mais defesa e menos velocidade. É o que faz os 8 itens
   * de uma mesma categoria serem escolhas diferentes, e não só degraus iguais.
   */
  extra?: Partial<Stats>;
  /** Só lanças: material e desenho da lança feita no código (quando não há `glb`). */
  lanca?: EstiloLanca;
  /**
   * Modelo 3D de verdade (opcional). Lanças GLB se ajustam sozinhas (eixo, ponta,
   * guarda e comprimento); correções em `lanca` (AjusteLancaGlb em equipamentos.ts).
   */
  glb?: { caminho: string; encaixe?: EncaixeElmo; escala?: number; escalaXYZ?: [number, number, number]; posicao?: [number, number, number]; rotY?: number; aberto?: boolean; lanca?: AjusteLancaGlb };
};

/**
 * Visual de uma lança feita no código. `material` decide do que ela é feita;
 * `cor` (da forma + categoria) pinta a madeira/tinta, `detalhe` da categoria
 * pinta listras, cintas e guarda.
 */
export type EstiloLanca = {
  material: 'madeira' | 'listrada' | 'pintada' | 'cintada' | 'ferro' | 'aco' | 'ouro' | 'gelo' | 'trovao' | 'fogo' | 'imortal';
  /** Ponta: coroa de 3 dentes (torneio), aguda (guerra), bola (cega) ou cristal. */
  ponta?: 'coroa' | 'aguda' | 'bola' | 'cristal';
  /** Guarda da mão: cone liso, sino curvo, disco largo ou cristal. */
  guarda?: 'cone' | 'sino' | 'disco' | 'cristal';
  /** Espessura da haste (1 = normal). */
  grossura?: number;
};

const ACO = '#a7adb3';
/** Silhuetas normalizadas em 1 m: a calota comum fica em ~30 cm.
 * Abas e ornamentos têm envelopes maiores sem aumentar a cabeça por baixo.
 */
// Human head is ~16 cm wide; leave room for the lining, without enlarging the skull for decorations.
const TAMANHO_ELMO = { comum: 0.28, grande: 0.26, aberto: 0.27, aba: 0.32, penacho: 0.51, torneio: 0.32, alado: 0.35, ornado: 0.37 } as const;
/**
 * RÉGUA DOS ELMOS (encaixe automático): largura de orelha a orelha e altura da borda de baixo.
 * Os elmos que já encaixavam bem têm ~20 cm de largura e a borda ~15 cm abaixo do centro da cabeça.
 * Mude aqui para ajustar todos de uma vez; um elmo pode pedir uma régua própria.
 */
const REGUA: Record<'fechado' | 'celada' | 'justa', EncaixeElmo> = {
  fechado: { largura: 0.205, base: -0.155 },
  celada: { largura: 0.205, base: -0.11, frente: -0.025 },
  justa: { largura: 0.22, altura: 0.32, profundidade: 0.28, base: -0.19, frente: 0.015 },
};

export const FORMAS: Record<Exclude<Slot, 'cavalo'>, Forma[]> = {
  elmo: [
    { nome: 'Capacete Nasal', descricao: 'Cúpula simples com proteção no nariz.', extra: { velocidade: 1 }, variante: 0, tom: '#8a8f94', glb: { caminho: 'models/elmos/capacete-nasal.glb', escala: TAMANHO_ELMO.aberto, escalaXYZ: [1,.85,1], rotY: -Math.PI / 2, posicao: [0, 0.055, 0], aberto: true } },
    { nome: 'Celada Italiana', descricao: 'Aço liso com fenda para os olhos e nuca comprida.', variante: 0, tom: '#6f7378', glb: { caminho: 'models/elmos/novos/celada-italiana.glb', encaixe: REGUA.celada, rotY: 0 } },
    {
      nome: 'Bacinete',
      descricao: 'Viseira pontuda, leve e firme.',
      extra: { velocidade: 1 },
      variante: 1,
      tom: ACO,
      glb: { caminho: 'models/elmos/bacinete.glb', escala: 0.30, escalaXYZ:[1.08,1.08,1], rotY: -Math.PI / 2, posicao: [0, 0, 0.018] },
    },
    { nome: 'Barbuta de Viseira', descricao: 'Crânio pontudo e viseira que se ergue.', variante: 2, extra: { ataque: 1 }, tom: '#8a7a55', glb: { caminho: 'models/elmos/novos/barbuta-viseira.glb', encaixe: REGUA.fechado, rotY: 0 } },
    { nome: 'Elmo de Saboia', descricao: 'Viseira em pala sobre um crânio redondo.', extra: { defesa: 1, velocidade: -1 }, variante: 2, tom: '#9aa0a6', glb: { caminho: 'models/elmos/novos/elmo-saboia.glb', encaixe: { largura: 0.22, altura: 0.29, profundidade: 0.265, base: -0.155, frente: 0.008 }, rotY: 0 } },
    { nome: 'Bacinete de Focinho', descricao: 'A viseira desvia a ponta da lança.', variante: 1, tom: '#b8bec4', glb: { caminho: 'models/elmos/bacinete-de-focinho.glb', escala: TAMANHO_ELMO.comum, escalaXYZ:[1.18,1.08,1.15], rotY: 0, posicao: [0, 0, 0.045] } },
    { nome: 'Elmo Fechado', descricao: 'Viseira de grade e crista canelada.', extra: { defesa: 2, velocidade: -1 }, variante: 2, tom: '#8f9499', glb: { caminho: 'models/elmos/novos/elmo-cavaleiro.glb', encaixe: REGUA.fechado, rotY: Math.PI / 2 } },
    { nome: 'Elmo de Justa', descricao: 'Boca de sapo: só se vê o chão até erguer a cabeça.', extra: { defesa: 1 }, variante: 2, tom: '#c3c8cd', glb: { caminho: 'models/elmos/novos/elmo-justa-sapo.glb', encaixe: REGUA.justa, rotY: Math.PI } },
    { nome: 'Armete', descricao: 'Justo à cabeça, viseira articulada.', extra: { velocidade: 1 }, variante: 1, tom: '#cfd4d9', glb: { caminho: 'models/elmos/armete.glb', escala: TAMANHO_ELMO.comum, escalaXYZ:[1.18,1.08,1.05], rotY: -Math.PI / 2, posicao: [0, 0.005, 0.01] } },
    { nome: 'Elmo de Penacho', descricao: 'Pluma alta para ser visto de longe.', extra: { ataque: 1 }, variante: 2, tom: '#b0b6bc', glb: { caminho: 'models/elmos/elmo-de-penacho.glb', escala: TAMANHO_ELMO.penacho, escalaXYZ:[1.2,1,1], rotY: -Math.PI / 2, posicao: [0, 0.10, -0.025] } },
    { nome: 'Elmo de Torneio', descricao: 'Feito sob medida para a liça.', extra: { defesa: 1 }, variante: 2, tom: '#d0d4d8', glb: { caminho: 'models/elmos/elmo-de-torneio.glb', escala: TAMANHO_ELMO.torneio, escalaXYZ:[1.12,1,1], rotY: -Math.PI / 2, posicao: [0, 0.005, -0.006] } },
    { nome: 'Celada Dourada', descricao: 'Aço polido com orla e roseta de ouro.', extra: { ataque: 1 }, variante: 3, tom: '#d9d2bd', glb: { caminho: 'models/elmos/novos/celada-dourada.glb', encaixe: { ...REGUA.celada, frente: -0.04 }, rotY: 0 } },
    { nome: 'Elmo Alado', descricao: 'Asas de metal batido nas laterais.', extra: { velocidade: 2, defesa: -1 }, variante: 3, tom: '#dcdfe3', glb: { caminho: 'models/elmos/elmo-alado.glb', escala: TAMANHO_ELMO.alado, rotY: -Math.PI / 2, posicao: [0, 0.03, 0] } },
    { nome: 'Elmo do Dragão', descricao: 'Escamas lavradas na cúpula.', extra: { ataque: 2, defesa: -1 }, variante: 3, tom: '#6b5a4a', glb: { caminho: 'models/elmos/elmo-do-dragao.glb', escala: TAMANHO_ELMO.ornado, rotY: -Math.PI / 2, posicao: [0, 0.05, 0] } },
    { nome: 'Elmo Real', descricao: 'Digno de quem joga diante do rei.', extra: { defesa: 1, ataque: 1 }, variante: 3, tom: '#e2d6a8', glb: { caminho: 'models/elmos/elmo-real.glb', escala: TAMANHO_ELMO.ornado, rotY: -Math.PI / 2, posicao: [0, 0.05, 0] } },
    { nome: 'Elmo Imortal', descricao: 'Dizem que nunca foi amassado.', extra: { defesa: 2 }, variante: 3, tom: '#3a3a44', glb: { caminho: 'models/elmos/elmo-imortal-ajustado.glb', escala: TAMANHO_ELMO.comum, escalaXYZ:[1.2,1,1.05], rotY: -Math.PI / 2, posicao: [0, 0.02, -0.005] } },
  ],
  escudo: [
    { nome: 'Broquel', descricao: 'Pequeno e rápido de mover.', extra: { velocidade: 1, defesa: -1 }, variante: 0, tom: '#8a6a45' },
    { nome: 'Escudo de Carvalho', descricao: 'Tábuas grossas de carvalho.', variante: 0, tom: '#6e4a2e' },
    { nome: 'Escudo Heráldico', descricao: 'Pintado com as suas cores.', variante: 1, tom: '#8a6a45' },
    { nome: 'Escudo Rebitado', descricao: 'Borda de ferro rebitado.', extra: { defesa: 1 }, variante: 1, tom: '#6f7378' },
    { nome: 'Escudo de Justa', descricao: 'Recorte para apoiar a lança.', extra: { ataque: 1 }, variante: 2, tom: '#8f9499' },
    { nome: 'Tarja', descricao: 'Curvo, abraça o ombro.', extra: { velocidade: 1 }, variante: 2, tom: '#9aa0a6' },
    { nome: 'Escudo de Bossa', descricao: 'Bossa de metal no centro.', extra: { defesa: 1 }, variante: 2, tom: ACO },
    { nome: 'Escudo Reforçado', descricao: 'Camadas de couro e metal.', extra: { defesa: 2, velocidade: -1 }, variante: 2, tom: '#8a7a55' },
    { nome: 'Escudo de Aço', descricao: 'Aço inteiro, desvia golpes fortes.', extra: { defesa: 1 }, variante: 3, tom: '#b8bec4' },
    { nome: 'Pavês de Torneio', descricao: 'Alto e pesado, quase uma parede.', extra: { defesa: 3, velocidade: -2 }, variante: 3, tom: '#9aa0a6' },
    { nome: 'Escudo Nervurado', descricao: 'Nervuras que espalham o impacto.', extra: { ataque: 1 }, variante: 3, tom: '#cfd4d9' },
    { nome: 'Escudo de Guarda', descricao: 'Usado pela guarda do castelo.', extra: { velocidade: 1 }, variante: 3, tom: '#b0b6bc' },
    { nome: 'Escudo Real', descricao: 'Borda dourada e couro fino.', extra: { ataque: 1, defesa: 1 }, variante: 3, tom: '#e2d6a8' },
    { nome: 'Escudo da Muralha', descricao: 'Nenhuma lança passa daqui.', extra: { defesa: 3, velocidade: -2 }, variante: 3, tom: '#7d8287' },
    { nome: 'Escudo do Bastião', descricao: 'Forjado para durar gerações.', extra: { defesa: 2 }, variante: 3, tom: '#dcdfe3' },
    { nome: 'Escudo Imortal', descricao: 'Ninguém lembra de vê-lo rachar.', extra: { defesa: 2, ataque: 1 }, variante: 3, tom: '#3a3a44' },
  ],
  lanca: [
    // Feitas no código (`lanca`) ou modelos 3D (`glb`). Nos GLB, `pintar` recebe
    // a cor da forma misturada com o detalhe (cor heráldica) da categoria.
    { nome: 'Lança de Pinho', descricao: 'Madeira clara, leve e barata.', extra: { velocidade: 1 }, variante: 0, tom: '#d8b781', mistura: 0.12, lanca: { material: 'madeira', guarda: 'cone', ponta: 'coroa' } },
    { nome: 'Lança de Faia', descricao: 'Madeira firme, golpe honesto.', variante: 0, tom: '#b0824f', mistura: 0.12, lanca: { material: 'madeira', guarda: 'sino', ponta: 'coroa' } },
    { nome: 'Lança Listrada', descricao: 'Listras nas cores da casa.', variante: 1, tom: '#ece5d3', mistura: 0.2, lanca: { material: 'listrada', guarda: 'cone', ponta: 'coroa' } },
    { nome: 'Lança de Carvalho', descricao: 'Carvalho escuro, grossa e difícil de quebrar.', extra: { ataque: 2, velocidade: -1 }, variante: 2, tom: '#6e4528', mistura: 0.1, lanca: { material: 'madeira', guarda: 'disco', ponta: 'bola', grossura: 1.2 } },
    { nome: 'Lança de Ferro', descricao: 'Haste de ferro batido que não verga.', extra: { ataque: 1 }, variante: 1, tom: '#6d7176', mistura: 0.15, lanca: { material: 'ferro', guarda: 'cone', ponta: 'aguda' } },
    { nome: 'Lança Cintada', descricao: 'Madeira presa por cintas de ferro.', extra: { defesa: 1 }, variante: 2, tom: '#9a6a3e', mistura: 0.15, lanca: { material: 'cintada', guarda: 'sino', ponta: 'coroa' } },
    { nome: 'Lança de Torneio', descricao: 'Espiral pintada, feita para quebrar bonito.', variante: 2, tom: '#b3262b', mistura: 0.7, glb: { caminho: 'models/lancas/lanca-bestas.glb', lanca: { pintar: 'Main' } } },
    { nome: 'Lança de Liça', descricao: 'Guarda larga pintada para o torneio.', extra: { velocidade: 1 }, variante: 1, tom: '#a32424', mistura: 0.6, glb: { caminho: 'models/lancas/lanca-justa.glb', lanca: { pintar: 'lambert2', inverter: true, raioGuarda: 0.22 } } },
    { nome: 'Lança de Aço', descricao: 'Aço polido e ponta de guerra.', extra: { ataque: 1 }, variante: 2, tom: '#c9ced3', mistura: 0.3, lanca: { material: 'aco', guarda: 'sino', ponta: 'aguda' } },
    { nome: 'Lança do Arauto', descricao: 'Rubra, anunciada antes de cada justa.', extra: { defesa: 1 }, variante: 3, tom: '#f2efe6', mistura: 0.35, glb: { caminho: 'models/lancas/lanca-rubra.glb' } },
    { nome: 'Lança Lavrada', descricao: 'Cabo entalhado de ponta a ponta.', extra: { velocidade: 1 }, variante: 3, tom: '#c9a46a', mistura: 0.3, glb: { caminho: 'models/lancas/lanca-classica.glb', lanca: { inverter: true, mao: 0.2, guardaExtra: 'sino' } } },
    { nome: 'Lança do Campeão', descricao: 'Cabo de marfim, cintas e guarda de ouro.', extra: { ataque: 1, defesa: 1 }, variante: 3, tom: '#efe6cf', mistura: 0.25, lanca: { material: 'ouro', guarda: 'disco', ponta: 'coroa' } },
    { nome: 'Lança de Gelo', descricao: 'Cristal azul que nunca derrete.', extra: { defesa: 1 }, variante: 3, tom: '#7fbfe8', mistura: 0.1, lanca: { material: 'gelo', guarda: 'cristal', ponta: 'cristal' } },
    { nome: 'Lança do Trovão', descricao: 'Raios correm pela haste; o estalo se ouve na vila.', extra: { ataque: 2, velocidade: -1 }, variante: 3, tom: '#3a414a', mistura: 0.15, lanca: { material: 'trovao', guarda: 'sino', ponta: 'aguda', grossura: 1.1 } },
    { nome: 'Lança de Fogo', descricao: 'Brasa viva da guarda à ponta.', extra: { velocidade: 2 }, variante: 3, tom: '#2a1a12', mistura: 0.1, lanca: { material: 'fogo', guarda: 'cone', ponta: 'aguda' } },
    { nome: 'Lança Imortal', descricao: 'Obsidiana com veios de brasa; nunca se partiu.', extra: { ataque: 2 }, variante: 3, tom: '#17161c', mistura: 0.1, lanca: { material: 'imortal', guarda: 'disco', ponta: 'aguda' } },
  ],
  armadura: [
    { nome: 'Arnês de Aço', descricao: 'Placas lisas de aço, ombreiras arredondadas e saia de malha.', extra: { velocidade: 1 }, variante: 0, tom: '#8d8576' },
    { nome: 'Armadura Carmesim', descricao: 'Placas carmesim, gola alta e reforços nos ombros.', extra: { velocidade: 1 }, variante: 0, tom: '#7a6650' },
    { nome: 'Armadura Esculpida', descricao: 'Placas de aço com filetes de bronze e ombreiras articuladas.', variante: 1, tom: '#8f9499' },
    { nome: 'Armadura Carmesim Reforçada', descricao: 'Placas carmesim, gola alta e reforços nos ombros.', extra: { defesa: 1, velocidade: -1 }, variante: 1, tom: '#7d8287' },
    { nome: 'Arnês do Rei Antigo', descricao: 'Placas negras e douradas, peitoral nervurado e botas de couro.', extra: { defesa: 1 }, variante: 1, tom: '#9a8a6a' },
    { nome: 'Armadura da Cruz Dourada', descricao: 'Armadura negra e dourada com cruzes em relevo.', variante: 2, tom: '#a7adb3' },
    { nome: 'Armadura Carmesim de Campo', descricao: 'Placas carmesim, gola alta e reforços nos ombros.', extra: { velocidade: 1 }, variante: 2, tom: '#6e4a2e' },
    { nome: 'Armadura Milanesa', descricao: 'Placas arredondadas, proteção completa e juntas de malha.', variante: 2, tom: '#b0b6bc' },
    { nome: 'Peitoral de Placas', descricao: 'Placas lisas de aço, ombreiras arredondadas e saia de malha.', extra: { defesa: 1 }, variante: 2, tom: '#b8bec4' },
    { nome: 'Arnês Carmesim de Justa', descricao: 'Placas carmesim, gola alta e reforços nos ombros.', extra: { defesa: 2, velocidade: -1 }, variante: 2, tom: '#c3c8cd' },
    { nome: 'Peitoral Nervurado', descricao: 'Placas de aço com filetes de bronze e ombreiras articuladas.', extra: { ataque: 1 }, variante: 3, tom: '#d4d9de' },
    { nome: 'Peitoral de Torneio', descricao: 'Peitoral de aço e ombreiras articuladas.', extra: { defesa: 3, velocidade: -2 }, variante: 3, tom: '#cfd4d9' },
    { nome: 'Armadura Lavrada', descricao: 'Placas de aço com filetes de bronze e ombreiras articuladas.', extra: { velocidade: 1 }, variante: 3, tom: '#dcdfe3' },
    { nome: 'Armadura Carmesim Real', descricao: 'Placas carmesim, gola alta e reforços nos ombros.', extra: { ataque: 1, defesa: 1 }, variante: 3, tom: '#e2d6a8' },
    { nome: 'Armadura Negra do Bastião', descricao: 'Placas negras e douradas, peitoral nervurado e botas de couro.', extra: { defesa: 3, velocidade: -2 }, variante: 3, tom: '#9aa0a6' },
    { nome: 'Armadura Imortal', descricao: 'Armadura negra e dourada com cruzes em relevo.', extra: { defesa: 2, ataque: 1 }, variante: 3, tom: '#2a2a33' },
  ],
};

/** Pelagens dos cavalos à venda (3 por categoria, em rodízio). */
export const PELAGENS_LOJA: Array<{ nome: string; cor: string }> = [
  { nome: 'Baio', cor: '#a8703f' },
  { nome: 'Alazão', cor: '#c8622a' },
  { nome: 'Castanho', cor: '#6e4a2e' },
  { nome: 'Tordilho', cor: '#cfd0cc' },
  { nome: 'Murzelo', cor: '#34302e' },
  { nome: 'Lobuno', cor: '#8b7d6b' },
  { nome: 'Ruão', cor: '#9a6f5a' },
  { nome: 'Isabel', cor: '#d8c7a6' },
  { nome: 'Zaino', cor: '#4a3a30' },
  { nome: 'Rosilho', cor: '#b9a7a0' },
  { nome: 'Palomino', cor: '#d9b26a' },
  { nome: 'Melado', cor: '#e8d9b5' },
];

/* Os 3 cavalos de cada categoria (Corredor, Corcel, Destrier) ficam em PERFIS_CAVALO, em equipamentos.ts. */

/** Índice (0 a 15) da 1ª forma usada pela categoria (janela de 8 que anda). */
export function primeiraForma(categoria: number, totalFormas: number, totalCategorias: number, porCategoria: number): number {
  if (totalCategorias <= 1) return 0;
  return Math.round((categoria * (totalFormas - porCategoria)) / (totalCategorias - 1));
}

/** Mistura duas cores #rrggbb (t = 0 → a, t = 1 → b). */
export function misturar(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const canal = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((canal(16) << 16) | (canal(8) << 8) | canal(0)).toString(16).padStart(6, '0')}`;
}

/** Visual de uma forma com o acabamento da categoria. */
export function modeloDaForma(f: Forma, a: Acabamento): ModeloRef {
  // Lanças GLB pintadas: a tinta é heráldica (detalhe da categoria), não o metal.
  const cor = misturar(f.tom, f.glb?.lanca?.pintar ? a.detalhe : a.cor, f.mistura ?? 0.5);
  if (f.glb) return { tipo: 'glb', ...f.glb, cor, tinta: a.cor };
  const formaEscudo = FORMAS.escudo.indexOf(f);
  const formaArmadura = FORMAS.armadura.indexOf(f);
  const formaLanca = FORMAS.lanca.indexOf(f);
  return { tipo: 'placeholder', cor, detalhe: a.detalhe, variante: f.variante, ...(formaEscudo >= 0 ? { formaEscudo } : {}), ...(formaArmadura >= 0 ? { formaArmadura } : {}), ...(formaLanca >= 0 ? { formaLanca } : {}) };
}
