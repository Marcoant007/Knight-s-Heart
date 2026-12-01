export type HoofContact = { phase: number; hoof: number };

/** Contacts crossed on the animation's own clock, including loop wrap and slow motion. */
export function crossedContacts(before: number, advance: number, markers: readonly HoofContact[]): number[] {
  if (!Number.isFinite(advance) || advance <= 0) return [];
  const result: Array<{ at: number; hoof: number }> = [];
  for (const marker of markers) {
    let at = marker.phase - before;
    if (at <= 0) at += 1;
    for (; at <= advance && result.length < 16; at += 1) result.push({ at, hoof: marker.hoof });
  }
  return result.sort((a, b) => a.at - b.at).map((contact) => contact.hoof);
}

/** Locate the descending ground approach for each hoof in a sampled animation cycle. */
export function markersFromHeights(heights: readonly (readonly number[])[]): HoofContact[] {
  return heights.flatMap((samples, hoof) => {
    if (samples.length < 4) return [];
    const min = Math.min(...samples);
    const max = Math.max(...samples);
    if (max - min < 0.005) return [];
    const ground = min + (max - min) * 0.12;
    const index = samples.findIndex((height, i) => height <= ground && samples[(i - 1 + samples.length) % samples.length] > ground);
    return index < 0 ? [] : [{ phase: index / samples.length, hoof }];
  }).sort((a, b) => a.phase - b.phase);
}
