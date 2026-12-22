import * as THREE from 'three';

/**
 * Textura de madera con la veta a lo largo de V, repetible sin costuras en V.
 * El azar es fijo para que no cambie entre aperturas.
 */
export function woodTexture(base: string, seed = 7) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 512);
    let state = seed;
    const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
    for (let k = 0; k < 90; k += 1) {
      const x = random() * 256;
      const sway = 3 + random() * 9;
      ctx.strokeStyle = random() < 0.6
        ? `rgba(40,18,4,${0.1 + random() * 0.26})`
        : `rgba(255,205,145,${0.06 + random() * 0.16})`;
      ctx.lineWidth = 0.6 + random() * 3;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + sway, 170, x - sway, 340, x, 512);
      ctx.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}
