import { AudioSystem } from '../src/systems/AudioSystem';
import { AudioBank } from '../src/audio/AudioBank';
import { createAudioMixer } from '../src/audio/AudioMixer';
import { prepareBuffer } from '../src/audio/prepareBuffer';
import { AUDIO_CATALOG, audioFiles, type AudioScene } from '../src/audio/catalog';
import { DEFAULT_AUDIO_SETTINGS } from '../src/audio/settings';
import { EventBus, type GameEvents } from '../src/core/Events';
import { AudioControls } from '../src/ui/AudioControls';
import { PerspectiveCamera, Group } from 'three';
import { carregarGlb } from '../src/assets/Assets';
import { CavaloGLB } from '../src/assets/CavaloGLB';
import { HERALDICA_JOGADOR } from '../src/data/equipamentos';

type Started = { source: AudioBufferSourceNode; buffer: AudioBuffer | null; time: number; offset: number; rate: number };
const contexts: ObservedContext[] = [];
let denyNextResume = false;
class ObservedContext extends AudioContext {
  readonly starts: Started[] = [];
  readonly panners: PannerNode[] = [];
  readonly compressors: DynamicsCompressorNode[] = [];
  readonly gains: GainNode[] = [];
  constructor() { super(); contexts.push(this); }
  override resume(): Promise<void> {
    if (denyNextResume) { denyNextResume = false; return Promise.reject(new Error('Simulated autoplay denial')); }
    return super.resume();
  }
  override createBufferSource(): AudioBufferSourceNode {
    const source = super.createBufferSource();
    const original = source.start.bind(source);
    source.start = (time = 0, offset = 0, duration?: number) => {
      this.starts.push({ source, buffer: source.buffer, time, offset, rate: source.playbackRate.value });
      if (duration === undefined) original(time, offset); else original(time, offset, duration);
    };
    return source;
  }
  override createPanner(): PannerNode { const node = super.createPanner(); this.panners.push(node); return node; }
  override createGain(): GainNode { const node = super.createGain(); this.gains.push(node); return node; }
  override createDynamicsCompressor(): DynamicsCompressorNode { const node = super.createDynamicsCompressor(); this.compressors.push(node); return node; }
}
window.AudioContext = ObservedContext;
const bus = new EventBus<GameEvents>();
const audio = new AudioSystem(bus);
const controls = new AudioControls(document.querySelector('#controls')!, audio);
const camera = new PerspectiveCamera();
const player = new Group();
const opponent = new Group();
const harness = {
  audio, bus, contexts, camera, player, opponent, AudioBank, createAudioMixer, prepareBuffer, AUDIO_CATALOG, audioFiles, DEFAULT_AUDIO_SETTINGS,
  denyResume() { denyNextResume = true; },
  async scene(scene: AudioScene) { await audio.definirCena(scene); },
  frame(speed: number, contacts: number[] = []) {
    audio.atualizar(1 / 60, speed, true, { camera, jogador: { object: player, speed, contacts, mounted: true }, oponente: { object: opponent, speed: 0, contacts: [], mounted: true } });
  },
  idle() { audio.atualizar(1 / 60, 0, false, { camera }); },
  async horse() {
    const base = await carregarGlb('models/cavalos/cavalo_referencia.glb');
    return new CavaloGLB(base, '#886644', HERALDICA_JOGADOR);
  },
  dispose() { audio.dispose(); controls.dispose(); },
};
declare global { interface Window { audioHarness: typeof harness } }
window.audioHarness = harness;
