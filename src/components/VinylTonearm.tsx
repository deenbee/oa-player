import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CARTRIDGES } from './CartridgeSelector';
import type { DiscWarp } from './discWarp';
import { woodTexture } from './woodTexture';

export const ARM_DESIGNS = ['curved', 'straight', 'wood'] as const;
export type ArmDesign = typeof ARM_DESIGNS[number];

interface VinylTonearmProps {
  /** Curvo en S, recto tipo DJ o de madera con herrajes de latón. */
  design: ArmDesign;
  /** Nodo Tonearm_Pivot del modelo (extras.length: distancia del eje a la aguja). */
  pivot: THREE.Object3D;
  /** Id de la cápsula elegida en OA Player. */
  cartridge: string;
  /** Emulación de vinilo encendida; apagada, la cápsula se ve dorada. */
  vinylActive: boolean;
  isPlaying: boolean;
  /** Avance de la pista, de 0 a 1; en radios online se queda en 0. */
  progress: React.MutableRefObject<number>;
  /** Disco (extras.warpRadius: su radio) y radio de la etiqueta. */
  disc: THREE.Object3D;
  labelRadius: number;
  /** Balanceo del disco: la aguja sigue su superficie. */
  warp: DiscWarp;
}

const ARM_MATERIALS = ['metal', 'dark', 'glow', 'wood'] as const;
const INACTIVE_COLOR = '#d9a520';
// Altura del eje del brazo; al pausar se levanta girando sobre él.
const AXIS_Y = 0.62;
const LIFT_ANGLE = 0.06;

/** Perfil lateral extruido a lo ancho (eje Z) y centrado. */
function profile(points: Array<[number, number]>, width: number) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, {
    depth: width - 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 2,
  }).translate(0, 0, -(width - 0.04) / 2);
}

// Las mismas dos familias que los iconos del selector: rectangular con frente
// inclinado (tipo AT95) y tallada en punta (tipo 2M). x = 0 es la aguja.
function buildBody(isATStyle: boolean) {
  return isATStyle
    ? {
      body: profile([[-0.62, 0.46], [0, 0.46], [0.14, 0.17], [-0.62, 0.17]], 0.4),
      trim: new THREE.BoxGeometry(0.6, 0.05, 0.43).translate(-0.3, 0.3, 0),
      needle: profile([[-0.2, 0.17], [0.08, 0.17], [0.03, 0.09], [-0.12, 0.09]], 0.2),
    }
    : {
      body: profile([[-0.6, 0.46], [0.2, 0.46], [0.13, 0.26], [0, 0.12], [-0.3, 0.16], [-0.52, 0.26]], 0.42),
      trim: new THREE.BoxGeometry(0.76, 0.05, 0.45).translate(-0.2, 0.41, 0),
      needle: profile([[-0.22, 0.16], [0.02, 0.14], [0.02, 0.08], [-0.08, 0.08]], 0.2),
    };
}

type ArmParts = Partial<Record<'metal' | 'dark' | 'glow' | 'wood', THREE.BufferGeometry>>;

/** Piezas del brazo por material: las fijas y las que suben con la aguja. */
function buildArm(design: ArmDesign, length: number): { still: ArmParts; moving: ArmParts } {
  const post = (top: number, bottom: number, h: number, y: number) => new THREE.CylinderGeometry(top, bottom, h, 48).translate(0, y, 0);
  // Cilindro a lo largo del brazo, centrado en x.
  const along = (radius: number, h: number, x: number, end = radius) => new THREE.CylinderGeometry(end, radius, h, 32).rotateZ(-Math.PI / 2).translate(x, AXIS_Y, 0);
  const ring = (radius: number, y: number) => new THREE.TorusGeometry(radius, 0.018, 10, 64).rotateX(Math.PI / 2).translate(0, y, 0);
  const tube = (points: Array<[number, number, number]>, radius: number) =>
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 48, radius, 14);
  // La uña va por fuera, del lado contrario al centro del disco.
  const finger = new THREE.CylinderGeometry(0.018, 0.018, 0.26, 10).rotateX(Math.PI / 2).translate(length - 0.2, 0.52, -0.27);
  const shell = (w: number, d: number) => new THREE.BoxGeometry(w, 0.05, d).translate(length - 0.28, 0.505, 0);
  const base = post(0.46, 0.5, 0.12, 0.06);
  const merge = (groups: Partial<Record<keyof ArmParts, THREE.BufferGeometry[]>>) => Object.fromEntries(
    Object.entries(groups).map(([key, items]) => {
      const merged = mergeGeometries(items);
      items.forEach((item) => item.dispose());
      return [key, merged];
    })) as ArmParts;

  if (design === 'straight') {
    return {
      still: merge({
        dark: [base, post(0.3, 0.34, 0.16, 0.2)],
        metal: [ring(0.36, 0.14), post(0.12, 0.14, 0.4, 0.4)],
        glow: [ring(0.43, 0.125)],
      }),
      moving: merge({
        // Tubo recto y fino, con aro de cardán y contrapeso ancho en dos piezas.
        metal: [
          tube([[-0.7, AXIS_Y + 0.02, 0], [length * 0.5, 0.59, 0], [length - 0.5, 0.535, 0]], 0.036),
          new THREE.TorusGeometry(0.25, 0.035, 12, 48).rotateY(Math.PI / 2).translate(0, AXIS_Y, 0),
          along(0.235, 0.05, -0.41), finger,
        ],
        dark: [along(0.13, 0.26, 0.02), along(0.235, 0.26, -0.58), along(0.06, 0.2, length - 0.78), shell(0.84, 0.36)],
      }),
    };
  }
  if (design === 'wood') {
    return {
      still: merge({
        metal: [base, ring(0.3, 0.13), post(0.13, 0.22, 0.46, 0.33)],
        dark: [post(0.33, 0.35, 0.05, 0.14)],
      }),
      moving: merge({
        // Vara de madera que se afina hacia la cápsula.
        wood: [along(0.13, length * 0.62, length * 0.31, 0.085), new THREE.BoxGeometry(0.86, 0.09, 0.3).translate(length - 0.3, 0.525, 0)],
        metal: [
          along(0.145, 0.07, 0.24), along(0.1, 0.08, length * 0.62),
          tube([[length * 0.62, AXIS_Y, 0], [length * 0.75, 0.6, 0], [length - 0.68, 0.54, 0]], 0.04),
          along(0.05, 0.8, -0.35), along(0.23, 0.14, -0.42), along(0.19, 0.14, -0.58), along(0.15, 0.14, -0.74), finger,
        ],
        dark: [new THREE.BoxGeometry(0.24, 0.24, 0.36).translate(0, AXIS_Y, 0)],
      }),
    };
  }
  return {
    still: merge({ dark: [base], glow: [ring(0.4, 0.125)], metal: [post(0.17, 0.2, 0.5, 0.35)] }),
    moving: merge({
      dark: [new THREE.BoxGeometry(0.3, 0.2, 0.34).translate(0, AXIS_Y, 0), along(0.19, 0.3, -0.58)],
      metal: [
        tube([[0, AXIS_Y, 0], [length * 0.3, 0.62, 0], [length * 0.6, 0.6, -0.12], [length * 0.8, 0.57, -0.08], [length - 0.55, 0.53, 0]], 0.045),
        along(0.045, 0.7, -0.35), shell(0.8, 0.3), finger,
      ],
    }),
  };
}

/** Brazo del tocadiscos sobre el disco, con la cápsula elegida en OA Player. */
export function VinylTonearm({ design, pivot, cartridge, vinylActive, isPlaying, progress, disc, labelRadius, warp }: VinylTonearmProps) {
  const armRef = useRef<THREE.Group>(null);
  const turnRef = useRef<THREE.Group>(null);
  const yaw = useRef<number | null>(null);
  const lift = useRef(isPlaying ? 0 : LIFT_ANGLE);
  const length = Number(pivot.userData.length) || 3.9;
  // Geometría del plato: la aguja recorre del borde hasta justo antes de la etiqueta.
  const toCenterX = disc.position.x - pivot.position.x;
  const toCenterZ = disc.position.z - pivot.position.z;
  const centerDistance = Math.hypot(toCenterX, toCenterZ);
  const outerRadius = (Number(disc.userData.warpRadius) || 2.9) * 0.94;
  const innerRadius = labelRadius + 0.24;
  const yawFor = (done: number) => {
    const radius = outerRadius + (innerRadius - outerRadius) * done;
    const cos = (centerDistance ** 2 + length ** 2 - radius ** 2) / (2 * centerDistance * length);
    return Math.acos(THREE.MathUtils.clamp(cos, -1, 1)) - Math.atan2(toCenterZ, toCenterX);
  };
  const selected = CARTRIDGES.find((item) => item.id === cartridge) ?? CARTRIDGES[0];
  const isATStyle = ['retro', 'green', 'silver'].includes(selected.id);

  const arm = useMemo(() => buildArm(design, length), [design, length]);
  const head = useMemo(() => buildBody(isATStyle), [isATStyle]);
  const tip = useMemo(() => new THREE.ConeGeometry(0.025, 0.09, 12).rotateX(Math.PI).translate(-0.02, 0.05, 0), []);

  const grain = useMemo(() => woodTexture('#a8622c', 5), []);
  const materials = useMemo(() => ({
    wood: new THREE.MeshStandardMaterial({ map: grain, emissive: '#ffffff', emissiveMap: grain, emissiveIntensity: 0.3, roughness: 0.4 }),
    metal: new THREE.MeshStandardMaterial({ color: '#dfe3e8', emissive: '#aab4c0', emissiveIntensity: 0.3, metalness: 0.4, roughness: 0.25 }),
    dark: new THREE.MeshStandardMaterial({ color: '#25262b', emissive: '#25262b', emissiveIntensity: 0.4, roughness: 0.45 }),
    glow: new THREE.MeshStandardMaterial({ color: '#1a0800', emissive: '#ff5200', emissiveIntensity: 1.2 }),
    body: new THREE.MeshStandardMaterial({ roughness: 0.3 }),
    trim: new THREE.MeshStandardMaterial({ roughness: 0.35 }),
  }), [grain]);

  useEffect(() => () => [arm.still, arm.moving].forEach((parts) => Object.values(parts).forEach((item) => item.dispose())), [arm]);
  useEffect(() => () => Object.values(head).forEach((item) => item.dispose()), [head]);
  useEffect(() => () => {
    tip.dispose();
    grain.dispose();
    Object.values(materials).forEach((item) => item.dispose());
  }, [tip, grain, materials]);

  // Latón en el brazo de madera; acero en los demás.
  useEffect(() => {
    materials.metal.color.set(design === 'wood' ? '#e0b25a' : '#dfe3e8');
    materials.metal.emissive.set(design === 'wood' ? '#9a6f22' : '#aab4c0');
  }, [materials, design]);

  useEffect(() => {
    const color = vinylActive ? selected.color : INACTIVE_COLOR;
    const trim = vinylActive ? selected.border ?? '#2b2b30' : '#6b4a08';
    materials.body.color.set(color);
    materials.body.emissive.set(color);
    // El dorado brilla como metal; los colores van un poco encendidos.
    materials.body.emissiveIntensity = vinylActive ? 0.35 : 0.25;
    materials.body.metalness = vinylActive ? 0.1 : 0.45;
    materials.trim.color.set(trim);
    materials.trim.emissive.set(trim);
    materials.trim.emissiveIntensity = 0.35;
  }, [materials, selected, vinylActive]);

  useFrame((_, delta) => {
    const step = Math.min(delta, 0.05);
    lift.current = THREE.MathUtils.damp(lift.current, isPlaying ? 0 : LIFT_ANGLE, 4, step);
    // Va a su surco con suavidad al cambiar de pista o adelantar.
    const target = yawFor(progress.current);
    yaw.current = yaw.current === null ? target : THREE.MathUtils.damp(yaw.current, target, 4, step);
    if (turnRef.current) turnRef.current.rotation.y = yaw.current;
    const needleX = pivot.position.x + Math.cos(yaw.current) * length;
    const needleZ = pivot.position.z - Math.sin(yaw.current) * length;
    if (armRef.current) armRef.current.rotation.z = lift.current + Math.asin(warp.heightAt(needleX, needleZ) / length);
  });

  return (
    <group ref={turnRef} position={pivot.position}>
      {ARM_MATERIALS.map((key) => arm.still[key] && <mesh key={key} geometry={arm.still[key]} material={materials[key]} />)}
      {/* El giro se hace en el eje del brazo, no en el suelo */}
      <group ref={armRef} position={[0, AXIS_Y, 0]}>
        <group position={[0, -AXIS_Y, 0]}>
          {ARM_MATERIALS.map((key) => arm.moving[key] && <mesh key={key} geometry={arm.moving[key]} material={materials[key]} />)}
          <group position={[length, 0, 0]}>
            <mesh geometry={head.body} material={materials.body} />
            <mesh geometry={head.trim} material={materials.trim} />
            <mesh geometry={head.needle} material={materials.dark} />
            <mesh geometry={tip} material={materials.metal} />
          </group>
        </group>
      </group>
    </group>
  );
}
