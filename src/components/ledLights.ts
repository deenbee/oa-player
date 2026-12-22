import * as THREE from 'three';

/** Color del arcoíris para un tono de 0 a 1 (GLSL). */
export const RAINBOW_GLSL = `
      vec3 rainbow(float h) {
        return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
      }`;

export interface LedUniforms {
  [name: string]: THREE.IUniform;
  hue: THREE.IUniform<number>;
  power: THREE.IUniform<number>;
}

/** Los colores avanzan despacio y sin saltos; los graves (0 a 1) solo dan más brillo. */
export function advanceLed({ hue, power }: LedUniforms, delta: number, isPlaying: boolean, bass: number) {
  const step = Math.min(delta, 0.05);
  hue.value = (hue.value + step * (isPlaying ? 0.12 : 0.04)) % 1;
  power.value = THREE.MathUtils.damp(power.value, isPlaying ? 0.7 + Math.min(bass, 1) * 0.3 : 0.45, 5, step);
}
