import type { Vec3 } from '../core/Events';
import { AudioBank } from './AudioBank';
import { AUDIO_CHANNELS, createAudioMixer } from './AudioMixer';
import { AUDIO_CATALOG, audioFiles, streamFiles, type AudioChannel, type AudioCue, type AudioFile, type AudioManifest, type AudioScene, type CueId } from './catalog';
import { readAudioSettings, sanitizeAudioSettings, writeAudioSettings, type AudioSettings } from './settings';
import { StreamLane } from './StreamLane';
import { temporaryFoley } from './TemporaryFallback';

export type PlayOptions = {
  gain?: number;
  position?: Vec3;
  /** Long-lived panner (a horse). Takes priority over `position`. */
  emitter?: PannerNode;
  fade?: number;
  rate?: number;
  variant?: number;
  when?: number;
  /** Dedupe key: two starts of the same cue+key closer than `intervalo` are merged. */
  chave?: string;
};
export type DuckOptions = { ataque?: number; segurar?: number; soltar?: number };
type Voice = { source: AudioBufferSourceNode; gain: GainNode; panner?: PannerNode; loop: boolean; stopping: boolean; cue: CueId; key?: string; level: number };
type Mixer = ReturnType<typeof createAudioMixer>;
export type AudioHooks = {
  /** AudioContext created (inside the gesture): build voice players, emitters… */
  criado?: (ctx: AudioContext, mixer: Mixer) => void;
  /** Context is running after the first (or a retried) gesture. */
  destravado?: () => void;
  /** Tab hidden: stop anything that would sound out of sync on return. */
  oculto?: () => void;
};

type PreparoAbertura = { grito: AudioBuffer; tema: AudioBuffer; gritoCue: CueId; temaCue: CueId; fimGrito: number; inicioTema: number; fimTema: number };
type Abertura = { preparo: PreparoAbertura; grito: AudioBufferSourceNode; gritoGain: GainNode; tema: AudioBufferSourceNode; temaGain: GainNode; explosao: number };

/** Seconds to the first (inicio) or after the last (fim) sample above -40 dB of the peak. */
function bordaAudivel(buffer: AudioBuffer, lado: 'inicio' | 'fim'): number {
  let pico = 0;
  const canais = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  for (const c of canais) for (let i = 0; i < c.length; i += 4) pico = Math.max(pico, Math.abs(c[i]));
  const limiar = pico * 0.01;
  const acima = (i: number) => canais.some((c) => Math.abs(c[i]) > limiar);
  if (lado === 'inicio') {
    for (let i = 0; i < buffer.length; i += 1) if (acima(i)) return i / buffer.sampleRate;
    return 0;
  }
  for (let i = buffer.length - 1; i >= 0; i -= 1) if (acima(i)) return (i + 1) / buffer.sampleRate;
  return buffer.duration;
}

const MAX_VOICES = 48;
/** Effects that get a short noise burst if their file failed to load. Music and beds stay silent. */
const SEM_FALLBACK = new Set<CueId>(['whinny', 'breath', 'horn', 'cheer', 'boo', 'roar', 'gallop']);

/**
 * Central audio engine. Owns the AudioContext, the bus mixer (Master / Music /
 * Crowd+Ambience / SFX / UI / Voice), the decoded-buffer cache, the two stream
 * lanes (music, crowd bed) and every playing voice. It knows nothing about the
 * joust: AudioSystem translates game events into calls on this class.
 */
export class AudioManager {
  ctx: AudioContext | null = null;
  bank: AudioBank | null = null;
  musica: StreamLane | null = null;
  torcida: StreamLane | null = null;
  private mixer: Mixer | null = null;
  private readonly voices = new Set<Voice>();
  private readonly loops = new Map<string, Voice>();
  private readonly lastVariant = new Map<CueId, number>();
  private readonly lastStart = new Map<string, number>();
  private readonly fallbackBuffers = new Map<boolean, AudioBuffer>();
  private readonly missing = new Set<CueId>();
  private readonly ducks = new Map<AudioChannel, { ate: number; nivel: number; soltar: number }>();
  private readonly holds = new Map<string, { canais: AudioChannel[]; nivel: number }>();
  private settings = readAudioSettings();
  private unlocking: Promise<void> | null = null;
  private disposed = false;
  private aberturaPreparo: Promise<PreparoAbertura | null> | null = null;
  private abertura: Abertura | null = null;
  private readonly gesture = () => { void this.destravar(); };
  private readonly visibility = () => {
    if (!this.ctx) return;
    if (document.hidden) {
      this.pararTransientes(() => false);
      this.hooks.oculto?.();
      this.musica?.pausar();
      this.torcida?.pausar();
      void this.ctx.suspend().catch(() => {});
    } else {
      void this.ctx.resume().then(() => { this.musica?.retomar(); this.torcida?.retomar(); }).catch(() => {});
    }
  };

  constructor(private readonly hooks: AudioHooks = {}, private readonly base = `${import.meta.env.BASE_URL}audio/`) {
    // Capture is essential: the menu stops pointer events from bubbling.
    window.addEventListener('pointerdown', this.gesture, true);
    window.addEventListener('touchend', this.gesture, true);
    window.addEventListener('keydown', this.gesture, true);
    document.addEventListener('visibilitychange', this.visibility);
  }

  get running(): boolean { return this.ctx?.state === 'running' && !this.disposed; }
  get agora(): number { return this.ctx?.currentTime ?? 0; }
  get configuracao(): AudioSettings { return { ...this.settings }; }
  canal(channel: AudioChannel): GainNode | undefined { return this.mixer?.channels.get(channel); }

  configurar(patch: Partial<AudioSettings>): void {
    this.settings = sanitizeAudioSettings({ ...this.settings, ...patch });
    writeAudioSettings(this.settings);
    this.applySettings();
  }

  private applySettings(): void {
    if (!this.ctx || !this.mixer) return;
    const now = this.ctx.currentTime;
    this.mixer.master.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.master, now, 0.025);
    for (const channel of AUDIO_CHANNELS) this.mixer.channels.get(channel)?.gain.setTargetAtTime(this.settings[channel], now, 0.025);
  }

  // ---------------------------------------------------------------- unlock

  /** Creates/resumes the AudioContext only inside a gesture; a refused resume stays retryable. */
  destravar(): Promise<void> {
    if (this.disposed) return Promise.resolve();
    if (this.unlocking) return this.unlocking;
    if (!this.ctx) {
      const Context = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Context) return Promise.resolve();
      try {
        this.ctx = new Context();
        this.mixer = createAudioMixer(this.ctx, this.settings);
        this.bank = new AudioBank(this.ctx, this.base);
        this.musica = new StreamLane(this.ctx, this.mixer.channels.get('music')!, this.base, 3);
        this.torcida = new StreamLane(this.ctx, this.mixer.channels.get('ambience')!, this.base, 3);
        this.hooks.criado?.(this.ctx, this.mixer);
        this.applySettings();
      } catch {
        void this.ctx?.close().catch(() => {});
        this.ctx = null;
        this.mixer = null;
        return Promise.resolve();
      }
    }
    // Synchronous calls keep the transient activation on mobile browsers.
    this.musica?.preparar();
    this.torcida?.preparar();
    this.unlocking = this.ctx.resume().then(() => {
      if (!this.running) return;
      this.musica?.retomar();
      this.torcida?.retomar();
      this.hooks.destravado?.();
    }).catch(() => {}).finally(() => { this.unlocking = null; });
    return this.unlocking;
  }

  // ---------------------------------------------------------------- scenes / cache

  /** Cancels downloads of the previous scene and evicts buffers the next one does not use. */
  liberarCena(proxima?: AudioScene): void {
    this.bank?.releaseScene(proxima);
    this.lastVariant.clear();
  }

  async precarregar(scene: AudioScene): Promise<void> { await this.bank?.preload(scene); }

  /** Stream playlist filtered by the manifest: a file not marked ready is never requested. */
  async faixasProntas(id: CueId): Promise<AudioFile[]> {
    const faixas = streamFiles(id);
    const prontas = await this.bank?.ready(faixas.map((f) => f.file));
    return prontas ? faixas.filter((f) => prontas.has(f.file)) : [];
  }

  // ---------------------------------------------------------------- cinematic opening

  /**
   * Downloads and decodes the cry and the main theme before any gesture (an
   * OfflineAudioContext needs no user activation), so the opening starts the
   * instant the player presses a key. Files not marked ready are never fetched.
   */
  prepararAbertura(grito: CueId, tema: CueId): Promise<boolean> {
    if (!this.aberturaPreparo) {
      this.aberturaPreparo = (async (): Promise<PreparoAbertura | null> => {
        try {
          const manifest = await (await fetch(`${this.base}manifest.json`)).json() as AudioManifest;
          const prontos = new Set(manifest.assets.filter((a) => a.status === 'ready').map((a) => a.file));
          const arquivoGrito = audioFiles(grito)[0];
          const faixa = streamFiles(tema)[0];
          if (!arquivoGrito || !faixa || !prontos.has(arquivoGrito) || !prontos.has(faixa.file)) return null;
          const Offline = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
          if (!Offline) return null;
          const decoder = new Offline(2, 1, 44100);
          const [bufGrito, bufTema] = await Promise.all([arquivoGrito, faixa.file].map(async (file) => {
            const resposta = await fetch(`${this.base}${file}`);
            if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
            return decoder.decodeAudioData(await resposta.arrayBuffer());
          }));
          // MP3 padding: the music enters on the cry's last audible sample, and from its own first one.
          const fimGrito = bordaAudivel(bufGrito, 'fim');
          const inicioTema = bordaAudivel(bufTema, 'inicio');
          return { grito: bufGrito, tema: bufTema, gritoCue: grito, temaCue: tema, fimGrito, inicioTema, fimTema: faixa.fim ?? faixa.seconds };
        } catch { return null; }
      })();
    }
    return this.aberturaPreparo.then((preparo) => !!preparo);
  }

  /** Plays the cry and schedules the theme on its final sample. Returns the "explosion" time (context clock). */
  async iniciarAbertura(nivelTema: number): Promise<number | null> {
    const preparo = await this.aberturaPreparo;
    if (!preparo || !this.running || !this.mixer) return null;
    if (this.abertura) return this.abertura.explosao;
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + 0.05;
    const gritoGain = ctx.createGain();
    gritoGain.gain.value = AUDIO_CATALOG[preparo.gritoCue].gain;
    gritoGain.connect(this.mixer.channels.get(AUDIO_CATALOG[preparo.gritoCue].channel)!);
    const grito = ctx.createBufferSource();
    grito.buffer = preparo.grito;
    grito.connect(gritoGain);
    grito.start(t0);
    const explosao = t0 + preparo.fimGrito;
    const temaGain = ctx.createGain();
    temaGain.gain.value = nivelTema;
    temaGain.connect(this.mixer.channels.get(AUDIO_CATALOG[preparo.temaCue].channel)!);
    this.abertura = { preparo, grito, gritoGain, temaGain, tema: this.agendarTema(preparo, temaGain, explosao), explosao };
    return explosao;
  }

  private agendarTema(preparo: PreparoAbertura, saida: GainNode, quando: number): AudioBufferSourceNode {
    const tema = this.ctx!.createBufferSource();
    tema.buffer = preparo.tema;
    tema.connect(saida);
    tema.start(quando, preparo.inicioTema);
    return tema;
  }

  /** Skip: the cry is cut short and the theme starts right away (if it had not yet). */
  pularAbertura(): number | null {
    const a = this.abertura;
    if (!a || !this.ctx) return null;
    const now = this.ctx.currentTime;
    if (now < a.explosao) {
      a.gritoGain.gain.setTargetAtTime(0, now, 0.04);
      a.grito.stop(now + 0.2);
      try { a.tema.stop(); } catch { /* not started */ }
      a.tema.disconnect();
      a.explosao = now + 0.03;
      a.tema = this.agendarTema(a.preparo, a.temaGain, a.explosao);
    }
    return a.explosao;
  }

  /** Opening cancelled before it started: drop the decoded cry and theme. */
  descartarAbertura(): void { if (!this.abertura) this.aberturaPreparo = null; }

  get aberturaAtiva(): boolean { return !!this.abertura; }
  /** When the first pass of the theme reaches its tail (context clock), or null. */
  get fimDaAbertura(): number | null {
    const a = this.abertura;
    return a ? a.explosao + a.preparo.fimTema - a.preparo.inicioTema : null;
  }

  nivelAbertura(nivel: number): void {
    if (this.abertura && this.ctx) this.abertura.temaGain.gain.setTargetAtTime(nivel, this.ctx.currentTime, 0.5);
  }

  /** Fades the opening's theme out and frees its decoded buffers (~40 MB). */
  encerrarAbertura(fade = 2): void {
    const a = this.abertura;
    if (!a) return;
    this.abertura = null;
    this.aberturaPreparo = null;
    const now = this.ctx?.currentTime ?? 0;
    for (const g of [a.temaGain, a.gritoGain]) {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now + fade);
    }
    const liberar = () => {
      for (const node of [a.grito, a.tema]) { node.onended = null; node.disconnect(); }
      a.gritoGain.disconnect();
      a.temaGain.disconnect();
    };
    try { a.grito.stop(now + fade + 0.05); a.tema.stop(now + fade + 0.05); a.tema.onended = liberar; } catch { liberar(); }
  }

  // ---------------------------------------------------------------- voices

  play(id: CueId, options: PlayOptions = {}): boolean {
    return !!this.start(id, options, false);
  }

  /** Idempotent loop keyed by `chave`: asking again for the same cue only updates its level. */
  loop(chave: string, id: CueId, options: PlayOptions = {}): boolean {
    const atual = this.loops.get(chave);
    if (atual && !atual.stopping && atual.cue === id) {
      if (options.gain !== undefined) this.nivelLoop(chave, options.gain, 0.3);
      return true;
    }
    if (atual) this.stopVoice(atual, options.fade ?? 0.3);
    const voice = this.start(id, options, true);
    if (!voice) return false;
    voice.key = chave;
    this.loops.set(chave, voice);
    return true;
  }

  temLoop(chave: string): boolean { const v = this.loops.get(chave); return !!v && !v.stopping; }
  chavesDeLoop(): string[] { return [...this.loops.keys()]; }

  nivelLoop(chave: string, gain: number, constante = 0.15): void {
    const voice = this.loops.get(chave);
    if (!voice || voice.stopping || !this.ctx) return;
    const level = AUDIO_CATALOG[voice.cue].gain * gain;
    if (Math.abs(level - voice.level) < 0.004) return;
    voice.level = level;
    voice.gain.gain.setTargetAtTime(level, this.ctx.currentTime, constante);
  }

  taxaLoop(chave: string, rate: number, constante = 0.2): void {
    const voice = this.loops.get(chave);
    if (!voice || voice.stopping || !this.ctx) return;
    voice.source.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, constante);
  }

  pararLoop(chave: string, fade = 0.4): void {
    const voice = this.loops.get(chave);
    if (voice) this.stopVoice(voice, fade);
  }

  pararTransientes(manter: (channel: AudioChannel) => boolean): void {
    for (const voice of this.voices) if (!voice.loop && !manter(AUDIO_CATALOG[voice.cue].channel)) this.stopVoice(voice);
  }

  private pick(id: CueId, variant: number | undefined): { buffer: AudioBuffer; real: boolean } | null {
    const variants = this.bank?.variants(id) ?? [];
    if (variants.length) {
      this.missing.delete(id);
      let index = variant !== undefined ? variant % variants.length : Math.floor(Math.random() * variants.length);
      // Never the same take twice in a row.
      if (variant === undefined && variants.length > 1 && index === this.lastVariant.get(id)) index = (index + 1 + Math.floor(Math.random() * (variants.length - 1))) % variants.length;
      this.lastVariant.set(id, index);
      return { buffer: variants[index].buffer, real: true };
    }
    this.missing.add(id);
    const cue = AUDIO_CATALOG[id] as AudioCue;
    if (cue.channel === 'music' || cue.channel === 'ambience' || SEM_FALLBACK.has(id)) return null;
    const low = id === 'hoof' || id === 'thud' || id === 'fall' || id === 'impact';
    let buffer = this.fallbackBuffers.get(low);
    if (!buffer) { buffer = temporaryFoley(this.ctx!, low); this.fallbackBuffers.set(low, buffer); }
    return { buffer, real: false };
  }

  private start(id: CueId, options: PlayOptions, loop: boolean): Voice | null {
    const ctx = this.ctx;
    if (!ctx || !this.mixer || !this.running || document.hidden) return null;
    const cue = AUDIO_CATALOG[id] as AudioCue;
    if (cue.stream) return null;
    const now = ctx.currentTime;

    // 1) Doubled triggers (two events in the same frame, rapid taps) collapse into one.
    const dedupe = `${id}:${options.chave ?? ''}`;
    const gap = cue.intervalo ?? (cue.channel === 'ui' ? 0.05 : 0.01);
    const last = this.lastStart.get(dedupe);
    if (!loop && gap > 0 && last !== undefined && now - last < gap) return null;

    // 2) Per-cue voice cap: effects steal their oldest take; stingers and crowd reactions are not stacked.
    if (!loop) {
      const limite = cue.limite ?? (cue.channel === 'music' ? 1 : cue.channel === 'ui' ? 4 : 8);
      const mesmas = [...this.voices].filter((voice) => voice.cue === id && !voice.loop && !voice.stopping);
      if (mesmas.length >= limite) {
        if (cue.channel === 'sfx' || cue.channel === 'ui') this.stopVoice(mesmas[0], 0.03);
        else return null;
      }
    }

    const picked = this.pick(id, options.variant);
    if (!picked) return null;
    if (this.voices.size >= MAX_VOICES) {
      const oldest = [...this.voices].find((voice) => !voice.loop);
      if (oldest) this.stopVoice(oldest);
      else return null;
    }
    this.lastStart.set(dedupe, now);
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = picked.buffer;
    source.loop = loop;
    source.playbackRate.value = (options.rate ?? 1) * (1 + (Math.random() * 2 - 1) * cue.pitch);
    const level = cue.gain * (options.gain ?? 1) * (loop ? 1 : 0.94 + Math.random() * 0.12) * (picked.real ? 1 : 0.35);
    gain.gain.setValueAtTime(options.fade ? 0 : level, now);
    if (options.fade) gain.gain.linearRampToValueAtTime(level, now + options.fade);
    source.connect(gain);
    let panner: PannerNode | undefined;
    const channel = this.mixer.channels.get(cue.channel)!;
    if (options.emitter) gain.connect(options.emitter);
    else if (options.position && cue.channel !== 'ui' && cue.channel !== 'music') {
      panner = this.criarPanner();
      this.posicionar(panner, options.position);
      gain.connect(panner).connect(channel);
    } else gain.connect(channel);
    const voice: Voice = { source, gain, panner, loop, stopping: false, cue: id, level };
    this.voices.add(voice);
    source.onended = () => this.releaseVoice(voice);
    source.start(options.when ?? now, loop ? Math.random() * picked.buffer.duration : 0);
    return voice;
  }

  private stopVoice(voice: Voice, fade = 0): void {
    if (voice.stopping) return;
    voice.stopping = true;
    if (voice.key && this.loops.get(voice.key) === voice) this.loops.delete(voice.key);
    if (fade > 0 && this.running) {
      const now = this.ctx!.currentTime;
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
      voice.gain.gain.linearRampToValueAtTime(0, now + fade);
      voice.source.stop(now + fade + 0.02);
    } else {
      try { voice.source.stop(); } catch { /* not started yet */ }
      this.releaseVoice(voice);
    }
  }

  private releaseVoice(voice: Voice): void {
    voice.source.onended = null;
    voice.source.disconnect();
    voice.source.buffer = null;
    voice.gain.disconnect();
    voice.panner?.disconnect();
    this.voices.delete(voice);
    if (voice.key && this.loops.get(voice.key) === voice) this.loops.delete(voice.key);
  }

  // ---------------------------------------------------------------- ducking

  /**
   * Momentary duck: channels drop to `nivel` within `ataque`, stay for `segurar`
   * and come back over ~`soltar` seconds. Overlapping ducks merge (deepest level,
   * latest end) instead of fighting each other.
   */
  abafar(canais: AudioChannel[], nivel: number, { ataque = 0.04, segurar = 0.3, soltar = 1.2 }: DuckOptions = {}): void {
    if (!this.ctx || !this.mixer) return;
    const now = this.ctx.currentTime;
    for (const canal of canais) {
      const atual = this.ducks.get(canal);
      const ativo = !!atual && atual.ate > now;
      const fim = now + ataque + segurar;
      if (ativo && atual!.nivel <= nivel && atual!.ate >= fim) continue;
      this.ducks.set(canal, { ate: Math.max(ativo ? atual!.ate : 0, fim), nivel: Math.min(ativo ? atual!.nivel : 1, nivel), soltar });
      this.agendarAbafo(canal, ataque);
    }
  }

  /** Sustained duck (a merchant speaking) until `soltarAbafo(chave)`. */
  abafarEnquanto(chave: string, canais: AudioChannel[], nivel: number): void {
    this.holds.set(chave, { canais, nivel });
    for (const canal of canais) this.agendarAbafo(canal, 0.15);
  }

  soltarAbafo(chave: string): void {
    const hold = this.holds.get(chave);
    if (!hold) return;
    this.holds.delete(chave);
    for (const canal of hold.canais) this.agendarAbafo(canal, 0.15);
  }

  private repouso(canal: AudioChannel): number {
    let nivel = 1;
    for (const hold of this.holds.values()) if (hold.canais.includes(canal)) nivel = Math.min(nivel, hold.nivel);
    return nivel;
  }

  private agendarAbafo(canal: AudioChannel, ataque: number): void {
    if (!this.ctx || !this.mixer) return;
    const g = this.mixer.ducks.get(canal)!.gain;
    const now = this.ctx.currentTime;
    const base = this.repouso(canal);
    const duck = this.ducks.get(canal);
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    if (duck && duck.ate > now) {
      const alvo = Math.min(base, duck.nivel);
      g.linearRampToValueAtTime(alvo, now + ataque);
      g.setValueAtTime(alvo, Math.max(now + ataque, duck.ate));
      g.setTargetAtTime(base, Math.max(now + ataque, duck.ate), duck.soltar / 3);
    } else g.setTargetAtTime(base, now, ataque / 2 + 0.05);
  }

  // ---------------------------------------------------------------- 3D

  criarPanner(): PannerNode {
    const panner = this.ctx!.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 12;
    panner.maxDistance = 180;
    panner.rolloffFactor = 0.75;
    return panner;
  }

  /** Long-lived panner routed to a channel (one per horse). */
  criarEmissor(channel: AudioChannel = 'sfx'): PannerNode {
    const panner = this.criarPanner();
    panner.connect(this.mixer!.channels.get(channel)!);
    return panner;
  }

  posicionar(panner: PannerNode, point: Vec3): void {
    const now = this.ctx!.currentTime;
    if (panner.positionX) {
      panner.positionX.setTargetAtTime(point.x, now, 0.015);
      panner.positionY.setTargetAtTime(point.y, now, 0.015);
      panner.positionZ.setTargetAtTime(point.z, now, 0.015);
    } else panner.setPosition(point.x, point.y, point.z);
  }

  ouvinte(p: Vec3, f: Vec3, u: Vec3): void {
    if (!this.ctx) return;
    const listener = this.ctx.listener;
    const now = this.ctx.currentTime;
    if (listener.positionX) {
      for (const [param, value] of [[listener.positionX, p.x], [listener.positionY, p.y], [listener.positionZ, p.z], [listener.forwardX, f.x], [listener.forwardY, f.y], [listener.forwardZ, f.z], [listener.upX, u.x], [listener.upY, u.y], [listener.upZ, u.z]] as const) param.setTargetAtTime(value, now, 0.015);
    } else {
      listener.setPosition(p.x, p.y, p.z);
      listener.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
    }
  }

  /** Per frame: stream crossfades. */
  tick(): void {
    this.musica?.tick();
    this.torcida?.tick();
  }

  diagnostico() {
    const abafos: Partial<Record<AudioChannel, number>> = {};
    if (this.mixer) for (const [canal, node] of this.mixer.ducks) abafos[canal] = Math.round(node.gain.value * 100) / 100;
    return {
      state: this.ctx?.state ?? 'locked',
      voices: this.voices.size,
      loops: [...this.voices].filter((voice) => voice.loop).length,
      chavesLoop: [...this.loops.keys()],
      missingCues: [...this.missing],
      musica: this.musica?.diagnostico(),
      abertura: this.abertura ? { explosao: Math.round(this.abertura.explosao * 1000) / 1000, fimGrito: this.abertura.preparo.fimGrito } : null,
      torcida: this.torcida?.diagnostico(),
      abafos,
      ...this.bank?.diagnostics(),
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('pointerdown', this.gesture, true);
    window.removeEventListener('touchend', this.gesture, true);
    window.removeEventListener('keydown', this.gesture, true);
    document.removeEventListener('visibilitychange', this.visibility);
    for (const voice of [...this.voices]) { if (!voice.stopping) { try { voice.source.stop(); } catch { /* idle */ } } this.releaseVoice(voice); }
    this.loops.clear();
    this.encerrarAbertura(0);
    this.bank?.dispose();
    this.musica?.dispose();
    this.torcida?.dispose();
    this.fallbackBuffers.clear();
    if (this.mixer) {
      for (const node of this.mixer.channels.values()) node.disconnect();
      for (const node of this.mixer.ducks.values()) node.disconnect();
      this.mixer.master.disconnect();
      this.mixer.compressor.disconnect();
    }
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
