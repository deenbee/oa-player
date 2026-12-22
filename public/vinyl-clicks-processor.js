class VinylClicksProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.activeClicks = [];
    this.rate = typeof sampleRate !== 'undefined' ? sampleRate : 44100;
    this.samplesUntilNextClick = this.randomClickDelay();
  }

  randomClickDelay() {
    return Math.floor(this.rate * (2.5 + Math.random() * 6.5));
  }

  static get parameterDescriptors() {
    return [
      { name: 'clickVolume', defaultValue: 1.0, minValue: 1.0, maxValue: 3.0 },
      { name: 'clickPitch', defaultValue: 150, minValue: 10, maxValue: 200 },
      { name: 'isClickActive', defaultValue: 0, minValue: 0, maxValue: 1 } // <-- NUEVO CONTROL: 0 = apagado, 1 = encendido
    ];
  }

  process(inputs, outputs, parameters) {
    const output = outputs[0];
    const leftChannel = output[0];
    const rightChannel = output[1];

    if (!leftChannel || !rightChannel) return true;

    const volume = parameters.clickVolume[0];
    const pitch = parameters.clickPitch[0];
    const isActive = parameters.isClickActive[0]; // Leemos si el reproductor está activo

    // SI LA MÚSICA NO SE ESTÁ REPRODUCIENDO:
    // Vaciamos los buffers y devolvemos silencio absoluto de inmediato sin restar el contador
    if (isActive === 0) {
      if (this.activeClicks.length > 0) this.activeClicks = [];
      for (let i = 0; i < leftChannel.length; i++) {
        leftChannel[i] = 0;
        rightChannel[i] = 0;
      }
      return true;
    }

    // SI LA MÚSICA ESTÁ SONANDO (isActive === 1):
    for (let i = 0; i < leftChannel.length; i++) {

      this.samplesUntilNextClick--;

      if (this.samplesUntilNextClick <= 0) {
        // El tono se mide en muestras a 48 kHz: así suena igual a cualquier frecuencia.
        const duration = Math.floor(pitch * (this.rate / 48000) * (Math.random() * 0.45 + 0.75));
        const randomPan = (Math.random() * 1.8) - 0.9;

        this.activeClicks.push({
          samplesTotal: duration,
          samplesLeft: duration,
          amplitude: (Math.random() * 0.5 + 0.55) * volume,
          sign: Math.random() > 0.5 ? 1 : -1,
          pan: randomPan
        });

        this.samplesUntilNextClick = this.randomClickDelay();
      }

      let outL = 0;
      let outR = 0;

      for (let j = this.activeClicks.length - 1; j >= 0; j--) {
        const c = this.activeClicks[j];

        const progress = 1.0 - (c.samplesLeft / c.samplesTotal);
        const waveform = Math.sin(progress * Math.PI) * Math.exp(-progress * 2.5);
        const sampleValue = c.sign * c.amplitude * waveform;

        const panAngle = (c.pan + 1) * 0.25 * Math.PI;

        outL += sampleValue * Math.cos(panAngle);
        outR += sampleValue * Math.sin(panAngle);

        c.samplesLeft--;
        if (c.samplesLeft <= 0) {
          this.activeClicks.splice(j, 1);
        }
      }

      leftChannel[i] = outL;
      rightChannel[i] = outR;
    }

    return true;
  }
}

registerProcessor('vinyl-clicks-processor', VinylClicksProcessor);
