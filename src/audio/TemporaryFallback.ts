/** Temporary emergency foley only. Never used for music or an ambience bed.
 * Remove this module when the production catalog is fully approved.
 */
export function temporaryFoley(context: BaseAudioContext, low: boolean): AudioBuffer {
  const duration = low ? 0.16 : 0.055;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const data = buffer.getChannelData(0);
  let filtered = 0;
  for (let i = 0; i < data.length; i += 1) {
    filtered += ((Math.random() * 2 - 1) - filtered) * (low ? 0.06 : 0.3);
    data[i] = filtered * Math.exp(-i / (data.length * 0.18));
  }
  return buffer;
}
