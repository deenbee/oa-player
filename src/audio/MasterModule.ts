export interface MasterUIState {
  sourceGain: number;       // -20 a 0
  limiterThreshold: number; // -12 a 0
  limiterRatio: number;     // 1 a 20
  limiterAttack: number;    // 0.001 a 0.1
  maximizerActive: boolean; // on/off
}

export type LedState = 'off' | 'green' | 'orange' | 'red';

export const LED_DECAY_FACTORS = {
  ATTACK: 1.0,  // Instantáneo
  RELEASE: 0.85 // El efecto de "caída lenta" analógica
};

export const PEAK_LEVELS = {
  LOW: -60,    // Umbral de silencio
  MEDIUM: -6,  // Inicio zona naranja
  HIGH: -0.1   // Inicio zona roja (Clipping)
};

export class MasterAudioProcessor {
  // Aquí el agente de lógica implementará los nodos:
  // sourceGainNode, analyserNode, limiterNode, makeupGainNode
}
