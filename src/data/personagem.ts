/**
 * Quem é o jogador: nome, casa nobre, brasão e aparência.
 * Tudo aqui é dado — para mudar opções (cores, casas, estilos), edite as listas.
 */
import type { Heraldica } from './oponentes';
import { CABECAS, CABECA_PADRAO, type CabecaId } from './cabecas';

/** Corpo do cavaleiro (o rosto fica sempre sob o elmo). */
export type Aparencia = {
  cabeca: CabecaId;
  /** Multiplica o tamanho do corpo inteiro (1 = padrão). */
  altura: number;
  /** Engrossa braços, pernas e tronco em volta do próprio eixo (1 = padrão). */
  largura: number;
};

export type Personagem = {
  nome: string;
  casa: string;
  lema: string;
  brasao: Heraldica;
  aparencia: Aparencia;
};

// ------------------------------------------------------------------ opções

/** Limites dos controles deslizantes. */
export const ALTURA = { min: 0.92, max: 1.08 };
export const LARGURA = { min: 0.85, max: 1.25 };

/** Esmaltes da heráldica (cores do brasão). */
export const ESMALTES: Array<{ cor: string; nome: string }> = [
  { cor: '#e8c547', nome: 'Ouro' },
  { cor: '#e9e6dc', nome: 'Prata' },
  { cor: '#b3262e', nome: 'Goles (vermelho)' },
  { cor: '#2f5d8a', nome: 'Blau (azul)' },
  { cor: '#2f7a45', nome: 'Sinople (verde)' },
  { cor: '#1c1c1f', nome: 'Sable (preto)' },
  { cor: '#6d3a7c', nome: 'Púrpura' },
  { cor: '#d9762b', nome: 'Laranja' },
];

/** Divisões do campo. `faixa` é a diagonal (nome antigo, mantido nos saves). */
export const DIVISOES: Array<{ id: Heraldica['padrao']; nome: string }> = [
  { id: 'liso', nome: 'Liso' },
  { id: 'partido', nome: 'Partido' },
  { id: 'cortado', nome: 'Cortado' },
  { id: 'esquartelado', nome: 'Esquartelado' },
  { id: 'faixa', nome: 'Banda' },
  { id: 'pala', nome: 'Pala' },
  { id: 'chefe', nome: 'Chefe' },
  { id: 'divisa', nome: 'Divisa' },
  { id: 'cruz', nome: 'Cruz' },
  { id: 'aspa', nome: 'Aspa' },
];

/**
 * Figuras (desenho no centro do brasão). As `desenhada` vêm prontas no código;
 * as `imagem` aparecem quando existe `public/heraldica/<id>.webp`
 * (silhueta preta com fundo transparente — ver artifacts/prompts-gpt.md).
 */
export const FIGURAS: Array<{ id: string; nome: string; tipo: 'desenhada' | 'imagem' }> = [
  { id: 'nenhuma', nome: 'Nenhuma', tipo: 'desenhada' },
  { id: 'estrela', nome: 'Estrela', tipo: 'desenhada' },
  { id: 'cruzeta', nome: 'Cruz', tipo: 'desenhada' },
  { id: 'lua', nome: 'Crescente', tipo: 'desenhada' },
  { id: 'torre', nome: 'Torre', tipo: 'desenhada' },
  { id: 'coroa', nome: 'Coroa', tipo: 'desenhada' },
  { id: 'flor', nome: 'Flor-de-lis', tipo: 'desenhada' },
  { id: 'espada', nome: 'Espada', tipo: 'desenhada' },
  { id: 'sol', nome: 'Sol', tipo: 'desenhada' },
  { id: 'leao', nome: 'Leão', tipo: 'imagem' },
  { id: 'aguia', nome: 'Águia', tipo: 'imagem' },
  { id: 'dragao', nome: 'Dragão', tipo: 'imagem' },
  { id: 'lobo', nome: 'Lobo', tipo: 'imagem' },
  { id: 'javali', nome: 'Javali', tipo: 'imagem' },
  { id: 'cavalo', nome: 'Cavalo', tipo: 'imagem' },
  { id: 'grifo', nome: 'Grifo', tipo: 'imagem' },
  { id: 'urso', nome: 'Urso', tipo: 'imagem' },
];

/** Casas nobres sugeridas (inventadas). Escolher uma preenche o brasão; dá para mudar depois. */
export const CASAS: Array<{ nome: string; lema: string; brasao: Heraldica }> = [
  { nome: 'Casa de Valdoria', lema: 'Firme como a serra.', brasao: { primaria: '#2f5d8a', secundaria: '#e8c547', padrao: 'partido', figura: 'torre', corFigura: '#e9e6dc' } },
  { nome: 'Casa Montargil', lema: 'Quem cai, levanta.', brasao: { primaria: '#b3262e', secundaria: '#e8c547', padrao: 'chefe', figura: 'leao', corFigura: '#e8c547' } },
  { nome: 'Casa de Ferronegro', lema: 'Do ferro, a honra.', brasao: { primaria: '#1c1c1f', secundaria: '#e9e6dc', padrao: 'liso', figura: 'espada', corFigura: '#e9e6dc' } },
  { nome: 'Casa Albarrã', lema: 'Vigiamos a fronteira.', brasao: { primaria: '#e9e6dc', secundaria: '#2f7a45', padrao: 'cruz', figura: 'nenhuma', corFigura: '#2f7a45' } },
  { nome: 'Casa de Solmar', lema: 'Do mar nasce o sol.', brasao: { primaria: '#2f5d8a', secundaria: '#e9e6dc', padrao: 'cortado', figura: 'sol', corFigura: '#e8c547' } },
  { nome: 'Casa Corvália', lema: 'Asas na tempestade.', brasao: { primaria: '#6d3a7c', secundaria: '#1c1c1f', padrao: 'divisa', figura: 'aguia', corFigura: '#e9e6dc' } },
  { nome: 'Casa de Lírio Alto', lema: 'Graça e aço.', brasao: { primaria: '#e9e6dc', secundaria: '#2f5d8a', padrao: 'esquartelado', figura: 'flor', corFigura: '#e8c547' } },
  { nome: 'Casa Vargas do Norte', lema: 'O inverno não nos dobra.', brasao: { primaria: '#2f7a45', secundaria: '#e9e6dc', padrao: 'faixa', figura: 'lobo', corFigura: '#1c1c1f' } },
];

export const APARENCIA_PADRAO: Aparencia = { cabeca: CABECA_PADRAO, altura: 1, largura: 1 };

export const PERSONAGEM_PADRAO: Personagem = {
  nome: '',
  casa: CASAS[0].nome,
  lema: CASAS[0].lema,
  brasao: { ...CASAS[0].brasao },
  aparencia: { ...APARENCIA_PADRAO },
};

export const LIMITE_NOME = 20;
export const LIMITE_CASA = 28;
export const LIMITE_LEMA = 40;

// ------------------------------------------------------------------ validação

const HEX = /^#[0-9a-f]{6}$/i;
const cor = (v: unknown, padrao: string) => (typeof v === 'string' && HEX.test(v) ? v : padrao);
const texto = (v: unknown, limite: number, padrao: string) => (typeof v === 'string' ? v.trim().slice(0, limite) : padrao);
const entre = (v: unknown, lim: { min: number; max: number }) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(lim.max, Math.max(lim.min, v)) : 1;
const umDe = <T extends string>(v: unknown, opcoes: readonly T[], padrao: T): T => (opcoes.includes(v as T) ? (v as T) : padrao);

/** Corrige qualquer valor estranho vindo do save (ou devolve null se não for um personagem). */
export function validarPersonagem(bruto: unknown): Personagem | null {
  if (!bruto || typeof bruto !== 'object') return null;
  const p = bruto as Partial<Personagem>;
  const nome = texto(p.nome, LIMITE_NOME, '');
  if (!nome) return null;
  const b = (p.brasao ?? {}) as Partial<Heraldica>;
  const a = (p.aparencia ?? {}) as Partial<Aparencia>;
  return {
    nome,
    casa: texto(p.casa, LIMITE_CASA, PERSONAGEM_PADRAO.casa) || PERSONAGEM_PADRAO.casa,
    lema: texto(p.lema, LIMITE_LEMA, ''),
    brasao: {
      primaria: cor(b.primaria, '#2f5d8a'),
      secundaria: cor(b.secundaria, '#e8c547'),
      padrao: umDe(b.padrao, DIVISOES.map((d) => d.id), 'liso'),
      figura: umDe(b.figura, FIGURAS.map((f) => f.id), 'nenhuma'),
      corFigura: cor(b.corFigura, '#e9e6dc'),
    },
    aparencia: {
      cabeca: umDe(a.cabeca, Object.keys(CABECAS) as CabecaId[], CABECA_PADRAO),
      altura: entre(a.altura, ALTURA),
      largura: entre(a.largura, LARGURA),
    },
  };
}

export function nomeCompleto(p: Personagem): string {
  const casa = p.casa.replace(/^Casa\s+/i, '');
  const preposicao = /^(de|do|da|dos|das)\s/i.test(casa) ? '' : 'de ';
  return `${p.nome} ${preposicao}${casa}`;
}
