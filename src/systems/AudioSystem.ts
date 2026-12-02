import { Quaternion, Vector3, type Camera, type Object3D } from 'three';
import type { GameBus, Lado, Vec3 } from '../core/Events';
import { AudioManager } from '../audio/AudioManager';
import { AMBIENCE, AUDIO_CATALOG, CROWD_SIZE, isArenaScene, musicaDaCena, type AudioScene, type CueId } from '../audio/catalog';
import type { AudioSettings } from '../audio/settings';
import { MerchantSpeechPlayer } from '../audio/MerchantSpeechPlayer';
import { isMerchant, type MerchantSpeech } from '../audio/merchantCatalog';

type HorseAudio = { object: Object3D; speed: number; contacts: readonly number[]; mounted: boolean };
export type AudioFrame = { camera: Camera; jogador?: HorseAudio; oponente?: HorseAudio };
type LoopDaCena = { chave: string; id: CueId; gain: number; variant?: number; position?: Vec3 };
const LADOS = ['jogador', 'oponente'] as const;
const ARQUIBANCADAS: Vec3[] = [{ x: -12, y: 3, z: 0 }, { x: 12, y: 3, z: 0 }];
const position = new Vector3();
const forward = new Vector3();
const up = new Vector3();
const rotation = new Quaternion();

/**
 * Sound direction of the game. Listens to the GameBus and drives the
 * AudioManager: what plays in each place, how the crowd follows the charge,
 * when the music gives way to an impact. Makes no combat or physics decision.
 */
export class AudioSystem {
  private readonly audio: AudioManager;
  private readonly emitters = new Map<Lado, PannerNode>();
  private speech: MerchantSpeechPlayer | null = null;
  private pendingSpeech: MerchantSpeech | null = null;
  private readonly unsubscribe: Array<() => void> = [];
  private readonly breathDistance: Record<Lado, number> = { jogador: 0, oponente: 0 };
  private scene: AudioScene = 'titulo';
  private generation = 0;
  /** After a joust ends the score stays quiet until the next one begins. */
  private musicaSuspensa = false;
  /** The opening screen is waiting for its gesture: the menu theme must not start by itself. */
  private aberturaPendente = false;
  /** Crowd excitement 0..1: a decaying peak (hits, falls) over a base that follows the charge. */
  private pico = 0;
  private carga = 0;

  constructor(private readonly bus: GameBus) {
    this.audio = new AudioManager({
      criado: (ctx, mixer) => {
        this.speech = new MerchantSpeechPlayer(ctx, mixer.channels.get('voice')!, (state) => this.bus.emit('merchant_voice', state));
        this.speech.setMerchant(isMerchant(this.scene) ? this.scene : null);
        for (const lado of LADOS) this.emitters.set(lado, this.audio.criarEmissor('sfx'));
      },
      destravado: () => { void this.ativarCena(this.generation); },
      oculto: () => this.speech?.stop(),
    });
    const on = bus.on.bind(bus);
    const arena = () => isArenaScene(this.scene);
    this.unsubscribe.push(
      on('preparar', () => this.audio.play('select')),
      on('passada_intro', () => { this.audio.play('whinny', { emitter: this.emitters.get('jogador') }); this.empolgar(0.45); }),
      on('sinal_largada', () => {
        this.audio.play('horn', { position: { x: 0, y: 4, z: 0 } });
        // The herald cuts through: score steps back while the horn sounds.
        this.audio.abafar(['music'], 0.5, { ataque: 0.06, segurar: 1.2, soltar: 1.6 });
        this.empolgar(0.7);
      }),
      on('largada_queimada', () => this.audio.play('warning')),
      on('toque_galope', () => this.audio.play('select', { gain: 0.4 })),
      on('faixa_medidor', (e) => { if (e.faixa === 'vermelha') this.audio.play('warning'); }),
      on('aim_start', () => {
        this.audio.play('armor', { emitter: this.emitters.get('jogador') });
        // Focus for the aim: music recedes a little until the impact.
        this.audio.abafar(['music'], 0.7, { ataque: 0.4, segurar: 1.6, soltar: 1.5 });
      }),
      on('aim_lock', (e) => this.audio.play(e.zona ? 'confirm' : 'warning')),
      on('lance_hit', (e) => {
        const forca = Math.min(1.5, Math.max(0, e.golpe.razao));
        const strength = 0.5 + forca * 0.4;
        const when = this.audio.agora;
        // Four layers locked to the same instant and position.
        this.audio.play('impact', { gain: 0.75 + forca * 0.2, position: e.ponto, when });
        this.audio.play('wood', { gain: strength * 0.5, position: e.ponto, when });
        this.audio.play('metal', { gain: strength * 0.5, position: e.ponto, when });
        this.audio.play('thud', { gain: strength * 0.7, position: e.ponto, when });
        // Hitstop for the ears: music and crowd drop out for an instant, then swell back.
        this.audio.abafar(['music'], 0.28, { ataque: 0.01, segurar: 0.35, soltar: 1.8 });
        this.audio.abafar(['ambience'], 0.5, { ataque: 0.01, segurar: 0.25, soltar: 1.2 });
        if (arena()) {
          this.empolgar(0.65 + Math.min(1, forca) * 0.35);
          if (forca > 0.7) this.crowd('cheer', when + 0.3);
        }
      }),
      on('lance_break', (e) => this.audio.play('break', { position: e.ponto })),
      on('lance_miss', (e) => {
        this.audio.play('miss', { emitter: this.emitters.get(e.atacante) });
        if (arena()) this.crowd('boo', this.audio.agora + 0.2);
      }),
      on('unhorse', (e) => {
        this.audio.play('fall', { position: e.ponto });
        this.audio.abafar(['music'], 0.3, { ataque: 0.05, segurar: 2.2, soltar: 2.5 });
        if (arena()) {
          // Big stereo roar from the whole stand, not one side.
          this.audio.play('roar', { when: this.audio.agora + 0.15 });
          this.empolgar(1);
        }
      }),
      on('quintain_hit', () => {
        const ponto = { x: -2, y: 1.5, z: 0 };
        this.audio.play('impact', { position: ponto, gain: 0.55 });
        this.audio.play('wood', { position: ponto, gain: 0.6 });
        this.audio.play('thud', { position: ponto, gain: 0.4 });
      }),
      on('partida_fim', (e) => {
        // The score bows out and the stinger takes its place; crowd steps under it.
        this.musicaSuspensa = true;
        this.audio.musica?.parar(1.2);
        const stinger = e.vitoria ? 'victory' : 'defeat';
        this.audio.play(stinger, { when: this.audio.agora + 0.5 });
        this.audio.abafar(['ambience'], 0.55, { ataque: 0.5, segurar: 6, soltar: 2.5 });
        if (arena()) {
          if (e.vitoria) { this.empolgar(1); this.crowd('cheer'); } else this.crowd('boo');
        }
      }),
      on('purchase', () => this.audio.play('purchase')),
      on('equip', () => this.audio.play('confirm')),
      on('audio_scene', (e) => { void this.definirCena(e.scene); }),
      on('ui_select', () => this.audio.play('select')),
      on('merchant_speech', (request) => {
        this.pendingSpeech = request;
        const play = () => {
          if (this.pendingSpeech === request && this.scene === request.loja) void this.speech?.play(request);
        };
        if (this.audio.running) play();
        else void this.destravar().then(play);
      }),
      // A merchant talking pushes the shop ambience back so every word is heard.
      on('merchant_voice', (e) => {
        if (e.state === 'playing') this.audio.abafarEnquanto('voz', ['ambience', 'music'], 0.45);
        else this.audio.soltarAbafo('voz');
      }),
      on('merchant_stop', () => { this.pendingSpeech = null; this.speech?.stop(); this.audio.soltarAbafo('voz'); }),
    );
  }

  get volume(): number { return this.audio.configuracao.master; }
  set volume(value: number) { this.configurar({ master: value }); }
  get configuracao(): AudioSettings { return this.audio.configuracao; }
  configurar(patch: Partial<AudioSettings>): void { this.audio.configurar(patch); }
  destravar(): Promise<void> { return this.audio.destravar(); }

  // ---------------------------------------------------------------- scenes

  private loopsDaCena(scene: AudioScene): LoopDaCena[] {
    const id = AMBIENCE[scene];
    if (!isArenaScene(scene)) return [{ chave: 'amb', id, gain: 1 }];
    const loops: LoopDaCena[] = id === 'crowd' ? [] : [{ chave: 'amb', id, gain: 0.8 }];
    ARQUIBANCADAS.forEach((p, i) => loops.push({ chave: `arquibancada:${i}`, id: 'crowd', gain: CROWD_SIZE[scene] ?? 0.65, variant: i, position: p }));
    return loops;
  }

  async definirCena(scene: AudioScene): Promise<void> {
    if (scene === this.scene) return;
    const anterior = this.scene;
    this.scene = scene;
    this.pendingSpeech = null;
    this.speech?.setMerchant(isMerchant(scene) ? scene : null);
    this.generation += 1;
    if (scene !== 'arena') this.musicaSuspensa = false;
    // Short effects die with the place; stingers and UI clicks finish naturally.
    this.audio.pararTransientes((channel) => channel === 'ui' || channel === 'music');
    // Loops the new place also uses keep playing (arena -> arena_royal has no gap).
    const desejados = new Map(this.loopsDaCena(scene).map((loop) => [loop.chave, loop.id]));
    for (const chave of this.audio.chavesDeLoop()) {
      if (chave.startsWith('galope:')) continue;
      if (desejados.get(chave) === undefined) this.audio.pararLoop(chave, 1.2);
    }
    if (isArenaScene(anterior) && !isArenaScene(scene)) this.encerrarPartida();
    this.audio.liberarCena(scene);
    this.breathDistance.jogador = this.breathDistance.oponente = 0;
    void this.atualizarTrilhas();
    if (this.audio.running) await this.ativarCena(this.generation);
  }

  /** Music and crowd bed are streams: they follow the scene without waiting for the buffer cache. */
  private async atualizarTrilhas(): Promise<void> {
    const generation = this.generation;
    const alvo = musicaDaCena(this.scene);
    const nivel = alvo.nivel * AUDIO_CATALOG[alvo.cue].gain;
    const arena = isArenaScene(this.scene);
    if (this.musicaSuspensa) this.audio.musica?.parar(2);
    if (!arena) this.audio.torcida?.parar(1.5);
    // The opening owns the first pass of the theme; the stream lane takes over at its tail.
    let lane = !this.musicaSuspensa;
    if (this.aberturaPendente || this.audio.aberturaAtiva) {
      if (alvo.chave === 'tema') { this.audio.nivelAbertura(nivel); lane = false; }
      else { this.aberturaPendente = false; this.audio.encerrarAbertura(2.5); }
    }
    if (!lane && !arena) return;
    const [faixas, torcida] = await Promise.all([this.audio.faixasProntas(alvo.cue), arena ? this.audio.faixasProntas('crowdBed') : []]);
    if (generation !== this.generation) return;
    if (lane && !this.musicaSuspensa && !this.audio.aberturaAtiva && !this.aberturaPendente && faixas.length) {
      this.audio.musica?.tocar(alvo.chave, faixas, { nivel, fade: 2.5 });
    }
    if (arena && torcida.length) this.audio.torcida?.tocar('arena', torcida, { nivel: this.nivelTorcida(), fade: 2, aleatorio: true });
  }

  // ---------------------------------------------------------------- opening

  /** Called by the opening screen before any gesture: decodes the cry and the theme, and keeps the menu music from starting on its own. */
  reservarAbertura(): Promise<boolean> {
    this.aberturaPendente = true;
    return this.audio.prepararAbertura('introCry', 'musicTheme').then((ok) => {
      if (!ok) this.cancelarAbertura();
      return ok;
    });
  }

  /** Inside the gesture that dismisses the dark screen. Returns the explosion time on the audio clock. */
  async iniciarAbertura(): Promise<number | null> {
    await this.destravar();
    const alvo = musicaDaCena(this.scene);
    const explosao = await this.audio.iniciarAbertura(alvo.nivel * AUDIO_CATALOG[alvo.cue].gain);
    this.aberturaPendente = false;
    if (explosao === null) { this.audio.descartarAbertura(); void this.atualizarTrilhas(); }
    return explosao;
  }

  pularAbertura(): number | null { return this.audio.pularAbertura(); }

  cancelarAbertura(): void {
    if (!this.aberturaPendente) return;
    this.aberturaPendente = false;
    this.audio.descartarAbertura();
    void this.atualizarTrilhas();
  }

  /** Audio clock (seconds) for frame-accurate sync of visuals with sound. */
  get relogio(): number { return this.audio.agora; }

  private async ativarCena(generation: number): Promise<void> {
    void this.atualizarTrilhas();
    await this.audio.precarregar(this.scene);
    if (generation !== this.generation || !this.audio.running) return;
    for (const loop of this.loopsDaCena(this.scene)) {
      if (this.audio.temLoop(loop.chave)) this.audio.nivelLoop(loop.chave, loop.gain, 0.5);
      else this.audio.loop(loop.chave, loop.id, { gain: loop.gain, fade: 1.2, variant: loop.variant, position: loop.position });
    }
    if (this.scene === 'solar') {
      this.audio.play('trophy');
      this.audio.abafar(['ambience'], 0.5, { ataque: 0.2, segurar: 3.5, soltar: 1.5 });
    }
  }

  /** Releases what only a joust needs: gallop loops, crowd bed, excitement. */
  private encerrarPartida(): void {
    for (const lado of LADOS) this.audio.pararLoop(`galope:${lado}`, 0.8);
    this.audio.torcida?.parar(1.5);
    this.pico = 0;
    this.carga = 0;
  }

  // ---------------------------------------------------------------- crowd

  private empolgar(valor: number): void { this.pico = Math.max(this.pico, valor); }

  private nivelTorcida(): number {
    const tamanho = CROWD_SIZE[this.scene] ?? 0.6;
    const empolgacao = Math.max(0.3 + this.carga * 0.45, this.pico);
    return AUDIO_CATALOG.crowdBed.gain * tamanho * (0.3 + empolgacao * 0.9);
  }

  private crowd(id: 'cheer' | 'boo', when?: number): void {
    this.audio.play(id, { position: ARQUIBANCADAS[Math.random() < 0.5 ? 0 : 1], when });
  }

  // ---------------------------------------------------------------- frame

  /** Observes the animated horses. There is no independent hoof timer. */
  atualizar(dt: number, _velocidadeMs: number, emPartida: boolean, frame?: AudioFrame): void {
    this.speech?.update(!this.configuracao.muted && this.configuracao.master > 0 && this.configuracao.voice > 0);
    if (!this.audio.ctx || !frame) return;
    this.audio.tick();
    // First pass of the opening theme reaches its tail: the looping stream crossfades in.
    const fimAbertura = this.audio.fimDaAbertura;
    if (fimAbertura !== null && this.audio.agora >= fimAbertura - 3) {
      this.audio.encerrarAbertura(3);
      void this.atualizarTrilhas();
    }
    frame.camera.updateWorldMatrix(true, false);
    frame.camera.getWorldPosition(position);
    frame.camera.getWorldQuaternion(rotation);
    forward.set(0, 0, -1).applyQuaternion(rotation);
    up.set(0, 1, 0).applyQuaternion(rotation);
    this.audio.ouvinte(position, forward, up);

    // Crowd follows the charge and relaxes after each peak.
    this.pico *= Math.exp(-Math.max(0, dt) / 2.2);
    const velocidades = emPartida ? (frame.jogador?.speed ?? 0) + (frame.oponente?.speed ?? 0) : 0;
    this.carga += (Math.min(1, velocidades / 28) - this.carga) * Math.min(1, Math.max(0, dt) * 1.5);
    if (isArenaScene(this.scene)) this.audio.torcida?.nivel(this.nivelTorcida(), 0.5);

    if (!emPartida) {
      for (const lado of LADOS) this.audio.pararLoop(`galope:${lado}`, 0.6);
      return;
    }
    if (!this.audio.running) return;
    for (const side of LADOS) {
      const horse = frame[side];
      const emitter = this.emitters.get(side);
      if (!horse || !emitter) continue;
      horse.object.getWorldPosition(position);
      this.audio.posicionar(emitter, position);
      const intensity = Math.min(1, horse.speed / 16);
      // Continuous gallop bed: volume and cadence follow the horse.
      const chave = `galope:${side}`;
      if (horse.speed > 0.6) {
        if (!this.audio.temLoop(chave)) this.audio.loop(chave, 'gallop', { emitter, gain: 0.15 + intensity * 0.85, fade: 0.4 });
        else this.audio.nivelLoop(chave, 0.15 + intensity * 0.85);
        this.audio.taxaLoop(chave, 0.82 + intensity * 0.3);
      } else this.audio.pararLoop(chave, 0.6);
      if (horse.speed < 0.4) continue;
      // Hoof accents land exactly on the animation contacts, on top of the bed.
      for (const hoof of horse.contacts) {
        this.audio.play('hoof', { emitter, chave: side, gain: (0.3 + intensity * 0.85) * 0.7, rate: 0.97 + intensity * 0.06 });
        if (horse.mounted && hoof % 2 === 0) this.audio.play('armor', { emitter, chave: side, gain: 0.25 + intensity * 0.6 });
      }
      this.breathDistance[side] += Math.max(0, dt) * horse.speed;
      if (this.breathDistance[side] > 35) {
        this.breathDistance[side] = 0;
        this.audio.play('breath', { emitter, chave: side, gain: 0.3 + intensity * 0.6 });
      }
    }
  }

  diagnostico() {
    return { scene: this.scene, merchantVoice: this.speech?.diagnostics(), ...this.audio.diagnostico() };
  }

  dispose(): void {
    this.generation += 1;
    for (const unsubscribe of this.unsubscribe) unsubscribe();
    this.pendingSpeech = null;
    this.speech?.dispose();
    for (const node of this.emitters.values()) node.disconnect();
    this.audio.dispose();
  }
}
