import { cfg } from '../config/balanceamento';
import type { GameBus } from '../core/Events';
import { ELMOS_INICIAIS, EQUIPAMENTO_INICIAL, fichaDoEquipamento, ITEM_POR_ID, ITENS, item, REEMBOLSO_ITENS_ANTIGOS, SLOTS, type Ficha, type Slot, type Stats } from '../data/equipamentos';
import { ehCampeao, LIGAS_POR_CATEGORIA, OPONENTES_POR_LIGA, TOTAL_LIGAS } from '../data/ligas';
import { calcularEspolios, descontoDoRenome, IMPULSOS, nivelRenome, premioDeCampeao, type Espolios, type Impulso, type ImpulsoReal, type ResultadoPartida } from '../game/rules';
import { createSeededRandom } from '../utils/random';
import { validarPersonagem, type Personagem } from '../data/personagem';

const CHAVE = 'justa-de-ferro/save-v1';

/** Troféu ganho ao vencer o campeão de uma liga. */
export type Trofeu = {
  liga: number;
  /** AAAA-MM-DD */
  data: string;
  /** Pontos [seus, do campeão] na luta que deu o troféu (saves antigos não têm). */
  placar?: [number, number];
  /** Derrubou o campeão do cavalo nessa luta? */
  derrubou?: boolean;
  /** Golpes no elmo do campeão nessa luta. */
  elmo?: number;
};

export type DadosSave = {
  /** 1 = sem personagem; 2 = liga única de 6 oponentes. Saves antigos são convertidos ao carregar. */
  versao: 3;
  /** Quem é o jogador. null = ainda não criou (abre a criação de cavaleiro). */
  personagem: Personagem | null;
  moedas: number;
  possui: string[];
  equipado: Record<Slot, string>;
  /** Liga atual (0 = primeira). TOTAL_LIGAS = venceu todas. */
  liga: number;
  /** Próximo oponente a vencer dentro da liga atual (0 a 7; o 7 é o campeão). */
  posicao: number;
  trofeus: Trofeu[];
  vitorias: number;
  derrotas: number;
  /** Popularidade (0 a renome.maximo do balanceamento). */
  renome: number;
  /** Bolsa de impulsos: quantos o jogador tem de cada. */
  impulsos: Record<ImpulsoReal, number>;
};

function impulsosIniciais(): Record<ImpulsoReal, number> {
  const n = Math.max(0, Math.round(cfg().impulsos.iniciais));
  return Object.fromEntries(IMPULSOS.map((i) => [i, n])) as Record<ImpulsoReal, number>;
}

function novo(): DadosSave {
  return {
    versao: 3,
    personagem: null,
    moedas: cfg().economia.moedasIniciais,
    possui: [...new Set([...Object.values(EQUIPAMENTO_INICIAL), ...ELMOS_INICIAIS])],
    equipado: { ...EQUIPAMENTO_INICIAL },
    liga: 0,
    posicao: 0,
    trofeus: [],
    vitorias: 0,
    derrotas: 0,
    renome: 0,
    impulsos: impulsosIniciais(),
  };
}

export type ResultadoLiga = {
  campeao: boolean;
  /** Prêmio de campeão (moedas). */
  premio: number;
  /** Moedas, renome e prêmios da luta (null no treino). */
  espolios: Espolios | null;
  /** Total de moedas que entrou (luta + renome + nobre + campeão). */
  moedas: number;
  /** Item ganho de espólio (id), se caiu um. */
  itemGanho: string | null;
};

/** O que o Justa conta da partida para o Save calcular os espólios. */
export type PartidaJogada = ResultadoPartida & { golpesNoElmo: number; acertos: number };

export const SEM_RESULTADO: ResultadoLiga = { campeao: false, premio: 0, espolios: null, moedas: 0, itemGanho: null };

/** Progresso salvo no localStorage. Validado ao carregar. */
export class Save {
  dados: DadosSave;

  constructor(private readonly armazenamento: Storage | null = typeof localStorage === 'undefined' ? null : localStorage) {
    const { dados, migrado } = this.carregar();
    this.dados = dados;
    if (migrado) this.salvar();
  }

  /** Atributos do equipamento (arrancada já com a perda por peso) + peso e carga. */
  get ficha(): Ficha {
    return fichaDoEquipamento(this.dados.equipado);
  }

  get stats(): Stats {
    return this.ficha.stats;
  }

  get nivelRenome(): number {
    return nivelRenome(cfg(), this.dados.renome);
  }

  /** Preço com o desconto do renome. */
  preco(id: string): number {
    const cheio = item(id).preco;
    const desconto = descontoDoRenome(cfg(), this.nivelRenome);
    return desconto > 0 ? Math.max(10, Math.round((cheio * (1 - desconto)) / 10) * 10) : cheio;
  }

  /** Gasta 1 impulso da bolsa. false se não tiver (aí a luta vai sem impulso). */
  gastarImpulso(impulso: Impulso): boolean {
    if (impulso === 'nenhum') return true;
    if ((this.dados.impulsos[impulso] ?? 0) <= 0) return false;
    this.dados.impulsos[impulso] -= 1;
    this.salvar();
    return true;
  }

  /** Põe ou tira moedas da bolsa (aposta do duelo entre amigos). Nunca fica negativa. */
  ajustarMoedas(delta: number): void {
    if (!Number.isFinite(delta) || delta === 0) return;
    this.dados.moedas = Math.max(0, Math.floor(this.dados.moedas + delta));
    this.salvar();
  }

  possui(id: string): boolean {
    return this.dados.possui.includes(id);
  }

  /** O jogador já chegou à liga que libera este item? (antes disso só dá para ver e provar) */
  desbloqueado(id: string): boolean {
    return this.dados.liga >= item(id).ligaMinima;
  }

  comprar(id: string, bus?: GameBus): boolean {
    const it = item(id);
    const preco = this.preco(id);
    if (this.possui(id) || !this.desbloqueado(id) || this.dados.moedas < preco) return false;
    this.dados.moedas -= preco;
    this.dados.possui.push(id);
    this.dados.equipado[it.slot] = id;
    this.salvar();
    bus?.emit('purchase', { itemId: id, preco });
    bus?.emit('equip', { itemId: id });
    return true;
  }

  equipar(id: string, bus?: GameBus): boolean {
    if (!this.possui(id)) return false;
    this.dados.equipado[item(id).slot] = id;
    this.salvar();
    bus?.emit('equip', { itemId: id });
    return true;
  }

  /** Já pode desafiar este oponente? (ligas passadas: todos; liga atual: até o próximo). */
  liberado(liga: number, posicao: number): boolean {
    const d = this.dados;
    return liga < d.liga || (liga === d.liga && posicao <= d.posicao);
  }

  vencido(liga: number, posicao: number): boolean {
    const d = this.dados;
    return liga < d.liga || (liga === d.liga && posicao < d.posicao);
  }

  temTrofeu(liga: number): boolean {
    return this.dados.trofeus.some((t) => t.liga === liga);
  }

  /**
   * Fim de partida da liga. Vencer o próximo oponente avança; vencer o campeão
   * pela primeira vez dá o troféu, o prêmio de campeão e abre a próxima liga.
   * Calcula e aplica os espólios: moedas (com bônus de renome), renome e o
   * prêmio sorteado (impulso, bolsa de nobre ou item).
   */
  registrarPartida(p: PartidaJogada, liga: number, posicao: number, hoje = new Date()): ResultadoLiga {
    const c = cfg();
    const d = this.dados;
    const revanche = this.vencido(liga, posicao);
    const campeaoPrimeiraVez = p.vitoria && !revanche && liga === d.liga && posicao === d.posicao && ehCampeao(posicao);
    // Semente: muda a cada luta, mas é sempre a mesma para a mesma luta (testes).
    const rng = createSeededRandom(0x5a1d + (d.vitorias + d.derrotas) * 7919 + liga * 131 + posicao * 17);
    const esp = calcularEspolios(c, { ...p, liga, posicao, revanche, campeaoPrimeiraVez, renome: d.renome }, rng);
    const r: ResultadoLiga = { campeao: false, premio: 0, espolios: esp, moedas: esp.moedasBase + esp.moedasRenome, itemGanho: null };
    d.renome = esp.renomeDepois;

    if (p.vitoria) {
      d.vitorias += 1;
      if (liga === d.liga && posicao === d.posicao) {
        if (ehCampeao(posicao)) {
          r.campeao = true;
          r.premio = premioDeCampeao(c, liga);
          r.moedas += r.premio;
          if (!this.temTrofeu(liga)) {
            d.trofeus.push({
              liga,
              data: hoje.toISOString().slice(0, 10),
              placar: [p.pontosJogador, p.pontosOponente],
              derrubou: p.derrubouOponente,
              elmo: p.golpesNoElmo,
            });
          }
          d.liga = Math.min(TOTAL_LIGAS, d.liga + 1);
          d.posicao = 0;
        } else {
          d.posicao += 1;
        }
      }
    } else if (!p.empate) {
      d.derrotas += 1;
    }

    // Prêmios sorteados
    for (let i = 0; i < esp.premios.length; i++) {
      const pr = esp.premios[i];
      if (pr.tipo === 'impulso') d.impulsos[pr.impulso] = (d.impulsos[pr.impulso] ?? 0) + 1;
      else if (pr.tipo === 'nobre') r.moedas += pr.moedas;
      else {
        const id = this.sortearItem(liga, rng);
        if (id) {
          d.possui.push(id);
          r.itemGanho = id;
        } else {
          // Já tem tudo da categoria: o nobre paga em moedas.
          const moedas = Math.max(10, Math.round(esp.moedasBase * c.espolios.bolsaNobre * 2));
          esp.premios[i] = { tipo: 'nobre', moedas };
          r.moedas += moedas;
        }
      }
    }
    d.moedas += r.moedas;
    this.salvar();
    return r;
  }

  /** Um item da categoria da luta que o jogador ainda não tem e já pode comprar. */
  private sortearItem(liga: number, rng: () => number): string | null {
    const categoria = Math.floor(liga / LIGAS_POR_CATEGORIA);
    const opcoes = ITENS.filter((i) => i.categoria === categoria && !this.possui(i.id) && this.desbloqueado(i.id));
    if (opcoes.length === 0) return null;
    return opcoes[Math.min(opcoes.length - 1, Math.floor(rng() * opcoes.length))].id;
  }

  /** Cria ou edita o personagem (nome, casa, brasão, aparência). */
  definirPersonagem(p: Personagem): boolean {
    const valido = validarPersonagem(p);
    if (!valido) return false;
    this.dados.personagem = valido;
    this.salvar();
    return true;
  }

  apagar(): void {
    this.dados = novo();
    this.salvar();
  }

  salvar(): void {
    try {
      this.armazenamento?.setItem(CHAVE, JSON.stringify(this.dados));
    } catch {
      // modo privado / cota cheia: o jogo continua sem salvar
    }
  }

  /** `migrado` = algo mudou na conversão (ex.: reembolso de itens antigos) e precisa ser salvo. */
  private carregar(): { dados: DadosSave; migrado: boolean } {
    try {
      const bruto = this.armazenamento?.getItem(CHAVE);
      if (!bruto) return { dados: novo(), migrado: false };
      const d = JSON.parse(bruto) as Partial<Omit<DadosSave, 'versao'>> & { versao?: number };
      const base = novo();
      const possuiBruto = Array.isArray(d.possui) ? d.possui.filter((id): id is string => typeof id === 'string') : base.possui;
      const possui = possuiBruto.filter((id) => ITEM_POR_ID.has(id));
      // Itens que saíram da loja (antes do catálogo por liga) voltam como moedas.
      const reembolso = possuiBruto.reduce((soma, id) => soma + (ITEM_POR_ID.has(id) ? 0 : (REEMBOLSO_ITENS_ANTIGOS[id] ?? 0)), 0);
      for (const id of base.possui) if (!possui.includes(id)) possui.push(id);
      const equipado = { ...base.equipado };
      for (const slot of SLOTS) {
        const id = d.equipado?.[slot];
        if (id && possui.includes(id) && ITEM_POR_ID.get(id)?.slot === slot) equipado[slot] = id;
      }
      // Liga: saves v1/v2 tinham uma liga só de 6 oponentes; vira a liga 1, mesmo ponto.
      let liga = 0;
      let posicao = 0;
      if (d.versao === 3) {
        liga = inteiro(d.liga, 0, TOTAL_LIGAS);
        posicao = liga >= TOTAL_LIGAS ? 0 : inteiro(d.posicao, 0, OPONENTES_POR_LIGA - 1);
      } else {
        posicao = inteiro(d.liga, 0, OPONENTES_POR_LIGA - 1);
      }
      const trofeus: Trofeu[] = [];
      const brutos = Array.isArray(d.trofeus) ? d.trofeus : [];
      for (let l = 0; l < liga; l++) {
        const t = brutos.find((x) => x && x.liga === l);
        const tr: Trofeu = { liga: l, data: typeof t?.data === 'string' ? t.data.slice(0, 10) : '' };
        const pl = t?.placar;
        if (Array.isArray(pl) && pl.length === 2 && pl.every((n) => Number.isFinite(n))) tr.placar = [Math.max(0, Math.round(pl[0])), Math.max(0, Math.round(pl[1]))];
        if (typeof t?.derrubou === 'boolean') tr.derrubou = t.derrubou;
        if (Number.isFinite(t?.elmo)) tr.elmo = Math.max(0, Math.round(t!.elmo!));
        trofeus.push(tr);
      }
      const dados: DadosSave = {
        versao: 3,
        personagem: validarPersonagem(d.personagem),
        moedas: (Number.isFinite(d.moedas) ? Math.max(0, Math.floor(d.moedas!)) : base.moedas) + reembolso,
        possui,
        equipado,
        liga,
        posicao,
        trofeus,
        vitorias: Number.isFinite(d.vitorias) ? d.vitorias! : 0,
        derrotas: Number.isFinite(d.derrotas) ? d.derrotas! : 0,
        renome: Number.isFinite(d.renome) ? Math.max(0, Math.min(cfg().renome.maximo, Math.round(d.renome!))) : 0,
        impulsos: lerImpulsos(d.impulsos),
      };
      return { dados, migrado: reembolso > 0 || possuiBruto.some(id => !ITEM_POR_ID.has(id)) };
    } catch {
      return { dados: novo(), migrado: false };
    }
  }
}

/** Saves antigos não têm bolsa de impulsos: ganham a bolsa inicial. */
function lerImpulsos(v: unknown): Record<ImpulsoReal, number> {
  const base = impulsosIniciais();
  if (!v || typeof v !== 'object') return base;
  const o = v as Record<string, unknown>;
  for (const i of IMPULSOS) base[i] = inteiro(o[i], 0, 99);
  return base;
}

function inteiro(v: unknown, min: number, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : min;
}
