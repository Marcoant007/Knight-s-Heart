import type { AudioFile } from './catalog';

type Deck = { el: HTMLAudioElement; gain: GainNode; faixa: number; ativo: boolean; timer: number | null };
export type StreamOptions = { nivel: number; fade?: number; aleatorio?: boolean };

let silencio: string | null = null;
/** 0.05 s of silent WAV: lets iOS "bless" each media element inside the first gesture. */
function silencioWav(): string {
  if (silencio) return silencio;
  const n = 2205;
  const bytes = new Uint8Array(44 + n * 2);
  const view = new DataView(bytes.buffer);
  const texto = (at: number, s: string) => { for (let i = 0; i < s.length; i += 1) bytes[at + i] = s.charCodeAt(i); };
  texto(0, 'RIFF'); view.setUint32(4, 36 + n * 2, true); texto(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 44100, true); view.setUint32(28, 88200, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  texto(36, 'data'); view.setUint32(40, n * 2, true);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  silencio = `data:audio/wav;base64,${btoa(bin)}`;
  return silencio;
}

/**
 * A playlist of long files (music, crowd beds) streamed through two media
 * elements routed into the Web Audio mixer. Only a few seconds are buffered, so
 * a 40 s track costs a fraction of a decoded AudioBuffer. Tracks crossfade at
 * each file's `fim`; asking for the playlist that is already playing does nothing.
 */
export class StreamLane {
  private readonly decks: [Deck, Deck];
  private readonly saida: GainNode;
  private atual = 0;
  private lista: AudioFile[] = [];
  private chave: string | null = null;
  private aleatorio = false;
  private cruzando = false;
  private bloqueada = false;
  private ultimoNivel = -1;
  private disposed = false;

  constructor(private readonly ctx: AudioContext, output: AudioNode, private readonly base: string, private readonly crossfade = 3) {
    this.saida = ctx.createGain();
    this.saida.gain.value = 0;
    this.saida.connect(output);
    this.decks = [this.criarDeck(0), this.criarDeck(1)];
  }

  private criarDeck(indice: number): Deck {
    const el = new Audio();
    el.preload = 'auto';
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    this.ctx.createMediaElementSource(el).connect(gain).connect(this.saida);
    const deck: Deck = { el, gain, faixa: 0, ativo: false, timer: null };
    // Fallback when the per-frame tick did not run (tab in background, test harness).
    el.addEventListener('ended', () => { if (this.chave && this.atual === indice && deck.ativo) this.avancar(0.05); });
    return deck;
  }

  /** Must run synchronously inside the first user gesture (Safari/iOS). */
  preparar(): void {
    for (const deck of this.decks) {
      if (deck.el.getAttribute('src')) continue;
      deck.el.src = silencioWav();
      void deck.el.play().then(() => { if (deck.el.src.startsWith('data:')) deck.el.pause(); }).catch(() => {});
    }
  }

  get tocando(): string | null { return this.chave; }

  /** Starts (or keeps) the playlist `chave`. Same key: only the level changes. */
  tocar(chave: string, lista: AudioFile[], options: StreamOptions): void {
    if (this.disposed || !lista.length) return;
    this.nivel(options.nivel, 0.6);
    if (this.chave === chave) {
      if (this.bloqueada) this.retomar();
      return;
    }
    const fade = options.fade ?? 2;
    const anterior = this.chave ? this.atual : -1;
    this.chave = chave;
    this.lista = lista;
    this.aleatorio = options.aleatorio ?? false;
    const inicio = Math.floor(Math.random() * lista.length);
    const destino = anterior < 0 ? this.atual : 1 - anterior;
    this.iniciar(destino, inicio, fade);
    if (anterior >= 0) this.soltar(anterior, fade);
  }

  parar(fade = 1.5): void {
    if (!this.chave) return;
    this.chave = null;
    this.cruzando = false;
    for (let i = 0; i < 2; i += 1) if (this.decks[i].ativo) this.soltar(i, fade);
  }

  /** Lane level (scene level x crowd excitement). Ducking happens downstream on the channel. */
  nivel(valor: number, constante = 0.4): void {
    if (Math.abs(valor - this.ultimoNivel) < 0.01) return;
    this.ultimoNivel = valor;
    const now = this.ctx.currentTime;
    this.saida.gain.cancelScheduledValues(now);
    this.saida.gain.setTargetAtTime(valor, now, constante);
  }

  /** Called every frame: starts the crossfade a little before the audible end. */
  tick(): void {
    if (!this.chave || this.cruzando) return;
    const deck = this.decks[this.atual];
    const faixa = this.lista[deck.faixa];
    if (!deck.ativo || deck.el.paused || !faixa) return;
    if (deck.el.currentTime >= (faixa.fim ?? faixa.seconds) - this.crossfade) this.avancar(this.crossfade);
  }

  pausar(): void { for (const deck of this.decks) if (deck.ativo) deck.el.pause(); }

  retomar(): void {
    for (const deck of this.decks) {
      if (!deck.ativo) continue;
      deck.el.play().then(() => { this.bloqueada = false; }).catch(() => { this.bloqueada = true; });
    }
  }

  private proxima(atual: number): number {
    const n = this.lista.length;
    if (n < 2) return 0;
    if (!this.aleatorio) return (atual + 1) % n;
    return (atual + 1 + Math.floor(Math.random() * (n - 1))) % n;
  }

  private avancar(fade: number): void {
    this.cruzando = true;
    const velho = this.atual;
    this.iniciar(1 - velho, this.proxima(this.decks[velho].faixa), fade);
    this.soltar(velho, fade);
  }

  private url(faixa: number): string { return `${this.base}${this.lista[faixa].file}`; }

  private iniciar(indice: number, faixa: number, fade: number): void {
    const deck = this.decks[indice];
    if (deck.timer !== null) { clearTimeout(deck.timer); deck.timer = null; }
    const url = this.url(faixa);
    if (deck.el.getAttribute('src') !== url) deck.el.src = url;
    try { deck.el.currentTime = 0; } catch { /* not seekable yet: starts at 0 anyway */ }
    deck.faixa = faixa;
    deck.ativo = true;
    const now = this.ctx.currentTime;
    deck.gain.gain.cancelScheduledValues(now);
    deck.gain.gain.setValueAtTime(fade > 0.06 ? 0 : 1, now);
    if (fade > 0.06) deck.gain.gain.linearRampToValueAtTime(1, now + fade);
    this.atual = indice;
    deck.el.play().then(() => { this.bloqueada = false; this.cruzando = false; }).catch(() => { this.bloqueada = true; this.cruzando = false; });
  }

  private soltar(indice: number, fade: number): void {
    const deck = this.decks[indice];
    deck.ativo = false;
    const now = this.ctx.currentTime;
    deck.gain.gain.cancelScheduledValues(now);
    deck.gain.gain.setValueAtTime(deck.gain.gain.value, now);
    deck.gain.gain.linearRampToValueAtTime(0, now + fade);
    if (deck.timer !== null) clearTimeout(deck.timer);
    deck.timer = window.setTimeout(() => {
      deck.timer = null;
      if (deck.ativo) return;
      deck.el.pause();
      if (!this.chave) {
        // Lane stopped: drop the media buffer (resource release at match end / scene exit).
        deck.el.removeAttribute('src');
        deck.el.load();
      } else if (this.lista.length) {
        // Preload the track that comes after the one now playing, for a gapless crossfade.
        const proxima = this.url(this.proxima(this.decks[this.atual].faixa));
        if (deck.el.getAttribute('src') !== proxima) deck.el.src = proxima;
      }
    }, fade * 1000 + 80);
  }

  diagnostico() {
    const deck = this.decks[this.atual];
    return {
      playlist: this.chave,
      faixa: this.chave ? this.lista[deck.faixa]?.file ?? null : null,
      tocando: !!this.chave && !deck.el.paused,
      bloqueada: this.bloqueada,
      nivel: Math.round(this.ultimoNivel * 100) / 100,
    };
  }

  dispose(): void {
    this.disposed = true;
    this.chave = null;
    for (const deck of this.decks) {
      if (deck.timer !== null) clearTimeout(deck.timer);
      deck.el.pause();
      deck.el.removeAttribute('src');
      deck.el.load();
      deck.gain.disconnect();
    }
    this.saida.disconnect();
  }
}
