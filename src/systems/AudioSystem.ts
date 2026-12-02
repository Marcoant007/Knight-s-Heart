import { Quaternion, Vector3, type Camera, type Object3D } from 'three';
import type { GameBus, Lado, Vec3 } from '../core/Events';
import { AudioBank } from '../audio/AudioBank';
import { AMBIENCE, AUDIO_CATALOG, isArenaScene, type AudioChannel, type AudioScene, type CueId } from '../audio/catalog';
import { readAudioSettings, sanitizeAudioSettings, writeAudioSettings, type AudioSettings } from '../audio/settings';
import { temporaryFoley } from '../audio/TemporaryFallback';
import { AUDIO_CHANNELS, createAudioMixer } from '../audio/AudioMixer';
import { MerchantSpeechPlayer } from '../audio/MerchantSpeechPlayer';
import { isMerchant, type MerchantSpeech } from '../audio/merchantCatalog';

type HorseAudio = { object: Object3D; speed: number; contacts: readonly number[]; mounted: boolean };
export type AudioFrame = { camera: Camera; jogador?: HorseAudio; oponente?: HorseAudio };
type PlayOptions = { gain?: number; position?: Vec3; side?: Lado; fade?: number; rate?: number; loop?: boolean; variant?: number; when?: number };
type Voice = { source: AudioBufferSourceNode; gain: GainNode; panner?: PannerNode; loop: boolean; stopping: boolean; cue: CueId };
const MAX_VOICES = 48;
const position = new Vector3();
const forward = new Vector3();
const up = new Vector3();
const rotation = new Quaternion();

/** Web Audio mixer driven by the existing GameBus; no combat or physics decisions. */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private channels = new Map<AudioChannel, GainNode>();
  private emitters = new Map<Lado, PannerNode>();
  private bank: AudioBank | null = null;
  private speech: MerchantSpeechPlayer | null = null;
  private pendingSpeech: MerchantSpeech | null = null;
  private readonly voices = new Set<Voice>();
  private readonly unsubscribe: Array<() => void> = [];
  private readonly lastVariant = new Map<CueId, number>();
  private readonly fallbackBuffers = new Map<boolean, AudioBuffer>();
  private readonly missing = new Set<CueId>();
  private readonly breathDistance: Record<Lado, number> = { jogador: 0, oponente: 0 };
  private scene: AudioScene = 'titulo';
  private generation = 0;
  private disposed = false;
  private unlocking: Promise<void> | null = null;
  private settings = readAudioSettings();
  private readonly gesture = () => { void this.destravar(); };
  private readonly visibility = () => {
    if (!this.ctx) return;
    if (document.hidden) {
      this.stopTransient();
      this.speech?.stop();
      void this.ctx.suspend().catch(() => {});
    } else {
      void this.ctx.resume().catch(() => {});
    }
  };

  constructor(private readonly bus: GameBus) {
    // Capture is essential: the menu stops pointer events from bubbling.
    window.addEventListener('pointerdown', this.gesture, true);
    window.addEventListener('touchend', this.gesture, true);
    window.addEventListener('keydown', this.gesture, true);
    document.addEventListener('visibilitychange', this.visibility);
    const on = bus.on.bind(bus);
    this.unsubscribe.push(
      on('preparar', () => this.play('select')),
      on('passada_intro', () => this.play('whinny', { side: 'jogador' })),
      on('sinal_largada', () => this.play('horn', { position: { x: 0, y: 4, z: 0 } })),
      on('largada_queimada', () => this.play('warning')),
      on('toque_galope', () => this.play('select', { gain: 0.4 })),
      on('faixa_medidor', (e) => { if (e.faixa === 'vermelha') this.play('warning'); }),
      on('aim_start', () => this.play('armor', { side: 'jogador' })),
      on('aim_lock', (e) => this.play(e.zona ? 'confirm' : 'warning')),
      on('lance_hit', (e) => {
        const strength = 0.5 + Math.min(1.5, Math.max(0, e.golpe.razao)) * 0.4;
        const when = this.ctx?.currentTime;
        this.play('wood', { gain: strength * 0.7, position: e.ponto, when });
        this.play('metal', { gain: strength * 0.65, position: e.ponto, when });
        this.play('thud', { gain: strength * 0.85, position: e.ponto, when });
      }),
      on('lance_break', (e) => this.play('break', { position: e.ponto })),
      on('lance_miss', (e) => {
        this.play('miss', { side: e.atacante });
        if (isArenaScene(this.scene)) this.crowd('boo');
      }),
      on('unhorse', (e) => {
        this.play('fall', { position: e.ponto });
        if (isArenaScene(this.scene)) this.crowd('cheer');
      }),
      on('quintain_hit', () => {
        this.play('wood', { position: { x: -2, y: 1.5, z: 0 } });
        this.play('thud', { position: { x: -2, y: 1.5, z: 0 }, gain: 0.5 });
      }),
      on('partida_fim', (e) => this.play(e.vitoria ? 'victory' : 'defeat')),
      on('purchase', () => this.play('purchase')),
      on('equip', () => this.play('confirm')),
      on('audio_scene', (e) => { void this.definirCena(e.scene); }),
      on('ui_select', () => this.play('select')),
      on('merchant_speech', (request) => {
        this.pendingSpeech = request;
        const play = () => {
          if (this.pendingSpeech === request && this.scene === request.loja) void this.speech?.play(request);
        };
        if (this.ctx?.state === 'running') play();
        else void this.destravar().then(play);
      }),
      on('merchant_stop', () => { this.pendingSpeech = null; this.speech?.stop(); }),
    );
  }

  get volume(): number { return this.settings.master; }
  set volume(value: number) { this.configurar({ master: value }); }
  get configuracao(): AudioSettings { return { ...this.settings }; }

  configurar(patch: Partial<AudioSettings>): void {
    this.settings = sanitizeAudioSettings({ ...this.settings, ...patch });
    writeAudioSettings(this.settings);
    this.applySettings();
  }

  private applySettings(): void {
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.master, this.ctx.currentTime, 0.025);
    for (const channel of AUDIO_CHANNELS) this.channels.get(channel)?.gain.setTargetAtTime(this.settings[channel], this.ctx.currentTime, 0.025);
  }

  /** Creates/resumes AudioContext only inside a gesture; failed resumes remain retryable. */
  destravar(): Promise<void> {
    if (this.disposed) return Promise.resolve();
    if (this.unlocking) return this.unlocking;
    if (!this.ctx) {
      const Context = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Context) return Promise.resolve();
      try {
        this.ctx = new Context();
        const mixer = createAudioMixer(this.ctx, this.settings);
        this.master = mixer.master;
        this.compressor = mixer.compressor;
        this.channels = mixer.channels;
        this.speech = new MerchantSpeechPlayer(this.ctx, this.channels.get('voice')!, (state) => this.bus.emit('merchant_voice', state));
        this.speech.setMerchant(isMerchant(this.scene) ? this.scene : null);
        for (const side of ['jogador', 'oponente'] as const) {
          const panner = this.createPanner();
          panner.connect(this.channels.get('sfx')!);
          this.emitters.set(side, panner);
        }
        this.bank = new AudioBank(this.ctx);
        this.applySettings();
      } catch {
        void this.ctx?.close().catch(() => {});
        this.ctx = null;
        return Promise.resolve();
      }
    }
    // Call synchronously to retain transient activation on mobile browsers.
    this.unlocking = this.ctx.resume().then(async () => {
      if (this.disposed || this.ctx?.state !== 'running') return;
      if (![...this.voices].some((voice) => voice.loop && !voice.stopping)) await this.activateScene(this.generation);
    }).catch(() => {}).finally(() => { this.unlocking = null; });
    return this.unlocking;
  }

  async definirCena(scene: AudioScene): Promise<void> {
    if (this.disposed || scene === this.scene) return;
    this.scene = scene;
    this.pendingSpeech = null;
    this.speech?.setMerchant(isMerchant(scene) ? scene : null);
    this.generation += 1;
    this.stopTransient(true);
    for (const voice of this.voices) if (voice.loop) this.stopVoice(voice, 1.2);
    this.bank?.releaseScene(scene);
    this.lastVariant.clear();
    this.breathDistance.jogador = this.breathDistance.oponente = 0;
    if (this.ctx?.state === 'running') await this.activateScene(this.generation);
  }

  private async activateScene(generation: number): Promise<void> {
    await this.bank?.preload(this.scene);
    if (this.disposed || generation !== this.generation || this.ctx?.state !== 'running') return;
    if ([...this.voices].some((voice) => voice.loop && !voice.stopping)) return;
    const id = AMBIENCE[this.scene];
    if (isArenaScene(this.scene)) {
      const crowdGain: Partial<Record<AudioScene, number>> = { arena_rural: 0.18, arena_village: 0.3, arena_fair: 0.4, arena_city: 0.6, arena_mountain: 0.35, arena_royal: 0.65, arena_imperial: 0.75, arena_colosseum: 0.9 };
      if (id !== 'crowd') this.play(id, { loop: true, fade: 1.2, gain: 0.8 });
      for (const [i, x] of [-12, 12].entries()) this.play('crowd', { loop: true, fade: 1.2, gain: crowdGain[this.scene] ?? 0.65, variant: i, position: { x, y: 3, z: 0 } });
    } else this.play(id, { loop: true, fade: 1.2 });
    if (this.scene === 'solar') this.play('trophy');
  }

  private createPanner(): PannerNode {
    const panner = this.ctx!.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 12;
    panner.maxDistance = 180;
    panner.rolloffFactor = 0.75;
    return panner;
  }

  private setPosition(panner: PannerNode, point: Vec3): void {
    const now = this.ctx!.currentTime;
    if (panner.positionX) {
      panner.positionX.setTargetAtTime(point.x, now, 0.015);
      panner.positionY.setTargetAtTime(point.y, now, 0.015);
      panner.positionZ.setTargetAtTime(point.z, now, 0.015);
    } else panner.setPosition(point.x, point.y, point.z);
  }

  private play(id: CueId, options: PlayOptions = {}): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.disposed || document.hidden) return;
    const cue = AUDIO_CATALOG[id];
    const variants = this.bank?.variants(id) ?? [];
    let buffer: AudioBuffer | undefined;
    if (variants.length) {
      this.missing.delete(id);
      let index = options.variant !== undefined ? options.variant % variants.length : Math.floor(Math.random() * variants.length);
      if (options.variant === undefined && variants.length > 1 && index === this.lastVariant.get(id)) index = (index + 1 + Math.floor(Math.random() * (variants.length - 1))) % variants.length;
      this.lastVariant.set(id, index);
      buffer = variants[index].buffer;
    } else {
      this.missing.add(id);
      // Missing music/ambience stays silent; essential actions get temporary foley only.
      if (cue.channel === 'music' || cue.channel === 'ambience' || id === 'whinny' || id === 'breath' || id === 'horn' || id === 'cheer' || id === 'boo') return;
      const low = id === 'hoof' || id === 'thud' || id === 'fall';
      buffer = this.fallbackBuffers.get(low);
      if (!buffer) { buffer = temporaryFoley(ctx, low); this.fallbackBuffers.set(low, buffer); }
    }
    if (this.voices.size >= MAX_VOICES) {
      const oldest = [...this.voices].find((voice) => !voice.loop);
      if (oldest) this.stopVoice(oldest);
      else return;
    }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = options.loop ?? cue.loop;
    source.playbackRate.value = (options.rate ?? 1) * (1 + (Math.random() * 2 - 1) * cue.pitch);
    const level = cue.gain * (options.gain ?? 1) * (0.94 + Math.random() * 0.12) * (variants.length ? 1 : 0.35);
    gain.gain.setValueAtTime(options.fade ? 0 : level, ctx.currentTime);
    if (options.fade) gain.gain.linearRampToValueAtTime(level, ctx.currentTime + options.fade);
    source.connect(gain);
    let panner: PannerNode | undefined;
    if (options.position && cue.channel !== 'ui' && cue.channel !== 'music') {
      panner = this.createPanner();
      this.setPosition(panner, options.position);
      gain.connect(panner).connect(this.channels.get(cue.channel)!);
    } else gain.connect(options.side ? this.emitters.get(options.side)! : this.channels.get(cue.channel)!);
    const voice: Voice = { source, gain, panner, loop: source.loop, stopping: false, cue: id };
    this.voices.add(voice);
    source.onended = () => this.releaseVoice(voice);
    source.start(options.when ?? ctx.currentTime, source.loop ? Math.random() * buffer.duration : 0);
  }

  private crowd(id: 'cheer' | 'boo'): void {
    this.play(id, { position: { x: Math.random() < 0.5 ? -12 : 12, y: 3, z: 0 } });
  }

  /** Observes the animated horses. There is no independent hoof timer. */
  atualizar(dt: number, _velocidadeMs: number, emPartida: boolean, frame?: AudioFrame): void {
    this.speech?.update(!this.settings.muted && this.settings.master > 0 && this.settings.voice > 0);
    if (!this.ctx || !frame) return;
    frame.camera.updateWorldMatrix(true, false);
    frame.camera.getWorldPosition(position);
    frame.camera.getWorldQuaternion(rotation);
    forward.set(0, 0, -1).applyQuaternion(rotation);
    up.set(0, 1, 0).applyQuaternion(rotation);
    const listener = this.ctx.listener;
    const now = this.ctx.currentTime;
    if (listener.positionX) {
      for (const [param, value] of [[listener.positionX, position.x], [listener.positionY, position.y], [listener.positionZ, position.z], [listener.forwardX, forward.x], [listener.forwardY, forward.y], [listener.forwardZ, forward.z], [listener.upX, up.x], [listener.upY, up.y], [listener.upZ, up.z]] as const) param.setTargetAtTime(value, now, 0.015);
    } else {
      listener.setPosition(position.x, position.y, position.z);
      listener.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
    }
    if (!emPartida) return;
    for (const side of ['jogador', 'oponente'] as const) {
      const horse = frame[side];
      if (!horse) continue;
      horse.object.getWorldPosition(position);
      this.setPosition(this.emitters.get(side)!, position);
      if (horse.speed < 0.4 || this.ctx.state !== 'running') continue;
      const intensity = Math.min(1, horse.speed / 16);
      for (const hoof of horse.contacts) {
        this.play('hoof', { side, gain: 0.3 + intensity * 0.85, rate: 0.97 + intensity * 0.06 });
        if (horse.mounted && hoof % 2 === 0) this.play('armor', { side, gain: 0.25 + intensity * 0.6 });
      }
      this.breathDistance[side] += Math.max(0, dt) * horse.speed;
      if (this.breathDistance[side] > 35) {
        this.breathDistance[side] = 0;
        this.play('breath', { side, gain: 0.3 + intensity * 0.6 });
      }
    }
  }

  private stopTransient(keepUi = false): void {
    for (const voice of this.voices) if (!voice.loop && !(keepUi && AUDIO_CATALOG[voice.cue].channel === 'ui')) this.stopVoice(voice);
  }

  private stopVoice(voice: Voice, fade = 0): void {
    if (voice.stopping) return;
    voice.stopping = true;
    if (fade > 0 && this.ctx?.state === 'running') {
      const now = this.ctx.currentTime;
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
      voice.gain.gain.linearRampToValueAtTime(0, now + fade);
      voice.source.stop(now + fade + 0.02);
    } else {
      voice.source.stop();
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
  }

  diagnostico() {
    return { scene: this.scene, state: this.ctx?.state ?? 'locked', voices: this.voices.size, loops: [...this.voices].filter((voice) => voice.loop).length, missingCues: [...this.missing], merchantVoice: this.speech?.diagnostics(), ...this.bank?.diagnostics() };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.generation += 1;
    window.removeEventListener('pointerdown', this.gesture, true);
    window.removeEventListener('touchend', this.gesture, true);
    window.removeEventListener('keydown', this.gesture, true);
    document.removeEventListener('visibilitychange', this.visibility);
    for (const unsubscribe of this.unsubscribe) unsubscribe();
    for (const voice of this.voices) { if (!voice.stopping) voice.source.stop(); this.releaseVoice(voice); }
    this.bank?.dispose();
    this.pendingSpeech = null;
    this.speech?.dispose();
    this.fallbackBuffers.clear();
    for (const node of this.emitters.values()) node.disconnect();
    for (const node of this.channels.values()) node.disconnect();
    this.master?.disconnect();
    this.compressor?.disconnect();
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
