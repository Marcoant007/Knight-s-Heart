import { cfg } from '../config/balanceamento';
import type { GameBus } from '../core/Events';
import { EQUIPAMENTO_INICIAL, ITEM_POR_ID, item, SLOTS, somarStats, type Slot, type Stats } from '../data/equipamentos';
import { LIGA } from '../data/oponentes';

const CHAVE = 'justa-de-ferro/save-v1';

export type DadosSave = {
  versao: 1;
  moedas: number;
  possui: string[];
  equipado: Record<Slot, string>;
  /** Índice do próximo oponente da liga ainda não vencido. */
  liga: number;
  vitorias: number;
  derrotas: number;
};

function novo(): DadosSave {
  return {
    versao: 1,
    moedas: cfg().economia.moedasIniciais,
    possui: Object.values(EQUIPAMENTO_INICIAL),
    equipado: { ...EQUIPAMENTO_INICIAL },
    liga: 0,
    vitorias: 0,
    derrotas: 0,
  };
}

/** Progresso salvo no localStorage. Validado ao carregar. */
export class Save {
  dados: DadosSave;

  constructor(private readonly armazenamento: Storage | null = typeof localStorage === 'undefined' ? null : localStorage) {
    this.dados = this.carregar();
  }

  get stats(): Stats {
    return somarStats(SLOTS.map((s) => this.dados.equipado[s]));
  }

  possui(id: string): boolean {
    return this.dados.possui.includes(id);
  }

  comprar(id: string, bus?: GameBus): boolean {
    const it = item(id);
    if (this.possui(id) || this.dados.moedas < it.preco) return false;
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

  registrarPartida(vitoria: boolean, moedas: number, indiceOponente: number): void {
    this.dados.moedas += moedas;
    if (vitoria) {
      this.dados.vitorias += 1;
      if (indiceOponente === this.dados.liga) this.dados.liga = Math.min(LIGA.length, this.dados.liga + 1);
    } else {
      this.dados.derrotas += 1;
    }
    this.salvar();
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

  private carregar(): DadosSave {
    try {
      const bruto = this.armazenamento?.getItem(CHAVE);
      if (!bruto) return novo();
      const d = JSON.parse(bruto) as Partial<DadosSave>;
      const base = novo();
      const possui = Array.isArray(d.possui) ? d.possui.filter((id) => ITEM_POR_ID.has(id)) : base.possui;
      for (const id of base.possui) if (!possui.includes(id)) possui.push(id);
      const equipado = { ...base.equipado };
      for (const slot of SLOTS) {
        const id = d.equipado?.[slot];
        if (id && possui.includes(id) && ITEM_POR_ID.get(id)?.slot === slot) equipado[slot] = id;
      }
      return {
        versao: 1,
        moedas: Number.isFinite(d.moedas) ? Math.max(0, Math.floor(d.moedas!)) : base.moedas,
        possui,
        equipado,
        liga: Number.isFinite(d.liga) ? Math.min(LIGA.length, Math.max(0, Math.floor(d.liga!))) : 0,
        vitorias: Number.isFinite(d.vitorias) ? d.vitorias! : 0,
        derrotas: Number.isFinite(d.derrotas) ? d.derrotas! : 0,
      };
    } catch {
      return novo();
    }
  }
}
