import type { AudioCue } from './catalog';

/** Keep the attack aligned with a visual contact, even if generated foley has lead-in. */
export function prepareBuffer(context: BaseAudioContext, decoded: AudioBuffer, cue: AudioCue): AudioBuffer {
  if (cue.loop || cue.channel === 'music') return decoded;
  let peak = 0;
  for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
    const samples = decoded.getChannelData(channel);
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  }
  if (peak < 0.0001) return decoded;
  let onset = decoded.length;
  for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
    const index = decoded.getChannelData(channel).findIndex((sample) => Math.abs(sample) > peak * 0.035);
    if (index >= 0) onset = Math.min(onset, index);
  }
  const start = Math.max(0, onset - Math.ceil(decoded.sampleRate * 0.003));
  const result = context.createBuffer(decoded.numberOfChannels, decoded.length - start, decoded.sampleRate);
  // Match peak headroom while retaining dynamics, limiting any upward gain to 2x.
  const gain = Math.min(2, 0.8 / peak);
  for (let channel = 0; channel < result.numberOfChannels; channel += 1) {
    const output = result.getChannelData(channel);
    const input = decoded.getChannelData(channel);
    for (let i = 0; i < output.length; i += 1) output[i] = input[start + i] * gain;
  }
  return result;
}
