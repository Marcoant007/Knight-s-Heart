import type { AudioChannel } from './catalog';

export type AudioSettings = Record<'master' | AudioChannel, number> & { muted: boolean };
export const AUDIO_SETTINGS_KEY = 'knights-heart.audio.v1';
export const DEFAULT_AUDIO_SETTINGS: Readonly<AudioSettings> = Object.freeze({
  master: 0.8, music: 0.65, sfx: 0.85, ambience: 0.6, ui: 0.65, voice: 0.9, muted: false,
});
export function sanitizeAudioSettings(value: unknown): AudioSettings {
  const result = { ...DEFAULT_AUDIO_SETTINGS };
  if (!value || typeof value !== 'object') return result;
  const input = value as Record<string, unknown>;
  for (const channel of ['master', 'music', 'sfx', 'ambience', 'ui', 'voice'] as const) {
    const volume = input[channel];
    if (typeof volume === 'number' && Number.isFinite(volume)) result[channel] = Math.max(0, Math.min(1, volume));
  }
  if (typeof input.muted === 'boolean') result.muted = input.muted;
  return result;
}
export function readAudioSettings(): AudioSettings {
  try { return sanitizeAudioSettings(JSON.parse(localStorage.getItem(AUDIO_SETTINGS_KEY) ?? 'null')); }
  catch { return { ...DEFAULT_AUDIO_SETTINGS }; }
}
export function writeAudioSettings(settings: AudioSettings): void {
  try { localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(settings)); }
  catch { /* Safari private storage / quota: audio still works for this session. */ }
}
