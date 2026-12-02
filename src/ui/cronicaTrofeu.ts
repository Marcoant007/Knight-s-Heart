import { infoLiga, nomeTrofeu, oponentesDaLiga } from '../data/ligas';
import { nomeCompleto, type Personagem } from '../data/personagem';
import type { Trofeu } from '../systems/Save';

/** Texto da placa do troféu em foco na residência, em tom de crônica antiga. */
export type Cronica = {
  titulo: string;
  /** Torneio e liga, em letra menor. */
  subtitulo: string;
  /** Primeira letra (capitular) e o resto do texto. */
  capitular: string;
  texto: string;
  /** Os 7 que caíram antes do campeão. */
  caminho: string[];
};

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "aos 14 dias do mês de dezembro do Ano da Graça de 2026". */
export function dataAntiga(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number);
  if (!a || !m || !d || m < 1 || m > 12) return '';
  const dia = d === 1 ? 'no primeiro dia' : `aos ${d} dias`;
  return `${dia} do mês de ${MESES[m - 1]} do Ano da Graça de ${a}`;
}

export function cronicaDoTrofeu(t: Trofeu, personagem: Personagem | null): Cronica {
  const info = infoLiga(t.liga);
  const rivais = oponentesDaLiga(t.liga);
  const campeao = rivais[rivais.length - 1];
  const heroi = personagem ? nomeCompleto(personagem) : 'este cavaleiro';
  const quando = t.data ? dataAntiga(t.data) : '';

  let feito: string;
  if (t.placar) {
    const [a, b] = t.placar;
    feito = `e o venceu por ${a} a ${b}`;
  } else {
    feito = 'e o venceu diante de toda a vila';
  }
  if (t.derrubou) feito += ', lançando-o ao chão da liça';
  if (t.elmo && t.elmo > 0) feito += `, com ${t.elmo === 1 ? 'um golpe certeiro' : `${t.elmo} golpes certeiros`} no elmo`;

  const frase =
    `Saibam todos quantos esta placa virem que${quando ? `, ${quando},` : ''} no ${info.torneio}, ` +
    `${heroi} enfrentou ${campeao.nome} ${campeao.titulo}, campeão da ${info.nome}, ${feito}.`;

  return {
    titulo: nomeTrofeu(t.liga),
    subtitulo: `${info.torneio} · ${info.categoria.titulo}`,
    capitular: frase.charAt(0),
    texto: frase.slice(1),
    caminho: rivais.slice(0, -1).map((o) => `${o.nome} ${o.titulo}`),
  };
}
