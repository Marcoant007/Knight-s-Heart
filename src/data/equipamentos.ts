/**
 * Tabela única de equipamentos. Loja, save e partida leem daqui.
 * Os itens à venda são gerados a partir de src/data/catalogo.ts.
 * `modelo` descreve o visual: por enquanto é um placeholder procedural
 * (cor + variante); quando houver GLB otimizado, use { tipo: 'glb', caminho }.
 */
import { cfg } from '../config/balanceamento';
import { crescimentoDoPremio } from '../game/rules';
import { ACABAMENTOS, FORMAS, ITENS_POR_CATEGORIA, modeloDaForma, PELAGENS_LOJA, primeiraForma } from './catalogo';
import { CATEGORIAS, LIGAS_POR_CATEGORIA } from './ligas';
import type { Heraldica } from './oponentes';
export type Slot = 'cavalo' | 'lanca' | 'armadura' | 'elmo' | 'escudo';

export const SLOTS: Slot[] = ['cavalo', 'lanca', 'armadura', 'elmo', 'escudo'];

export const NOME_SLOT: Record<Slot, string> = {
  cavalo: 'Cavalo',
  lanca: 'Lança',
  armadura: 'Armadura',
  elmo: 'Elmo',
  escudo: 'Escudo',
};

/**
 * ataque (lança), defesa (armadura/elmo/escudo), velocidade (máxima do cavalo)
 * e arrancada (quanto o cavalo sai e acelera; o peso demais tira arrancada).
 */
export type Stats = { ataque: number; defesa: number; velocidade: number; arrancada: number };

export const STATS_ZERO: Stats = { ataque: 0, defesa: 0, velocidade: 0, arrancada: 0 };

/**
 * Régua dos elmos: o jogo mede o modelo ao carregar e o deixa com esta LARGURA (m, de
 * orelha a orelha) e com a borda de baixo nesta altura (`base`, m em relação ao centro
 * da cabeça; o pescoço fica em −0,13). `frente` empurra para a frente (+) ou para trás (−).
 */
export type EncaixeElmo = { largura: number; base: number; frente?: number; altura?: number; profundidade?: number };

export type ModeloRef =
  | { tipo: 'placeholder'; cor: string; detalhe: string; variante: number; formaEscudo?: number; formaArmadura?: number; formaLanca?: number }
  | {
      tipo: 'glb';
      caminho: string;
      cor?: string;
      /** Ajuste do modelo ao socket (o pivô do GLB fica no centro da caixa). */
      escala?: number;
      escalaXYZ?: [number, number, number];
      /** Componente já separado dentro de um GLB compartilhado. */
      parte?: string;
      posicao?: [number, number, number];
      rotY?: number;
      /** Tinge o metal do modelo com esta cor (acabamento da categoria: bronze, prata, ouro…). */
      tinta?: string;
      /** Abertura frontal: mantém uma cabeça coberta por tecido dentro do elmo. */
      aberto?: boolean;
      /** Encaixe automático (régua dos elmos): ver `EncaixeElmo` em catalogo.ts. Substitui escala/posição. */
      encaixe?: EncaixeElmo;
      /** Só lanças GLB: ajustes para o modelo virar lança de justa. */
      lanca?: AjusteLancaGlb;
    };

/**
 * Lança GLB: o código acha sozinho o eixo comprido, a guarda (trecho mais
 * largo) e a ponta (a extremidade longe da guarda). Corrija aqui quando errar.
 */
export type AjusteLancaGlb = {
  /** Regex dos materiais que trocam de cor para a cor do item. */
  pintar?: string;
  /** A ponta é a outra extremidade. */
  inverter?: boolean;
  /** Onde fica a mão, de 0 (fundo) a 1 (ponta). Sem isto: no trecho mais largo. */
  mao?: number;
  /** Raio máximo da guarda depois de ajustada (m). Padrão 0,17. */
  raioGuarda?: number;
  /** Põe uma guarda feita no código (para modelos sem guarda, como lanças de guerra). */
  guardaExtra?: 'cone' | 'sino' | 'disco';
};

export type Item = {
  id: string;
  /** Elmo recortado de um corpo GLB (id em src/data/corpos.ts); `modelo` fica só para a cor do cartão. */
  elmoDeCorpo?: string;
  slot: Slot;
  nome: string;
  descricao: string;
  preco: number;
  stats: Stats;
  modelo: ModeloRef;
  /** Liga (0 a 79) a partir da qual o item pode ser comprado. Antes disso dá para ver e provar. */
  ligaMinima: number;
  /** Categoria de liga (0 a 15) do catálogo; itens iniciais não têm. */
  categoria?: number;
  /** Armadura, elmo, escudo e lança: peso (1 a 10). Lança pesada = mira lenta; corpo pesado = menos arrancada. */
  peso?: number;
  /** Cavalo: quanto peso (armadura + elmo + escudo) ele leva sem perder arrancada. */
  carga?: number;
  /** Cavalo: perfil (Corredor, Corcel, Destrier). */
  perfil?: PerfilCavalo;
};

export type PerfilCavalo = 'corredor' | 'corcel' | 'destrier';
/** Os 3 cavalos de cada categoria, nesta ordem. vel/arr multiplicam o atributo do degrau. */
export const PERFIS_CAVALO: Record<PerfilCavalo, { nome: string; descricao: string; vel: number; arr: number; defesa: number }> = {
  corredor: { nome: 'Corredor', descricao: 'Arranca muito rápido, mas leva pouco peso.', vel: 0.85, arr: 1.4, defesa: 0 },
  corcel: { nome: 'Corcel', descricao: 'Equilibrado na largada e na carga.', vel: 1, arr: 1, defesa: 0 },
  destrier: { nome: 'Destrier', descricao: 'Lento para sair, mas leva armadura pesada e bate forte.', vel: 1.15, arr: 0.65, defesa: 0.1 },
};
export const ORDEM_PERFIS: PerfilCavalo[] = ['corredor', 'corcel', 'destrier'];

const ph = (cor: string, detalhe: string, variante: number): ModeloRef => ({ tipo: 'placeholder', cor, detalhe, variante });

/** Todos os cavalos usam o modelo de referência; a cor tinge a pelagem. */
export const CAVALO_REFERENCIA = 'models/cavalos/cavalo_referencia.glb';
export const cavaloGlb = (cor: string): ModeloRef => ({ tipo: 'glb', caminho: CAVALO_REFERENCIA, cor });

/** Corpo do cavaleiro do jogador (id em src/data/corpos.ts); a armadura equipada tinge o metal. */
export const CORPO_JOGADOR = 'noxariel';
/** Brasão do jogador (escudo, manta do cavalo). */
export const HERALDICA_JOGADOR: Heraldica = { primaria: '#2f5d8a', secundaria: '#e8c547', padrao: 'partido' };
/** Com este elmo equipado o jogador usa o elmo da própria armadura; com qualquer outro, o da loja. */
export const ELMO_DO_CORPO = 'elmo-capelo';
/** Elmos de blocos foram feitos para a cabeça-esfera; no corpo Talos ficam menores. */
export const ESCALA_ELMO_BLOCOS_TALOS = 0.74;

/** Itens iniciais (grátis, já vêm com todo cavaleiro). O resto vem do catálogo. */
const INICIAIS: Item[] = [
  { id: 'cavalo-baio', slot: 'cavalo', nome: 'Baio de Estábulo', descricao: 'Firme, mas sem pressa.', preco: 0, ligaMinima: 0, carga: 15, perfil: 'corcel', stats: { ataque: 0, defesa: 0, velocidade: 10, arrancada: 10 }, modelo: cavaloGlb('#a8703f') },
  { id: 'lanca-freixo', slot: 'lanca', nome: 'Lança de Freixo', descricao: 'Madeira simples de treino.', preco: 0, ligaMinima: 0, peso: 4, stats: { ataque: 10, defesa: 0, velocidade: 0, arrancada: 0 }, modelo: ph('#c9a46a', '#6b4a2b', 0) },
  { id: 'armadura-gibao', slot: 'armadura', nome: 'Armadura de Origem', descricao: 'Aço negro com cruzes douradas.', preco: 0, ligaMinima: 0, peso: 6, stats: { ataque: 0, defesa: 6, velocidade: 0, arrancada: 0 }, modelo: ph('#8d8576', '#5c5346', 0) },
  // Os 3 elmos iniciais: escolhe-se um na criação.
  { id: 'elmo-capelo', slot: 'elmo', elmoDeCorpo: 'noxariel', nome: 'Elmo de Origem', descricao: 'Negro e dourado, máscara recortada.', preco: 0, ligaMinima: 0, peso: 3, stats: { ataque: 0, defesa: 2, velocidade: 0, arrancada: 0 }, modelo: ph('#3a3530', '#c9a227', 0) },
  { id: 'elmo-cruzado', slot: 'elmo', elmoDeCorpo: 'salvador', nome: 'Elmo de Cruzado', descricao: 'Fechado, com crista e proteção facial.', preco: 0, ligaMinima: 0, peso: 3, stats: { ataque: 0, defesa: 2, velocidade: 0, arrancada: 0 }, modelo: ph('#9aa0a6', '#7c2f2f', 0) },
  { id: 'elmo-escudeiro', slot: 'elmo', elmoDeCorpo: 'vagabundo', nome: 'Elmo de Escudeiro', descricao: 'Simples, leve e honesto.', preco: 0, ligaMinima: 0, peso: 3, stats: { ataque: 0, defesa: 2, velocidade: 0, arrancada: 0 }, modelo: ph('#7d7466', '#4a3b2a', 0) },
  { id: 'elmo-mughal', slot: 'elmo', nome: 'Elmo Mughal', descricao: 'Cúpula de aço, rosto aberto e camalha articulada.', preco: 0, ligaMinima: 0, peso: 3, stats: { ataque: 0, defesa: 2, velocidade: 0, arrancada: 0 }, modelo: { tipo:'glb', caminho:'models/malha/mughal-partes.glb', parte:'helmet_Final_0', escala:1, escalaXYZ:[1,.75,1.12], posicao:[0,.083,0], aberto:true } },
  { id: 'escudo-tabua', slot: 'escudo', nome: 'Escudo de Tábua', descricao: 'Madeira com reforço de couro.', preco: 0, ligaMinima: 0, peso: 4, stats: { ataque: 0, defesa: 2, velocidade: 0, arrancada: 0 }, modelo: ph('#8a6a45', '#e8e1d0', 0) },
];

/** Atributo principal de cada slot e a chave do preço no balanceamento. */
const ATRIBUTO: Record<Slot, keyof Stats> = { cavalo: 'velocidade', lanca: 'ataque', armadura: 'defesa', elmo: 'defesa', escudo: 'defesa' };
const CHAVE_PRECO = { cavalo: 'precoCavalo', lanca: 'precoLanca', armadura: 'precoArmadura', elmo: 'precoElmo', escudo: 'precoEscudo' } as const;
const CHAVE_PESO = { lanca: 'pesoBaseLanca', armadura: 'pesoBaseArmadura', elmo: 'pesoBaseElmo', escudo: 'pesoBaseEscudo' } as const;
const CHAVE_CARGA = { corredor: 'cargaCorredor', corcel: 'cargaCorcel', destrier: 'cargaDestrier' } as const;

/**
 * Peso de uma peça: a base do slot menos a "leveza" da forma (o `extra.velocidade`
 * da forma: +1 = leve, −2 = bem pesada). Mínimo 1.
 */
export function pesoDaForma(slot: Exclude<Slot, 'cavalo'>, leveza: number): number {
  const e = cfg().equipamentos;
  return Math.max(1, Math.round(e[CHAVE_PESO[slot]] - leveza * e.pesoPorPontoDeLeveza));
}

/**
 * Item do catálogo: atributos, peso e preço são calculados na hora a partir do
 * balanceamento (assim mudar o JSON muda a loja inteira).
 * `ordem` = posição do item na escada do slot (0 = o mais fraco de todos).
 */
function itemDoCatalogo(base: Omit<Item, 'stats' | 'preco' | 'peso' | 'carga'>, ordem: number, total: number, extra: Partial<Stats> = {}): Item {
  const slot = base.slot;
  const porCat = ITENS_POR_CATEGORIA[slot];
  const k = ordem % porCat;
  const leveza = extra.velocidade ?? 0;
  const it: Item = {
    ...base,
    get stats(): Stats {
      const e = cfg().equipamentos;
      const t = Math.pow(total > 1 ? ordem / (total - 1) : 1, e.curvaStats);
      const ini = e[`${slot}Inicial`];
      const fim = e[`${slot}Final`];
      const degrau = ini + (fim - ini) * t;
      const s: Stats = { ...STATS_ZERO };
      if (slot === 'cavalo') {
        const p = PERFIS_CAVALO[base.perfil ?? 'corcel'];
        s.velocidade = Math.round(degrau * p.vel);
        s.arrancada = Math.round(degrau * p.arr);
        s.defesa = Math.round(degrau * p.defesa);
        return s;
      }
      // Pesado = atributo principal maior (bonusPorPeso por ponto acima da base do slot).
      const peso = pesoDaForma(slot, leveza);
      s[ATRIBUTO[slot]] = Math.round(degrau * (1 + (peso - e[CHAVE_PESO[slot]]) * e.bonusPorPeso));
      // A "velocidade" da forma virou peso; ataque/defesa extras continuam somando.
      s.ataque += extra.ataque ?? 0;
      s.defesa += extra.defesa ?? 0;
      return s;
    },
    get preco(): number {
      const c = cfg();
      // O preço sobe a cada liga no mesmo ritmo do prêmio de campeão (precoAcompanhaPremio = 1):
      // com 3000 + 2000 por liga, um item da liga 10 custa 7× o da liga 1, como o prêmio.
      const vitoria = c.economia.moedasVitoria * crescimentoDoPremio(c, base.ligaMinima, c.equipamentos.precoAcompanhaPremio);
      // Dentro da categoria, o 1º item custa precoItemMaisBarato do preço cheio; o último, 100%.
      const fracao = porCat > 1 ? k / (porCat - 1) : 1;
      const escala = c.equipamentos.precoItemMaisBarato + (1 - c.equipamentos.precoItemMaisBarato) * fracao;
      return Math.max(10, Math.round((c.equipamentos[CHAVE_PRECO[slot]] * vitoria * escala) / 10) * 10);
    },
  };
  if (slot === 'cavalo') {
    Object.defineProperty(it, 'carga', { enumerable: true, get: () => cfg().equipamentos[CHAVE_CARGA[base.perfil ?? 'corcel']] });
  } else {
    Object.defineProperty(it, 'peso', { enumerable: true, get: () => pesoDaForma(slot, leveza) });
  }
  return it;
}

function gerarCatalogo(): Item[] {
  const itens: Item[] = [];
  const nCat = CATEGORIAS.length;
  for (const slot of SLOTS) {
    const porCat = ITENS_POR_CATEGORIA[slot];
    const total = nCat * porCat;
    for (let c = 0; c < nCat; c++) {
      const categoria = CATEGORIAS[c];
      const sufixo = categoria.nome.replace(/^Liga\s+/, '');
      const acabamento = ACABAMENTOS[c % ACABAMENTOS.length];
      for (let k = 0; k < porCat; k++) {
        const ordem = c * porCat + k;
        const ligaMinima = c * LIGAS_POR_CATEGORIA + Math.floor((k * LIGAS_POR_CATEGORIA) / porCat);
        const id = `${slot}-${String(c + 1).padStart(2, '0')}-${k + 1}`;
        let base: Omit<Item, 'stats' | 'preco'>;
        let extra: Partial<Stats> | undefined;
        if (slot === 'cavalo') {
          const pelagem = PELAGENS_LOJA[ordem % PELAGENS_LOJA.length];
          const perfil = ORDEM_PERFIS[k % ORDEM_PERFIS.length];
          base = { id, slot, nome: `${PERFIS_CAVALO[perfil].nome} ${pelagem.nome} ${sufixo}`, descricao: PERFIS_CAVALO[perfil].descricao, ligaMinima, categoria: c, perfil, modelo: cavaloGlb(pelagem.cor) };
        } else {
          const formas = FORMAS[slot];
          const forma = formas[Math.min(formas.length - 1, primeiraForma(c, formas.length, nCat, porCat) + k)];
          base = { id, slot, nome: `${forma.nome} ${sufixo}`, descricao: forma.descricao, ligaMinima, categoria: c, modelo: modeloDaForma(forma, acabamento) };
          extra = forma.extra;
        }
        itens.push(itemDoCatalogo(base, ordem, total, extra));
      }
    }
  }
  return itens;
}

export const ITENS: Item[] = [...INICIAIS, ...gerarCatalogo()];

/**
 * Itens que existiam antes do catálogo (ids antigos). Quem tinha comprado
 * recebe o preço de volta em moedas ao carregar o save.
 */
export const REEMBOLSO_ITENS_ANTIGOS: Record<string, number> = {
  'cavalo-alazao': 180,
  'cavalo-tordilho': 450,
  'cavalo-murzelo': 950,
  'lanca-listrada': 160,
  'lanca-carvalho': 420,
  'lanca-campea': 900,
  'armadura-cota': 170,
  'armadura-placas': 440,
  'armadura-gotica': 920,
  'elmo-crista': 260,
  'elmo-bacinete': 140,
  'elmo-sapo': 380,
  'elmo-coroado': 820,
  'escudo-heraldico': 150,
  'escudo-ecranche': 400,
  'escudo-aco': 860,
};

/** Elmos que todo cavaleiro já tem; escolhe-se um na criação. */
export const ELMOS_INICIAIS = ['elmo-capelo', 'elmo-cruzado', 'elmo-escudeiro', 'elmo-mughal'];

export const ITEM_POR_ID = new Map(ITENS.map((item) => [item.id, item]));

export const EQUIPAMENTO_INICIAL: Record<Slot, string> = {
  cavalo: 'cavalo-baio',
  lanca: 'lanca-freixo',
  armadura: 'armadura-gibao',
  elmo: 'elmo-capelo',
  escudo: 'escudo-tabua',
};

export function item(id: string): Item {
  const found = ITEM_POR_ID.get(id);
  if (!found) throw new Error(`Item desconhecido: ${id}`);
  return found;
}

export function somarStats(ids: Iterable<string>): Stats {
  const total: Stats = { ...STATS_ZERO };
  for (const id of ids) {
    const s = item(id).stats;
    total.ataque += s.ataque;
    total.defesa += s.defesa;
    total.velocidade += s.velocidade;
    total.arrancada += s.arrancada;
  }
  return total;
}

/** O que o equipamento completo dá: atributos (arrancada já com a perda por peso), peso e carga. */
export type Ficha = {
  stats: Stats;
  /** Peso de armadura + elmo + escudo. */
  pesoCorpo: number;
  /** Carga do cavalo. */
  carga: number;
  /** Peso da lança (deixa a mira lenta). */
  pesoLanca: number;
  /** Arrancada do cavalo antes da perda por peso. */
  arrancadaCavalo: number;
};

export function fichaDoEquipamento(equipado: Record<Slot, string>): Ficha {
  const c = cfg();
  const stats = somarStats(SLOTS.map((s) => equipado[s]));
  const pesoCorpo = (['armadura', 'elmo', 'escudo'] as const).reduce((soma, s) => soma + (item(equipado[s]).peso ?? 0), 0);
  const carga = item(equipado.cavalo).carga ?? c.equipamentos.cargaCorcel;
  const arrancadaCavalo = stats.arrancada;
  const excesso = Math.max(0, pesoCorpo - carga);
  const fator = Math.max(c.cavalo.arrancadaMinima, 1 - excesso * c.cavalo.perdaPorPesoExcedente);
  stats.arrancada = Math.round(arrancadaCavalo * fator);
  return { stats, pesoCorpo, carga, pesoLanca: item(equipado.lanca).peso ?? c.equipamentos.pesoBaseLanca, arrancadaCavalo };
}
