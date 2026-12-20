export type EqMode = 10 | 16 | 32;

export const EQ_PRESETS: Record<string, number[]> = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  pop: [2, 1, 0, -1, -2, -2, -1, 0, 1, 2],
  rock: [4, 3, 2, 0, -1, -1, 0, 2, 3, 4],
  jazz: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3],
  classical: [3, 2, 1, 0, 0, 0, -1, -1, -2, -3],
  dance: [4, 3, 0, 2, 3, 1, 0, 0, 3, 4],
  electronic: [4, 2, 0, 1, 1, 0, 1, 2, 4, 5],
  bassBoost: [5, 4, 3, 2, 0, 0, 0, 0, 0, 0],
  trebleBoost: [0, 0, 0, 0, 0, 0, 2, 3, 4, 5],
  vocal: [-2, -2, -1, 1, 3, 3, 2, 1, -1, -2],
  techno: [5, 4, 3, 1, 0, -1, 0, 2, 4, 6],
  house: [4, 3, 2, 1, 0, 0, 1, 2, 3, 4],
  disco: [2, 3, 4, 2, 0, -1, 1, 3, 4, 3],
  vaporwave: [4, 3, 3, 2, 1, 0, -1, -2, -3, -4],
  chill: [2, 2, 1, 0, 0, 0, 0, 1, 1, 1]
};

export const EQ_FREQUENCIES: Record<EqMode, number[]> = {
  10: [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000],
  16: [25, 40, 63, 100, 160, 250, 400, 630, 1000, 1600, 2500, 4000, 6300, 10000, 12500, 16000],
  32: [16, 20, 25, 31, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000]
};

export const formatEqFrequency = (frequency: number) => {
  if (typeof frequency !== 'number' || isNaN(frequency)) return '--';
  if (frequency >= 1000) {
    const value = frequency / 1000;
    return `${Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1)}K`;
  }
  return frequency.toString();
}

export const resampleEqGains = (gains: number[], fromMode: EqMode, toMode: EqMode) => {
  const fromFrequencies = EQ_FREQUENCIES[fromMode];
  const toFrequencies = EQ_FREQUENCIES[toMode];
  if (gains.length === toFrequencies.length && fromMode === toMode) return [...gains];

  return toFrequencies.map(frequency => {
    const logFrequency = Math.log(frequency);
    let upperIndex = fromFrequencies.findIndex(sourceFrequency => Math.log(sourceFrequency) >= logFrequency);
    if (upperIndex <= 0) return gains[0] ?? 0;
    if (upperIndex === -1) return gains[gains.length - 1] ?? 0;

    const lowerIndex = upperIndex - 1;
    const lowerFrequency = Math.log(fromFrequencies[lowerIndex]);
    const upperFrequency = Math.log(fromFrequencies[upperIndex]);
    const ratio = (logFrequency - lowerFrequency) / (upperFrequency - lowerFrequency);
    const lowerGain = gains[lowerIndex] ?? 0;
    const upperGain = gains[upperIndex] ?? 0;
    return Number((lowerGain + (upperGain - lowerGain) * ratio).toFixed(2));
  });
}
