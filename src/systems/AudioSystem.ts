import type { GameBus } from '../core/Events';

/**
 * Áudio 100% sintetizado (Web Audio) e dirigido por eventos. Serve de
 * provisório até existirem sons gravados; a interface de eventos não muda.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private mestre: GainNode | null = null;
  private ruido: AudioBuffer | null = null;
  private publico: { fonte: AudioBufferSourceNode; ganho: GainNode } | null = null;
  private faseGalope = 0;
  private readonly desinscrever: Array<() => void> = [];
  volume = 0.8;

  constructor(bus: GameBus) {
    const destravar = () => {
      void this.destravar();
      window.removeEventListener('pointerdown', destravar);
      window.removeEventListener('keydown', destravar);
    };
    window.addEventListener('pointerdown', destravar);
    window.addEventListener('keydown', destravar);

    const on = bus.on.bind(bus);
    this.desinscrever.push(
      on('preparar', () => this.tom(220, 0.12, 'square', 0.05)),
      on('sinal_largada', () => this.trompa()),
      on('largada_queimada', () => this.tom(110, 0.35, 'sawtooth', 0.12)),
      on('toque_galope', (e) => this.tom(500 + e.medidor * 500, 0.05, 'triangle', 0.035)),
      on('faixa_medidor', (e) => e.faixa === 'vermelha' && this.tom(160, 0.25, 'square', 0.06)),
      on('aim_start', () => this.sopro(0.6, 300, 2400, 0.12)),
      on('aim_lock', (e) => this.tom(e.zona ? 880 : 300, 0.08, 'square', 0.06)),
      on('lance_hit', (e) => this.impacto(0.6 + Math.min(1, e.golpe.razao) * 0.6)),
      on('lance_break', () => this.estalo()),
      on('lance_miss', () => this.sopro(0.35, 1200, 400, 0.08)),
      on('unhorse', () => {
        this.metal();
        this.ovacao(2.6, 0.3);
      }),
      on('quintain_hit', () => this.ovacao(1.2, 0.12)),
      on('partida_fim', (e) => (e.vitoria ? this.fanfarra() : this.tom(147, 0.9, 'sawtooth', 0.08))),
      on('purchase', () => {
        this.tom(1318, 0.12, 'triangle', 0.08);
        setTimeout(() => this.tom(1760, 0.2, 'triangle', 0.08), 90);
      }),
    );
  }

  async destravar(): Promise<void> {
    if (this.ctx) return;
    const Classe = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Classe) return;
    this.ctx = new Classe();
    this.mestre = this.ctx.createGain();
    this.mestre.gain.value = this.volume;
    this.mestre.connect(this.ctx.destination);
    const n = this.ctx.sampleRate * 2;
    this.ruido = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = this.ruido.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < n; i += 1) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (s / 0x7fffffff) * 2 - 1;
    }
    await this.ctx.resume();
  }

  /** Cascos no ritmo do galope + murmúrio do público. dt real. */
  atualizar(dt: number, velocidadeMs: number, emPartida: boolean): void {
    if (!this.ctx || !this.ruido) return;
    this.ajustarPublico(emPartida ? 0.035 : 0);
    if (velocidadeMs < 0.5) return;
    const antes = this.faseGalope;
    this.faseGalope = (this.faseGalope + (velocidadeMs / 3.2) * dt) % 1;
    // Galope: três batidas curtas e uma pausa.
    for (const b of [0, 0.12, 0.24]) {
      if (cruzou(antes, this.faseGalope, b)) this.casco(0.05 + Math.min(0.12, velocidadeMs * 0.006));
    }
  }

  dispose(): void {
    for (const d of this.desinscrever) d();
    void this.ctx?.close();
    this.ctx = null;
  }

  // ------------------------------------------------------------- síntese

  private agora(): number {
    return this.ctx!.currentTime;
  }

  private tom(freq: number, dur: number, tipo: OscillatorType, vol: number): void {
    if (!this.ctx || !this.mestre) return;
    const t = this.agora();
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.mestre);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private fonteRuido(): AudioBufferSourceNode | null {
    if (!this.ctx || !this.ruido) return null;
    const f = this.ctx.createBufferSource();
    f.buffer = this.ruido;
    f.loop = true;
    return f;
  }

  private ruidoFiltrado(dur: number, tipo: BiquadFilterType, f0: number, f1: number, vol: number, q = 1): void {
    const f = this.fonteRuido();
    if (!f || !this.ctx || !this.mestre) return;
    const t = this.agora();
    const filtro = this.ctx.createBiquadFilter();
    filtro.type = tipo;
    filtro.Q.value = q;
    filtro.frequency.setValueAtTime(f0, t);
    filtro.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(filtro).connect(g).connect(this.mestre);
    f.start(t, Math.random() * 1.5);
    f.stop(t + dur + 0.05);
  }

  private casco(vol: number): void {
    this.ruidoFiltrado(0.08, 'lowpass', 400, 120, vol, 2);
    this.tom(70, 0.07, 'sine', vol * 0.8);
  }

  private trompa(): void {
    for (const [f, atraso] of [[392, 0], [523, 0.12], [659, 0.24]] as const) {
      setTimeout(() => this.tom(f, 0.5, 'sawtooth', 0.07), atraso * 1000);
    }
  }

  private sopro(dur: number, f0: number, f1: number, vol: number): void {
    this.ruidoFiltrado(dur, 'bandpass', f0, f1, vol, 2);
  }

  private impacto(forca: number): void {
    this.tom(55, 0.35, 'sine', 0.35 * forca);
    this.ruidoFiltrado(0.18, 'lowpass', 2500, 200, 0.4 * forca);
  }

  private estalo(): void {
    this.ruidoFiltrado(0.12, 'highpass', 2200, 1200, 0.45, 0.7);
    for (let i = 0; i < 6; i += 1) setTimeout(() => this.ruidoFiltrado(0.04, 'bandpass', 3000 + i * 300, 2000, 0.12, 3), 40 + i * 45);
  }

  private metal(): void {
    for (const f of [523, 787, 1170]) this.tom(f, 0.6, 'triangle', 0.05);
    this.ruidoFiltrado(0.3, 'bandpass', 3000, 1500, 0.15, 4);
  }

  private ovacao(dur: number, vol: number): void {
    this.ruidoFiltrado(dur, 'bandpass', 900, 600, vol, 0.6);
  }

  private fanfarra(): void {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tom(f, 0.35, 'square', 0.06), i * 140));
  }

  private ajustarPublico(alvo: number): void {
    if (!this.ctx || !this.mestre) return;
    if (!this.publico && alvo > 0) {
      const fonte = this.fonteRuido()!;
      const filtro = this.ctx.createBiquadFilter();
      filtro.type = 'bandpass';
      filtro.frequency.value = 700;
      filtro.Q.value = 0.5;
      const ganho = this.ctx.createGain();
      ganho.gain.value = 0;
      fonte.connect(filtro).connect(ganho).connect(this.mestre);
      fonte.start();
      this.publico = { fonte, ganho };
    }
    if (this.publico) this.publico.ganho.gain.setTargetAtTime(alvo, this.agora(), 0.6);
  }
}

function cruzou(antes: number, depois: number, marca: number): boolean {
  return antes <= depois ? antes < marca && depois >= marca : antes < marca || depois >= marca;
}
