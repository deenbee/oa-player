import * as THREE from 'three';

/**
 * Disco alabeado: queda inclinado respecto a su propio eje, así que al girar un
 * borde sube y baja una vez por vuelta, como en un tocadiscos real.
 */
export class DiscWarp {
  /** Inclinación del disco sin su giro, para la etiqueta fija. */
  readonly tilt = new THREE.Quaternion();
  /** Cuánto sube el centro para que el borde más bajo no atraviese el suelo. */
  lift = 0;
  private readonly center = new THREE.Vector3();
  private readonly normal = new THREE.Vector3(0, 1, 0);
  private readonly unspin = new THREE.Quaternion();
  private angle = 0;

  /** Avanza hacia los grados pedidos y coloca el disco según su giro actual. */
  update(disc: THREE.Object3D, degrees: number, delta: number) {
    const baseY: number = disc.userData.baseY ??= disc.position.y;
    this.angle = THREE.MathUtils.damp(this.angle, THREE.MathUtils.degToRad(degrees), 4, delta);
    disc.rotation.set(this.angle, disc.rotation.y, 0, 'YXZ');
    this.lift = Math.sin(this.angle) * (Number(disc.userData.warpRadius) || 0);
    disc.position.y = baseY + this.lift;

    this.center.copy(disc.position);
    this.normal.set(0, 1, 0).applyQuaternion(disc.quaternion);
    this.tilt.copy(disc.quaternion).multiply(this.unspin.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -disc.rotation.y));
  }

  /** Altura que gana la superficie en un punto (x, z) respecto al disco plano. */
  heightAt(x: number, z: number) {
    return this.lift - (this.normal.x * (x - this.center.x) + this.normal.z * (z - this.center.z)) / this.normal.y;
  }
}
