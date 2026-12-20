// ==========================================
// CONFIGURACIÓN DE CONSTANTES Y RANGOS
// ==========================================
export const AMBIENCE_REVERB_DEFAULTS = {
    // Parámetro: [Valor por defecto, Mínimo, Máximo]
    ROOM_SIZE: { DEFAULT: 0.4, MIN: 0.1, MAX: 0.8 },   // Controla el tiempo de feedback
    DAMPING:   { DEFAULT: 3500, MIN: 1000, MAX: 8000 }, // Filtro pasa-bajos para suavizar (Hz)
    WET_MIX:   { DEFAULT: 0.08, MIN: 0.0, MAX: 0.30 }   // Mezcla discreta (8% por defecto)
};

export class SutilAmbienceReverb {
    private ctx: AudioContext;
    public inputNode: GainNode;
    public outputNode: GainNode;
    
    private dryGain: GainNode;
    private wetGain: GainNode;
    private filterNode: BiquadFilterNode;
    
    // Líneas de retraso cortas para simular reflexiones tempranas (Early Reflections)
    private delayNodes: DelayNode[] = [];
    private feedbackGains: GainNode[] = [];

    private isBypassed = false;
    private currentMix = AMBIENCE_REVERB_DEFAULTS.WET_MIX.DEFAULT;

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
        this.wetGain.gain.setValueAtTime(this.currentMix, this.ctx.currentTime);

        // Filtro de amortiguación (Damping) para suavizar agudos
        this.filterNode = this.ctx.createBiquadFilter();
        this.filterNode.type = 'lowpass';
        this.filterNode.frequency.setValueAtTime(AMBIENCE_REVERB_DEFAULTS.DAMPING.DEFAULT, this.ctx.currentTime);

        // Configurar tiempos de delay asimétricos (en segundos) para evitar resonancias fijas
        // Tiempos cortos = sala pequeña/corta distancia
        const delayTimes = [0.029, 0.037, 0.041, 0.047]; 
        
        // Crear matriz de delay para el ambiente
        delayTimes.forEach((time) => {
            const delay = this.ctx.createDelay();
            delay.delayTime.setValueAtTime(time, this.ctx.currentTime);

            const feedback = this.ctx.createGain();
            // El feedback define el Room Size
            feedback.gain.setValueAtTime(AMBIENCE_REVERB_DEFAULTS.ROOM_SIZE.DEFAULT, this.ctx.currentTime);

            // Conexión en bucle de feedback: delay -> feedback -> filtro -> delay
            delay.connect(feedback);
            feedback.connect(this.filterNode);
            
            this.delayNodes.push(delay);
            this.feedbackGains.push(feedback);
        });

        // Conectar la estructura del circuito de audio
        // 1. Ruta Dry
        this.inputNode.connect(this.dryGain);
        this.dryGain.connect(this.outputNode);

        // 2. Ruta Wet
        this.inputNode.connect(this.filterNode);
        this.delayNodes.forEach(delay => this.filterNode.connect(delay));
        this.filterNode.connect(this.wetGain);
        this.wetGain.connect(this.outputNode);
    }

    public getInputNode(): AudioNode {
        return this.inputNode;
    }

    public connect(destination: AudioNode) {
        this.outputNode.connect(destination);
    }

    public disconnect() {
        this.inputNode.disconnect();
        this.dryGain.disconnect();
        this.filterNode.disconnect();
        this.delayNodes.forEach(delay => delay.disconnect());
        this.feedbackGains.forEach(fb => fb.disconnect());
        this.wetGain.disconnect();
        this.outputNode.disconnect();
    }

    public setBypass(bypass: boolean) {
        this.isBypassed = bypass;
        this.updateWetMix();
    }

    private updateWetMix() {
        if (this.isBypassed) {
            this.wetGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
        } else {
            this.wetGain.gain.setTargetAtTime(this.currentMix, this.ctx.currentTime, 0.1);
        }
    }

    // ==========================================
    // MÉTODOS DE CONFIGURACIÓN DINÁMICA
    // ==========================================

    /**
     * Setea el nivel de mezcla del efecto (Wet).
     * @param value Rango sugerido: 0.0 a 0.30
     */
    public setMix(value: number) {
        this.currentMix = Math.max(AMBIENCE_REVERB_DEFAULTS.WET_MIX.MIN, Math.min(AMBIENCE_REVERB_DEFAULTS.WET_MIX.MAX, value));
        this.updateWetMix();
    }

    /**
     * Controla el tamaño de la sala (duración interna del rebote sutil).
     * @param value Rango sugerido: 0.1 a 0.8
     */
    public setRoomSize(value: number) {
        const clamped = Math.max(AMBIENCE_REVERB_DEFAULTS.ROOM_SIZE.MIN, Math.min(AMBIENCE_REVERB_DEFAULTS.ROOM_SIZE.MAX, value));
        this.feedbackGains.forEach(fb => {
            fb.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.1);
        });
    }

    /**
     * Controla qué tan oscura o suave es la reverb.
     * Valores más bajos absorben más agudos, haciéndola más analógica y discreta.
     * @param hz Rango sugerido: 1000 a 8000
     */
    public setDamping(hz: number) {
        const clamped = Math.max(AMBIENCE_REVERB_DEFAULTS.DAMPING.MIN, Math.min(AMBIENCE_REVERB_DEFAULTS.DAMPING.MAX, hz));
        this.filterNode.frequency.setTargetAtTime(clamped, this.ctx.currentTime, 0.1);
    }
}
