// ==========================================
// CONFIGURACIÓN DE CONSTANTES Y RANGOS
// ==========================================
export const AMBIENCE_REVERB_DEFAULTS = {
    // Parámetro: [Valor por defecto, Mínimo, Máximo]
    ROOM_SIZE: { DEFAULT: 0.40, MIN: 0.30, MAX: 0.60 },    // Multiplicador de tiempos de delay
    DECAY: { DEFAULT: 0.25, MIN: 0.1, MAX: 0.65 },   // Feedback gain (tiempo de caída)
    DAMPING: { DEFAULT: 3500, MIN: 1000, MAX: 18600 },// Filtro pasa-bajos para suavizar (Hz)
    WET_MIX: { DEFAULT: 0.08, MIN: 0.0, MAX: 0.30 },  // Mezcla discreta
    WIDE: { DEFAULT: 0.10, MIN: 0.0, MAX: 1.0 }     // Apertura estéreo
};

export class SutilAmbienceReverb {
    private ctx: AudioContext;
    public inputNode: GainNode;
    public outputNode: GainNode;

    private dryGain: GainNode;
    private wetGain: GainNode;

    // Líneas de retraso cortas para simular reflexiones tempranas (Early Reflections)
    private delayNodes: DelayNode[] = [];
    private feedbackGains: GainNode[] = [];
    private filterNodes: BiquadFilterNode[] = [];
    private panners: { panner: StereoPannerNode, basePan: number }[] = [];
    private baseDelayTimes = [0.0293, 0.0371, 0.0419, 0.0479];

    constructor(context: AudioContext) {
        this.ctx = context;

        // Nodos de entrada y salida principales
        this.inputNode = this.ctx.createGain();
        this.outputNode = this.ctx.createGain();

        // Camino Seco (Dry)
        this.dryGain = this.ctx.createGain();
        this.dryGain.gain.setValueAtTime(1.0, this.ctx.currentTime);

        // Camino Mojado (Wet)
        this.wetGain = this.ctx.createGain();
        this.wetGain.gain.setValueAtTime(AMBIENCE_REVERB_DEFAULTS.WET_MIX.DEFAULT, this.ctx.currentTime);

        // Configurar tiempos de delay primos (en segundos) para evitar resonancias metálicas

        // Crear matriz de delay para el ambiente (Parallel Comb Filters)
        this.baseDelayTimes.forEach((time, index) => {
            const delay = this.ctx.createDelay(1.0);
            delay.delayTime.setValueAtTime(time * AMBIENCE_REVERB_DEFAULTS.ROOM_SIZE.DEFAULT, this.ctx.currentTime);

            const feedback = this.ctx.createGain();
            feedback.gain.setValueAtTime(AMBIENCE_REVERB_DEFAULTS.DECAY.DEFAULT, this.ctx.currentTime);

            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(AMBIENCE_REVERB_DEFAULTS.DAMPING.DEFAULT, this.ctx.currentTime);

            const panner = this.ctx.createStereoPanner();
            const panVals = [-1.0, 1.0, -0.6, 0.6];
            panner.pan.setValueAtTime(panVals[index] * AMBIENCE_REVERB_DEFAULTS.WIDE.DEFAULT, this.ctx.currentTime);

            // Conexión del bucle individual: delay -> feedback -> filtro -> delay
            delay.connect(feedback);
            feedback.connect(filter);
            filter.connect(delay);

            // Entrada al delay
            this.inputNode.connect(delay);

            // Salida del delay al panner y luego al bus wet
            delay.connect(panner);
            panner.connect(this.wetGain);

            this.delayNodes.push(delay);
            this.feedbackGains.push(feedback);
            this.filterNodes.push(filter);
            this.panners.push({ panner, basePan: panVals[index] });
        });

        // Conectar la estructura del circuito de audio
        // 1. Ruta Dry
        this.inputNode.connect(this.dryGain);
        this.dryGain.connect(this.outputNode);

        // 2. Ruta Wet -> Salida
        this.wetGain.connect(this.outputNode);
    }

    public disconnect() {
        this.inputNode.disconnect();
        this.outputNode.disconnect();
        this.dryGain.disconnect();
        this.wetGain.disconnect();
        this.filterNodes.forEach(f => f.disconnect());
        this.delayNodes.forEach(d => d.disconnect());
        this.feedbackGains.forEach(f => f.disconnect());
        this.panners.forEach(p => p.panner.disconnect());
    }

    // ==========================================
    // MÉTODOS DE CONFIGURACIÓN DINÁMICA
    // ==========================================

    /**
     * Setea el nivel de mezcla del efecto (Wet).
     * @param value Rango sugerido: 0.0 a 0.30
     */
    public setMix(value: number) {
        const clamped = Math.max(AMBIENCE_REVERB_DEFAULTS.WET_MIX.MIN, Math.min(AMBIENCE_REVERB_DEFAULTS.WET_MIX.MAX, value));
        this.wetGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.1);
    }

    /**
     * Controla el tamaño de la sala (escala los tiempos de retardo).
     * @param value Rango sugerido: 0.5 a 2.0
     */
    public setRoomSize(value: number) {
        const clamped = Math.max(AMBIENCE_REVERB_DEFAULTS.ROOM_SIZE.MIN, Math.min(AMBIENCE_REVERB_DEFAULTS.ROOM_SIZE.MAX, value));
        this.delayNodes.forEach((delay, index) => {
            delay.delayTime.setTargetAtTime(this.baseDelayTimes[index] * clamped, this.ctx.currentTime, 0.1);
        });
    }

    /**
     * Controla el tiempo de decaimiento (ganancia de retroalimentación).
     * @param value Rango sugerido: 0.1 a 0.85
     */
    public setDecay(value: number) {
        const clamped = Math.max(AMBIENCE_REVERB_DEFAULTS.DECAY.MIN, Math.min(AMBIENCE_REVERB_DEFAULTS.DECAY.MAX, value));
        this.feedbackGains.forEach(fb => {
            fb.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.1);
        });
    }

    /**
     * Controla la apertura estéreo paneando las reflexiones de las paredes.
     * @param value Rango: 0.0 (Mono) a 1.0 (Máximo estéreo)
     */
    public setWide(value: number) {
        const clamped = Math.max(AMBIENCE_REVERB_DEFAULTS.WIDE.MIN, Math.min(AMBIENCE_REVERB_DEFAULTS.WIDE.MAX, value));
        this.panners.forEach(p => {
            p.panner.pan.setTargetAtTime(p.basePan * clamped, this.ctx.currentTime, 0.1);
        });
    }

    /**
     * Controla qué tan oscura o suave es la reverb.
     * Valores más bajos absorben más agudos, haciéndola más analógica y discreta.
     * @param hz Rango sugerido: 1000 a 8000
     */
    public setDamping(hz: number) {
        const clamped = Math.max(AMBIENCE_REVERB_DEFAULTS.DAMPING.MIN, Math.min(AMBIENCE_REVERB_DEFAULTS.DAMPING.MAX, hz));
        this.filterNodes.forEach(f => {
            f.frequency.setTargetAtTime(clamped, this.ctx.currentTime, 0.1);
        });
    }
}
