import type { Golpe, Travamento, Zona } from '../game/rules';
import type { AudioScene } from '../audio/catalog';
import type { MerchantSpeech, MerchantVoiceState } from '../audio/merchantCatalog';

export type Lado = 'jogador' | 'oponente';
export type Vec3 = { x: number; y: number; z: number };

/**
 * Eventos de gameplay. A lógica da justa só emite; VFX, áudio, câmera e UI
 * se inscrevem. Nenhum código de gameplay chama esses sistemas diretamente.
 */
export type GameEvents = {
  audio_scene: { scene: AudioScene };
  ui_select: Record<string, never>;
  merchant_speech: MerchantSpeech;
  merchant_voice: MerchantVoiceState;
  merchant_stop: Record<string, never>;
  passada_intro: { numero: number; total: number };
  preparar: Record<string, never>;
  sinal_largada: Record<string, never>;
  largada_queimada: { lado: Lado };
  charge_start: { lado: Lado; reacao: number; bonus: number };
  toque_galope: { medidor: number };
  faixa_medidor: { faixa: 'baixa' | 'verde' | 'alta' | 'vermelha' };
  aim_start: Record<string, never>;
  aim_lock: Travamento;
  lance_hit: { atacante: Lado; golpe: Golpe; ponto: Vec3; direcao: Vec3 };
  lance_break: { atacante: Lado; ponto: Vec3; direcao: Vec3; forca: number };
  lance_miss: { atacante: Lado };
  unhorse: { lado: Lado; ponto: Vec3; direcao: Vec3; impulso: number; zona: Zona | null };
  passada_fim: { pontosJogador: number; pontosOponente: number; texto: string; textoRival?: string };
  partida_fim: { vitoria: boolean; empate: boolean; texto: string };
  quintain_hit: { forca: number };
  quintain_golpe: Record<string, never>;
  purchase: { itemId: string; preco: number };
  equip: { itemId: string };
};

type Handler<T> = (payload: T) => void;

export class EventBus<E extends Record<string, unknown>> {
  private readonly handlers = new Map<keyof E, Set<Handler<never>>>();

  on<K extends keyof E>(type: K, handler: Handler<E[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    set.add(handler as Handler<never>);
    return () => set?.delete(handler as Handler<never>);
  }

  emit<K extends keyof E>(type: K, payload: E[K]): void {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const handler of set) (handler as Handler<E[K]>)(payload);
  }

  clear(): void {
    this.handlers.clear();
  }
}

export type GameBus = EventBus<GameEvents>;
