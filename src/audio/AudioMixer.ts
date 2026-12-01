import type { AudioChannel } from './catalog';
import type { AudioSettings } from './settings';

export const AUDIO_CHANNELS: readonly AudioChannel[] = ['music', 'sfx', 'ambience', 'ui', 'voice'];

export function createAudioMixer(context: BaseAudioContext, settings: AudioSettings) {
  const master = context.createGain();
  master.gain.value = settings.muted ? 0 : settings.master;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -6;
  compressor.knee.value = 12;
  compressor.ratio.value = 8;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.18;
  master.connect(compressor).connect(context.destination);
  const channels = new Map<AudioChannel, GainNode>();
  for (const channel of AUDIO_CHANNELS) {
    const gain = context.createGain();
    gain.gain.value = settings[channel];
    gain.connect(master);
    channels.set(channel, gain);
  }
  return { master, compressor, channels };
}
