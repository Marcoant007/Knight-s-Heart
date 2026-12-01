import { cfg } from '../config/balanceamento';
import type { GameBus } from '../core/Events';
import { ELMOS_INICIAIS, EQUIPAMENTO_INICIAL, ITEM_POR_ID, item, REEMBOLSO_ITENS_ANTIGOS, SLOTS, somarStats, type Slot, type Stats } from '../data/equipamentos';
import { ehCampeao, OPONENTES_POR_LIGA, TOTAL_LIGAS } from '../data/ligas';
import { premioDeCampeao } from '../game/rules';
import { validarPersonagem, type Personagem } from '../data/personagem';

const CHAVE = 'justa-de-ferro/save-v1';

/** Troféu ganho ao vencer o campeão de uma liga. */
export type Trofeu = { liga: number; /** AAAA-MM-DD */ data: string };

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
};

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
  };
}

export type ResultadoLiga = { campeao: boolean; premio: number };

/** Progresso salvo no localStorage. Validado ao carregar. */
export class Save {
  dados: DadosSave;

  constructor(private readonly armazenamento: Storage | null = typeof localStorage === 'undefined' ? null : localStorage) {
    const { dados, migrado } = this.carregar();
    this.dados = dados;
    if (migrado) this.salvar();
  }

  get stats(): Stats {
    return somarStats(SLOTS.map((s) => this.dados.equipado[s]));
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
    if (this.possui(id) || !this.desbloqueado(id) || this.dados.moedas < it.preco) return false;
    this.dados.moedas -= it.preco;
    this.dados.possui.push(id);
    this.dados.equipado[it.slot] = id;
    this.salvar();
    bus?.emit('purchase', { itemId: id, preco: it.preco });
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
   */
  registrarPartida(vitoria: boolean, moedas: number, liga: number, posicao: number, hoje = new Date()): ResultadoLiga {
    const d = this.dados;
    d.moedas += moedas;
    const r: ResultadoLiga = { campeao: false, premio: 0 };
    if (vitoria) {
      d.vitorias += 1;
      if (liga === d.liga && posicao === d.posicao) {
        if (ehCampeao(posicao)) {
          r.campeao = true;
          r.premio = premioDeCampeao(cfg(), liga);
          d.moedas += r.premio;
          if (!this.temTrofeu(liga)) d.trofeus.push({ liga, data: hoje.toISOString().slice(0, 10) });
          d.liga = Math.min(TOTAL_LIGAS, d.liga + 1);
          d.posicao = 0;
        } else {
          d.posicao += 1;
        }
      }
    } else {
      d.derrotas += 1;
    }
    this.salvar();
    return r;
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
        trofeus.push({ liga: l, data: typeof t?.data === 'string' ? t.data.slice(0, 10) : '' });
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
      };
      return { dados, migrado: reembolso > 0 };
    } catch {
      return { dados: novo(), migrado: false };
    }
  }
}

function inteiro(v: unknown, min: number, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : min;
}
