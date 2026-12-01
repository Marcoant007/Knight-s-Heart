import { MERCHANT_LINES, merchantVoiceFile, type MerchantId, type MerchantSpeech, type MerchantVoiceManifest, type MerchantVoiceState } from './merchantCatalog';

/** Pre-recorded local barks only; one voice at a time, no browser-side API credentials. */
export class MerchantSpeechPlayer {
  private manifest: Promise<Set<string>> | null = null;
  private manifestController: AbortController | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly pending = new Map<string, Promise<AudioBuffer | null>>();
  private readonly requests = new Set<AbortController>();
  private merchant: MerchantId | null = null;
  private generation = 0;
  private sequence = 0;
  private current: { source: AudioBufferSourceNode; gain: GainNode; analyser: AnalyserNode; request: MerchantSpeech; open: boolean } | null = null;
  private readonly samples = new Float32Array(256);
  private lastUpdate = 0;
  private disposed = false;
  private readonly base = `${import.meta.env.BASE_URL}audio/voices/`;

  constructor(private readonly ctx: AudioContext, private readonly output: AudioNode, private readonly notify: (state: MerchantVoiceState) => void) {}

  private async files(): Promise<Set<string>> {
    if (!this.manifest) {
      const controller = new AbortController();
      this.manifestController = controller;
      this.manifest = fetch(`${this.base}manifest.json`, { signal: controller.signal }).then(async (response) => {
        if (!response.ok) throw new Error('Voice manifest unavailable');
        const data = await response.json() as MerchantVoiceManifest;
        return new Set(data.assets.filter((asset) => asset.status === 'ready' && /^[a-z_]+\.mp3$/.test(asset.file)).map((asset) => asset.file));
      }).catch(() => { this.manifest = null; return new Set<string>(); }).finally(() => { this.manifestController = null; });
    }
    return this.manifest;
  }

  private async load(file: string): Promise<AudioBuffer | null> {
    const ready = this.buffers.get(file);
    if (ready) return ready;
    const existing = this.pending.get(file);
    if (existing) return existing;
    const generation = this.generation;
    const controller = new AbortController();
    this.requests.add(controller);
    const job = this.files().then(async (files) => {
      if (!files.has(file) || this.disposed || generation !== this.generation) return null;
      const response = await fetch(`${this.base}${file}`, { signal: controller.signal });
      if (!response.ok) return null;
      const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
      if (this.disposed || generation !== this.generation) return null;
      this.buffers.set(file, buffer);
      return buffer;
    }).catch(() => null).finally(() => { this.requests.delete(controller); if (this.pending.get(file) === job) this.pending.delete(file); });
    this.pending.set(file, job);
    return job;
  }

  setMerchant(merchant: MerchantId | null): void {
    if (merchant === this.merchant) return;
    this.stop();
    this.merchant = merchant;
    this.generation += 1;
    for (const controller of this.requests) controller.abort();
    this.requests.clear();
    this.pending.clear();
    this.buffers.clear();
    if (merchant) void Promise.all(MERCHANT_LINES.map((line) => this.load(merchantVoiceFile(merchant, line))));
  }

  async play(request: MerchantSpeech): Promise<void> {
    this.stop();
    const sequence = ++this.sequence;
    if (request.loja !== this.merchant || this.ctx.state !== 'running' || document.hidden) return;
    const buffer = await this.load(merchantVoiceFile(request.loja, request.line));
    if (!buffer || sequence !== this.sequence || this.disposed || request.loja !== this.merchant || this.ctx.state !== 'running' || document.hidden) return;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = 256;
    source.buffer = buffer;
    gain.gain.value = 0.9;
    source.connect(gain).connect(analyser).connect(this.output);
    this.current = { source, gain, analyser, request, open: false };
    source.onended = () => { if (this.current?.source === source) this.finish(); };
    this.notify({ ...request, state: 'playing', mouthOpen: false });
    source.start();
  }

  update(audible: boolean): void {
    const voice = this.current;
    if (!voice || this.ctx.currentTime - this.lastUpdate < 0.065) return;
    this.lastUpdate = this.ctx.currentTime;
    voice.analyser.getFloatTimeDomainData(this.samples);
    const rms = Math.sqrt(this.samples.reduce((sum, value) => sum + value * value, 0) / this.samples.length);
    const open = audible && this.ctx.state === 'running' && rms > (voice.open ? 0.015 : 0.025);
    if (open !== voice.open) {
      voice.open = open;
      this.notify({ ...voice.request, state: 'playing', mouthOpen: open });
    }
  }

  private finish(): void {
    const voice = this.current;
    if (!voice) return;
    this.current = null;
    voice.source.onended = null;
    voice.source.disconnect(); voice.source.buffer = null;
    voice.gain.disconnect(); voice.analyser.disconnect();
    this.notify({ ...voice.request, state: 'ended', mouthOpen: false });
  }

  stop(): void {
    this.sequence += 1;
    if (this.current) { this.current.source.stop(); this.finish(); }
  }

  diagnostics() { return { active: this.current !== null, buffers: this.buffers.size, pending: this.pending.size }; }
  dispose(): void { this.disposed = true; this.setMerchant(null); this.stop(); this.manifestController?.abort(); for (const controller of this.requests) controller.abort(); this.buffers.clear(); }
}
