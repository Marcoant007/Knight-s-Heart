import type { Slot } from '../data/equipamentos';
import type { Personagem } from '../data/personagem';
import type { Golpe, Impulso, Zona } from '../game/rules';

/**
 * Mensagens do duelo entre amigos. Sobe o número quando o formato mudar: os
 * dois lados precisam estar na mesma versão do jogo.
 */
export const VERSAO_PROTOCOLO = 3;

/** Tamanho máximo da mensagem de vitória (provocação). */
export const PROVOCACAO_MAX = 80;

/** O que cada jogador manda de si ao entrar na sala. Os atributos são recalculados por quem recebe. */
export type PerfilDuelo = {
  personagem: Personagem;
  equipado: Record<Slot, string>;
  /** Moedas na bolsa: o anfitrião não deixa apostar mais do que os dois têm. */
  moedas: number;
  /** Ligas (0–79) cujo campeão já venceu: a sala mostra os troféus de cada um. */
  trofeus: number[];
};

/** Mensagens da justa em andamento (a `Justa` lê e escreve). */
export type MsgJusta =
  /** Convidado → anfitrião: terminei a passada anterior, pode começar a `n`. */
  | { k: 'prontoPassada'; n: number }
  /** Anfitrião → convidado: começa a passada `n` com este atraso do sinal. */
  | { k: 'passada'; n: number; sinalEm: number }
  /** Os dois: larguei. */
  | { k: 'largada'; n: number; reacao: number }
  /** Os dois, ~15 vezes por segundo: onde estou e quão rápido (z no MEU referencial). */
  | { k: 'pos'; n: number; z: number; v: number }
  /** Os dois: travei a mira nesta zona (só para a lança do rival apontar certo). */
  | { k: 'mira'; n: number; zona: Zona | null }
  /** Os dois, no momento do impacto: o meu golpe. */
  | { k: 'golpe'; n: number; zona: Zona | null; qualidade: number; bonusTarde: number; velocidade: number }
  /** Anfitrião → convidado: os dois golpes resolvidos (o anfitrião decide). */
  | { k: 'resultado'; n: number; anfitriao: Golpe; convidado: Golpe };

/** Mensagens da sala (antes e depois das justas). */
export type MsgSala =
  | { t: 'ola'; versao: number; perfil: PerfilDuelo }
  /** Anfitrião → convidado: quanto vale a próxima justa (0 = na brotheragem). Desfaz os "pronto". */
  | { t: 'aposta'; valor: number }
  /** Pronto (ou não) para a aposta `aposta`; `provocacao` aparece para o amigo se eu vencer. */
  | { t: 'pronto'; impulso: Impulso | null; aposta: number; provocacao: string }
  | { t: 'comecar'; duelo: number; aposta: number }
  /** Desisti no meio da justa (o amigo leva a aposta). */
  | { t: 'desisto' }
  | { t: 'ping' }
  | { t: 'tchau' }
  | { t: 'justa'; m: MsgJusta };

/** O lado da rede que a `Justa` enxerga. */
export interface CanalDuelo {
  readonly anfitriao: boolean;
  enviar(m: MsgJusta): void;
  /** Mensagens recebidas desde a última chamada. */
  receber(): MsgJusta[];
}
