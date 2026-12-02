/**
 * As 80 ligas: 16 categorias × 5 ligas (I a V), 8 oponentes cada.
 * O 8º oponente é o CAMPEÃO da liga: vencê-lo dá o troféu e libera a próxima.
 *
 * Os oponentes são gerados a partir de listas de nomes (sempre os mesmos, por
 * semente fixa). Para criar um oponente "à mão", coloque-o em OPONENTES_FIXOS.
 * A força (atributos, mira, ritmo) vem de `ligas` em public/config/balanceamento.json.
 */
import { cfg } from '../config/balanceamento';
import { createSeededRandom } from '../utils/random';
import type { Stats } from './equipamentos';
import type { Impulso } from '../game/rules';
import type { Heraldica, Oponente } from './oponentes';
import { DIVISOES, ESMALTES } from './personagem';

export const OPONENTES_POR_LIGA = 8;
export const LIGAS_POR_CATEGORIA = 5;

/** Metal do troféu: um degrau por categoria, do mais simples ao mais nobre (cores em src/data/trofeus.ts). */
export type Metal =
  | 'cobreFosco' | 'cobre' | 'bronze' | 'latao' | 'aco' | 'acoPolido' | 'prataVelha' | 'prata'
  | 'prataPolida' | 'ouroVelho' | 'ouro' | 'ouroPolido' | 'ouroReal' | 'ouroImperial' | 'platina' | 'lenda';
export type Pedestal = 'madeira' | 'pedra' | 'pedraClara' | 'marmore' | 'marmoreNegro' | 'obsidiana';

export type Categoria = {
  /** Nome da liga sem o número: "Liga do Escudeiro". */
  nome: string;
  /** Título que o jogador ganha ao vencer a última liga da categoria. */
  titulo: string;
  metal: Metal;
  pedestal: Pedestal;
};

/** Da mais fácil para a mais difícil. Mude os nomes à vontade. */
export const CATEGORIAS: Categoria[] = [
  { nome: 'Liga do Escudeiro', titulo: 'Escudeiro', metal: 'cobreFosco', pedestal: 'madeira' },
  { nome: 'Liga da Aldeia', titulo: 'Cavaleiro de Aldeia', metal: 'cobre', pedestal: 'madeira' },
  { nome: 'Liga do Andante', titulo: 'Cavaleiro Andante', metal: 'bronze', pedestal: 'pedra' },
  { nome: 'Liga da Feira', titulo: 'Cavaleiro de Feira', metal: 'latao', pedestal: 'pedra' },
  { nome: 'Liga da Vila', titulo: 'Cavaleiro da Vila', metal: 'aco', pedestal: 'pedra' },
  { nome: 'Liga do Castelo', titulo: 'Cavaleiro de Castelo', metal: 'acoPolido', pedestal: 'pedraClara' },
  { nome: 'Liga do Estandarte', titulo: 'Cavaleiro Bandeirado', metal: 'prataVelha', pedestal: 'pedraClara' },
  { nome: 'Liga do Condado', titulo: 'Cavaleiro do Condado', metal: 'prata', pedestal: 'pedraClara' },
  { nome: 'Liga do Barão', titulo: 'Cavaleiro do Barão', metal: 'prataPolida', pedestal: 'marmore' },
  { nome: 'Liga do Conde', titulo: 'Cavaleiro do Conde', metal: 'ouroVelho', pedestal: 'marmore' },
  { nome: 'Liga do Duque', titulo: 'Cavaleiro do Duque', metal: 'ouro', pedestal: 'marmore' },
  { nome: 'Liga da Coroa', titulo: 'Cavaleiro da Coroa', metal: 'ouroPolido', pedestal: 'marmoreNegro' },
  { nome: 'Liga do Rei', titulo: 'Cavaleiro do Rei', metal: 'ouroReal', pedestal: 'marmoreNegro' },
  { nome: 'Liga do Reino', titulo: 'Campeão do Reino', metal: 'ouroImperial', pedestal: 'marmoreNegro' },
  { nome: 'Liga dos Reinos', titulo: 'Campeão dos Reinos', metal: 'platina', pedestal: 'obsidiana' },
  { nome: 'Liga das Lendas', titulo: 'Lenda das Justas', metal: 'lenda', pedestal: 'obsidiana' },
];

export const TOTAL_LIGAS = CATEGORIAS.length * LIGAS_POR_CATEGORIA;

const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** Vilas onde cada torneio acontece (inventadas). Repetem a cada 40 ligas. */
const VILAS = [
  'Ashcombe', 'Blackmoor', 'Thornbury', 'Ravenscar', 'Highcliff', 'Stonebridge', 'Greywater', 'Oakhurst',
  'Redmarsh', 'Wyndham', 'Coldharbour', 'Eastmarch', 'Harrowfield', 'Ironwood', 'Kingsbridge', 'Lowmere',
  'Marrowdale', 'Northwold', 'Oxbury', 'Pendleford', 'Queensholt', 'Rookwood', 'Saltmere', 'Thistlewood',
  'Underhill', 'Valemont', 'Westerly', 'Yarrowby', 'Briarcliff', 'Darkvale', 'Elmstead', 'Foxmoor',
  'Glenhallow', 'Hollowmere', 'Kestrelby', 'Larkspur', 'Mistmoor', 'Netherby', 'Oakridge', 'Silverbrook',
];

export type InfoLiga = {
  indice: number;
  categoria: Categoria;
  indiceCategoria: number;
  /** 1 a 5 dentro da categoria. */
  numero: number;
  /** "Liga do Escudeiro II" */
  nome: string;
  /** "Torneio de Alvorinha" */
  torneio: string;
};

export function infoLiga(indice: number): InfoLiga {
  const i = Math.max(0, Math.min(TOTAL_LIGAS - 1, indice));
  const indiceCategoria = Math.floor(i / LIGAS_POR_CATEGORIA);
  const numero = (i % LIGAS_POR_CATEGORIA) + 1;
  const categoria = CATEGORIAS[indiceCategoria];
  return {
    indice: i,
    categoria,
    indiceCategoria,
    numero,
    nome: `${categoria.nome} ${ROMANOS[numero - 1]}`,
    torneio: `Torneio de ${VILAS[i % VILAS.length]}`,
  };
}

/** Nome do troféu: "Troféu da Liga do Escudeiro II". */
export const nomeTrofeu = (indice: number) => `Troféu da ${infoLiga(indice).nome}`;

// ------------------------------------------------------------------ oponentes

type Identidade = Omit<Oponente, 'stats' | 'precisao' | 'ritmo' | 'reacao' | 'impulso'> & { estilo: Estilo };
type Estilo = 'equilibrado' | 'ofensivo' | 'defensivo' | 'veloz';

/** Oponentes feitos à mão: `"liga-posição"` (as duas contando do 0). Só a identidade; a força vem da curva. */
export const OPONENTES_FIXOS: Record<string, Omit<Identidade, 'id'>> = {
  '0-0': { nome: 'Sir Edwin', titulo: 'of Lowmere', estilo: 'equilibrado', heraldica: { primaria: '#6b8f3a', secundaria: '#e8e1d0', padrao: 'liso' }, corCavalo: '#b08a5c', corpo: 'vagabundo', ambiente: 'dia' },
  '0-3': { nome: 'Sir Osric', titulo: 'the Swift', estilo: 'veloz', heraldica: { primaria: '#2f6f73', secundaria: '#f0c94a', padrao: 'faixa' }, corCavalo: '#8a5a38', corpo: 'talos', ambiente: 'dia' },
  '0-7': { nome: 'Sir Roderick', titulo: 'Ironhand', estilo: 'ofensivo', heraldica: { primaria: '#4b5560', secundaria: '#d94f35', padrao: 'cruz' }, corCavalo: '#c4c4c0', corpo: 'salvador', ambiente: 'tarde' },
  '1-7': { nome: 'Sir Lionel', titulo: 'the Crimson', estilo: 'ofensivo', heraldica: { primaria: '#9e2a2b', secundaria: '#f2efe6', padrao: 'partido' }, corCavalo: '#c8622a', corpo: 'talos', ambiente: 'tarde' },
  '2-7': { nome: 'Sir Fenwick', titulo: 'of Darkvale', estilo: 'defensivo', heraldica: { primaria: '#2b2d42', secundaria: '#8d99ae', padrao: 'faixa' }, corCavalo: '#3a3430', corpo: 'korvaden', ambiente: 'entardecer' },
  [`${TOTAL_LIGAS - 1}-7`]: { nome: 'The Black Knight', titulo: 'of No House', estilo: 'equilibrado', heraldica: { primaria: '#151515', secundaria: '#3a3a3a', padrao: 'liso' }, corCavalo: '#2a2624', corpo: 'varkhen', ambiente: 'entardecer' },
};

const NOMES = [
  'Aldric', 'Alaric', 'Ambrose', 'Anselm', 'Aymer', 'Baldwin', 'Bertram', 'Cedric', 'Conrad', 'Cuthbert', 'Edmund', 'Edric',
  'Fulk', 'Gareth', 'Geoffrey', 'Gilbert', 'Giles', 'Godfrey', 'Guy', 'Hamon', 'Hereward', 'Hugh', 'Humphrey', 'Lambert',
  'Leofric', 'Mortimer', 'Odo', 'Oswin', 'Percival', 'Ralph', 'Randolph', 'Raymond', 'Reginald', 'Roland', 'Simon', 'Stephen',
  'Theobald', 'Thurstan', 'Tristram', 'Ulric', 'Walter', 'Warin', 'William', 'Wystan', 'Brandon', 'Corwin', 'Duncan', 'Everard',
];
const APELIDOS = [
  'the Bold', 'the Grim', 'Ironhand', 'the Relentless', 'Stoneheart', 'the Unbroken', 'the Black', 'the Red',
  'the Silent', 'Lancebreaker', 'the Hawk', 'the Wolf', 'the Steadfast', 'the Merciless', 'the Unyielding', 'Shieldbreaker',
  'the Elder', 'the Young', 'Thunderhoof', 'Blackthorn', 'the Iron', 'the Pale', 'Greymane', 'the Valiant',
];
const CORPOS_OPONENTES = ['talos', 'vagabundo', 'salvador', 'korvaden', 'varkhen'];
const PELAGENS = ['#a8703f', '#8a5a38', '#c8622a', '#cfd0cc', '#34302e', '#b08a5c', '#6e4a2e', '#d8c7a6', '#4a3a30'];
const FIGURAS_OPONENTES = ['nenhuma', 'estrela', 'cruzeta', 'lua', 'torre', 'coroa', 'flor', 'espada', 'sol'];
const ESTILOS: Estilo[] = ['equilibrado', 'ofensivo', 'defensivo', 'veloz'];
const AMBIENTES: Oponente['ambiente'][] = ['dia', 'tarde', 'entardecer'];

const cacheLigas = new Map<number, Identidade[]>();

function identidades(liga: number): Identidade[] {
  let lista = cacheLigas.get(liga);
  if (lista) return lista;
  const rng = createSeededRandom(0x5eed + liga * 7919);
  const pegar = <T,>(arr: readonly T[]) => arr[Math.floor(rng() * arr.length)];
  const usados = new Set<string>();
  lista = [];
  for (let p = 0; p < OPONENTES_POR_LIGA; p++) {
    let primeiro = pegar(NOMES);
    for (let t = 0; t < 8 && usados.has(primeiro); t++) primeiro = pegar(NOMES);
    usados.add(primeiro);
    const apelido = pegar(APELIDOS);
    const deVila = rng() < 0.4;
    const vila = pegar(VILAS);
    const cores = ESMALTES.map((e) => e.cor);
    const primaria = pegar(cores);
    let secundaria = pegar(cores);
    while (secundaria === primaria) secundaria = pegar(cores);
    const heraldica: Heraldica = {
      primaria,
      secundaria,
      padrao: pegar(DIVISOES).id,
      figura: pegar(FIGURAS_OPONENTES),
      corFigura: rng() < 0.5 ? '#e8c547' : '#e9e6dc',
    };
    const gerado: Identidade = {
      id: `l${liga}-o${p}`,
      nome: `Sir ${primeiro}`,
      titulo: deVila ? `of ${vila}` : apelido,
      estilo: pegar(ESTILOS),
      heraldica,
      corCavalo: pegar(PELAGENS),
      corpo: pegar(CORPOS_OPONENTES),
      ambiente: AMBIENTES[(liga + p) % AMBIENTES.length],
    };
    const fixo = OPONENTES_FIXOS[`${liga}-${p}`];
    lista.push(fixo ? { ...fixo, id: gerado.id } : gerado);
  }
  cacheLigas.set(liga, lista);
  return lista;
}

/** 0 no primeiro oponente da liga 1, 1 no campeão da liga 80. */
export function progressoGlobal(liga: number, posicao: number): number {
  return (liga * OPONENTES_POR_LIGA + posicao) / (TOTAL_LIGAS * OPONENTES_POR_LIGA - 1);
}

export const ehCampeao = (posicao: number) => posicao === OPONENTES_POR_LIGA - 1;

/** O oponente pronto para a justa (identidade + força calculada agora, com o balanceamento atual). */
export function oponente(liga: number, posicao: number): Oponente {
  const id = identidades(liga)[posicao];
  const c = cfg().ligas;
  const g = progressoGlobal(liga, posicao);
  const t = Math.pow(g, c.curvaStats);
  const campeao = ehCampeao(posicao);
  const base = (c.statsInicial + (c.statsFinal - c.statsInicial) * t) * (campeao ? 1 + c.bonusCampeao : 1);
  const v = c.variacaoEstilo;
  const mult: Record<Estilo, [number, number, number]> = {
    equilibrado: [1, 1, 1],
    ofensivo: [1 + v, 1 - v / 2, 1 - v / 2],
    defensivo: [1 - v / 2, 1 + v, 1 - v / 2],
    veloz: [1 - v / 2, 1 - v / 2, 1 + v],
  };
  const [a, d, s] = mult[id.estilo];
  // Arrancada: o "Cavalo veloz" sai na frente; o "Muralha" (armadura pesada) sai devagar.
  const arr = id.estilo === 'veloz' ? 1 + v : id.estilo === 'defensivo' ? 1 - v : 1;
  const stats: Stats = { ataque: Math.round(base * a), defesa: Math.round(base * d), velocidade: Math.round(base * s), arrancada: Math.round(base * arr) };
  const lerp = (x: number, y: number) => x + (y - x) * g;
  const extra = campeao ? 0.04 : 0;
  const { estilo: _estilo, ...resto } = id;
  return {
    ...resto,
    stats,
    impulso: impulsoDoOponente(liga, posicao, id.estilo),
    precisao: Math.min(0.97, lerp(c.precisaoInicial, c.precisaoFinal) + extra),
    ritmo: Math.min(0.99, lerp(c.ritmoInicial, c.ritmoFinal) + extra),
    reacao: Math.max(0.15, lerp(c.reacaoInicial, c.reacaoFinal) - extra * 0.5),
  };
}

const IMPULSO_DO_ESTILO: Record<Estilo, Exclude<Impulso, 'nenhum'>> = { equilibrado: 'velocidade', ofensivo: 'forca', defensivo: 'defesa', veloz: 'arrancada' };

/**
 * O campeão sempre usa o impulso do seu estilo. Os outros às vezes usam: a chance
 * (impulsos.chanceOponente) cresce com a posição na liga. Sempre o mesmo para a
 * mesma luta (semente fixa), então dá para ver antes e se preparar.
 */
function impulsoDoOponente(liga: number, posicao: number, estilo: Estilo): Impulso {
  if (ehCampeao(posicao)) return IMPULSO_DO_ESTILO[estilo];
  const sorte = createSeededRandom(0x1b9 + liga * 131 + posicao * 17)();
  const chance = cfg().impulsos.chanceOponente * (posicao / (OPONENTES_POR_LIGA - 2));
  return sorte < chance ? IMPULSO_DO_ESTILO[estilo] : 'nenhum';
}

export function oponentesDaLiga(liga: number): Oponente[] {
  return Array.from({ length: OPONENTES_POR_LIGA }, (_, p) => oponente(liga, p));
}

/** Estilo do oponente em palavras (aparece na lista da liga). */
export function estiloDe(liga: number, posicao: number): string {
  return { equilibrado: 'Equilibrado', ofensivo: 'Golpe forte', defensivo: 'Muralha', veloz: 'Cavalo veloz' }[identidades(liga)[posicao].estilo];
}
