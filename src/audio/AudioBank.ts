import { AUDIO_CATALOG, audioFiles, sceneCues, type AudioManifest, type AudioScene, type CueId } from './catalog';
import { prepareBuffer } from './prepareBuffer';

const CUE_BY_FILE = new Map(Object.entries(AUDIO_CATALOG).flatMap(([id, cue]) => audioFiles(id as CueId).map((file) => [file, cue] as const)));

/** One decoded buffer per actual file; scene switches cancel fetches and evict old data. */
export class AudioBank {
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly pending = new Map<string, Promise<void>>();
  private readonly requests = new Set<AbortController>();
  private available = new Set<string>();
  private manifest: Promise<void> | null = null;
  private manifestController: AbortController | null = null;
  private generation = 0;
  private disposed = false;
  private required = new Set<string>();
  private failures = new Set<string>();

  constructor(private readonly context: BaseAudioContext, private readonly base = `${import.meta.env.BASE_URL}audio/`) {}

  private readManifest(): Promise<void> {
    if (!this.manifest) {
      const controller = new AbortController();
      this.manifestController = controller;
      this.manifest = fetch(`${this.base}manifest.json`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const manifest = await response.json() as AudioManifest;
          if (manifest.version !== 1 || !Array.isArray(manifest.assets)) throw new Error('Manifesto inválido');
          const known = new Set(Object.keys(AUDIO_CATALOG).flatMap((id) => audioFiles(id as CueId)));
          this.available = new Set(manifest.assets.filter((asset) => asset.status === 'ready' && known.has(asset.file)).map((asset) => asset.file));
        })
        .catch(() => { this.failures.add('manifest.json'); })
        .finally(() => { this.manifestController = null; });
    }
    return this.manifest;
  }

  async preload(scene: AudioScene): Promise<void> {
    const generation = this.generation;
    await this.readManifest();
    if (this.disposed || generation !== this.generation) return;
    const files = sceneCues(scene).flatMap(audioFiles).filter((file) => this.available.has(file));
    this.required = new Set(files);
    // Ambience first so later scene-specific effects cannot delay the transition.
    await Promise.all(files.map((file) => this.load(file, generation)));
  }

  private load(file: string, generation: number): Promise<void> {
    if (this.buffers.has(file) || this.failures.has(file)) return Promise.resolve();
    const previous = this.pending.get(file);
    if (previous) return previous;
    const controller = new AbortController();
    this.requests.add(controller);
    const job = fetch(`${this.base}${file}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.arrayBuffer();
        if (this.disposed || generation !== this.generation) return;
        const buffer = await this.context.decodeAudioData(data);
        // decodeAudioData cannot be aborted; never resurrect an evicted scene.
        if (!this.disposed && generation === this.generation && this.required.has(file)) this.buffers.set(file, prepareBuffer(this.context, buffer, CUE_BY_FILE.get(file)!));
      })
      .catch(() => { if (!controller.signal.aborted) this.failures.add(file); })
      .finally(() => { this.requests.delete(controller); if (this.pending.get(file) === job) this.pending.delete(file); });
    this.pending.set(file, job);
    return job;
  }

  /** Files of a streamed cue that the manifest marks ready (streams bypass the buffer cache). */
  async ready(files: string[]): Promise<Set<string>> {
    await this.readManifest();
    return new Set(files.filter((file) => this.available.has(file)));
  }

  variants(id: CueId): Array<{ file: string; buffer: AudioBuffer }> {
    return audioFiles(id).flatMap((file) => {
      const buffer = this.buffers.get(file);
      return buffer ? [{ file, buffer }] : [];
    });
  }

  releaseScene(next?: AudioScene): void {
    this.generation += 1;
    // The shared manifest request survives scene changes.
    for (const controller of this.requests) controller.abort();
    this.requests.clear();
    this.pending.clear();
    this.required = new Set(next ? sceneCues(next).flatMap(audioFiles) : []);
    for (const file of this.buffers.keys()) if (!this.required.has(file)) this.buffers.delete(file);
    this.failures.clear();
  }

  diagnostics(): { buffers: number; bytes: number; pending: number; missing: string[] } {
    return { buffers: this.buffers.size, bytes: [...this.buffers.values()].reduce((sum, buffer) => sum + buffer.length * buffer.numberOfChannels * 4, 0), pending: this.pending.size, missing: [...this.failures] };
  }

  dispose(): void {
    this.disposed = true;
    this.manifestController?.abort();
    this.releaseScene();
    this.available.clear();
  }
}
