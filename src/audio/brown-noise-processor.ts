export const generateBrownNoiseBuffer = (ctx: AudioContext, durationSeconds = 2, channels = 2) => {
  const sampleRate = ctx.sampleRate;
  const bufferSize = Math.floor(sampleRate * durationSeconds);
  const buffer = ctx.createBuffer(channels, bufferSize, sampleRate);

  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c);
    let lastOut = 0.0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + (0.02 * white)) / 1.02;
      lastOut = data[i];
      data[i] *= 3.5;
    }
  }

  return buffer;
};
