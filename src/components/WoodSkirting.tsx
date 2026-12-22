import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { woodTexture } from './woodTexture';

export const SKIRTING_DESIGNS = ['pine', 'oak', 'walnut', 'cherry', 'mahogany', 'beech', 'teak', 'wenge'] as const;
export type SkirtingDesign = typeof SKIRTING_DESIGNS[number];

type Profile = Array<[number, number]>;
interface SkirtingSpec {
  tone: string;
  /** Corte del zócalo: [saliente desde la pared, altura], de abajo arriba. */
  profile: Profile;
  /** Filete de otro tono: altura inferior, alto y saliente. */
  inlay?: { y: number; height: number; depth: number; tone: string };
}

/** Curva entre dos puntos del corte; `bulge` la abomba (+) o la hunde (-). */
const curve = ([x0, y0]: [number, number], [x1, y1]: [number, number], bulge: number): Profile =>
  Array.from({ length: 9 }, (_, k) => {
    const t = k / 8;
    const push = Math.sin(t * Math.PI) * bulge;
    return [x0 + (x1 - x0) * t + push, y0 + (y1 - y0) * t + push * 0.5];
  });

export const SKIRTINGS: Record<SkirtingDesign, SkirtingSpec> = {
  // Listón liso y bajo
  pine: { tone: '#d9a866', profile: [[0.4, 0], [0.4, 1.4], [0, 1.4]] },
  // Canto superior redondeado
  oak: { tone: '#b9803f', profile: [[0.5, 0], [0.5, 1.3], ...curve([0.5, 1.3], [0, 1.75], 0.12)] },
  // Moldura clásica en S
  walnut: { tone: '#6b4122', profile: [[0.65, 0], [0.65, 1.1], ...curve([0.65, 1.1], [0.35, 1.55], -0.1), ...curve([0.35, 1.55], [0.12, 2], 0.08), [0, 2]] },
  // Bisel recto
  cherry: { tone: '#a34a26', profile: [[0.7, 0], [0.7, 0.9], [0.15, 1.8], [0, 1.8]] },
  // Tres escalones
  mahogany: { tone: '#7d2a1c', profile: [[0.8, 0], [0.8, 0.8], [0.52, 0.8], [0.52, 1.4], [0.26, 1.4], [0.26, 2], [0, 2]] },
  // Ranuras horizontales
  beech: {
    tone: '#e0bd8c',
    profile: [
      [0.5, 0], [0.5, 0.5], [0.25, 0.58], [0.25, 0.68], [0.5, 0.76], [0.5, 1.05], [0.25, 1.13], [0.25, 1.23],
      [0.5, 1.31], [0.5, 1.7], [0, 1.7],
    ],
  },
  // Colonial alto, con base y remate
  teak: { tone: '#a5672c', profile: [[0.85, 0], [0.85, 0.5], [0.45, 0.62], [0.45, 1.9], [0.75, 2.02], [0.75, 2.25], [0, 2.4]] },
  // Moderno oscuro con filete claro
  wenge: { tone: '#3a251a', profile: [[0.5, 0], [0.5, 2], [0, 2]], inlay: { y: 1.4, height: 0.2, depth: 0.54, tone: '#d9a866' } },
};

// Las cuatro paredes de los modelos están a 74 del centro.
const WALL_DISTANCE = 74;
const TURNS = [0, 1, 2, 3].map((k) => (k * Math.PI) / 2);

/** Extruye el corte a lo largo de la pared del fondo, mirando hacia +Z. */
function extrude(profile: Profile) {
  const shape = new THREE.Shape([[0, 0] as [number, number], ...profile].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: WALL_DISTANCE * 2, bevelEnabled: false })
    .rotateY(-Math.PI / 2)
    .translate(WALL_DISTANCE, 0, -WALL_DISTANCE);
}

function woodMaterial(tone: string, seed: number) {
  const map = woodTexture(tone, seed);
  // Las UV de la extrusión van en unidades de mundo.
  map.repeat.set(1 / 2.5, 1 / 14);
  return new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.3, roughness: 0.5 });
}

/** Zócalo de madera alrededor de las cuatro paredes. */
export function WoodSkirting({ design }: { design: SkirtingDesign }) {
  const pieces = useMemo(() => {
    const { tone, profile, inlay } = SKIRTINGS[design];
    const list = [{ geometry: extrude(profile), material: woodMaterial(tone, 7) }];
    if (inlay) {
      const { y, height, depth } = inlay;
      const strip = extrude([[depth, 0], [depth, height], [0, height]]).translate(0, y, 0);
      list.push({ geometry: strip, material: woodMaterial(inlay.tone, 11) });
    }
    return list;
  }, [design]);

  useEffect(() => () => pieces.forEach(({ geometry, material }) => {
    geometry.dispose();
    material.map?.dispose();
    material.dispose();
  }), [pieces]);

  return (
    <>
      {TURNS.flatMap((turn) => pieces.map(({ geometry, material }, index) => (
        <mesh key={`${turn}_${index}`} geometry={geometry} material={material} rotation={[0, turn, 0]} />
      )))}
    </>
  );
}
