// Repeating sequence that keeps neighboring tiles in different tones
// at every breakpoint of the mosaic's fixed rhythm.
export const TONES = [
  "ink", "blue", "paper", "cream", "ink",
  "blue", "paper", "ink", "cream", "blue",
  "paper", "ink", "blue", "cream", "paper",
];

export const toneAt = (index) => TONES[index % TONES.length];
