import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

interface CityTrafficProps {
  /** Nodos Traffic_Lane_* del modelo (extras: direction 1/-1 y speed). */
  lanes: THREE.Object3D[];
  artist: string;
  isPlaying: boolean;
}

type Part = 'body' | 'box' | 'dark' | 'glass' | 'front' | 'rear';

interface VehicleKind {
  parts: Record<Part, THREE.BufferGeometry>;
  /** Cartel con el artista, uno por lado. */
  sign: { width: number; height: number; x: number; y: number; z: number };
  background: string;
  ink: string;
}

// Recorrido: de -HALF_ROAD a +HALF_ROAD, siempre antes de los edificios del fondo.
const HALF_ROAD = 38;
const VEHICLES_PER_LANE = 4;
const FADE_LENGTH = 3;
const FONT = "'Segoe UI', 'Ubuntu', 'Noto Sans', sans-serif";
const BODY_COLORS = ['#e8590c', '#1c7ed6', '#c2255c', '#2f9e44', '#7048e8', '#f1f3f5'];

const box = (w: number, h: number, d: number, x: number, y: number, z = 0) =>
  new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const wheels = (xs: number[], radius: number, track: number) =>
  xs.flatMap((x) => [-1, 1].map((side) =>
    new THREE.CylinderGeometry(radius, radius, 0.12, 18).rotateX(Math.PI / 2).translate(x, radius, side * track)));
const lamps = (x: number, y: number, z: number) => [-1, 1].map((side) => box(0.04, 0.1, 0.16, x, y, side * z));

/** Une las piezas de un mismo material para dibujarlas de una vez. */
function merge(parts: Record<Part, THREE.BufferGeometry[]>) {
  return Object.fromEntries(Object.entries(parts).map(([name, list]) => {
    const merged = mergeGeometries(list);
    list.forEach((item) => item.dispose());
    return [name, merged];
  })) as Record<Part, THREE.BufferGeometry>;
}

// Los vehículos miran hacia +X, con las ruedas en y = 0.
function buildKinds(): VehicleKind[] {
  return [
    { // Camión
      parts: merge({
        body: [box(0.72, 0.68, 0.8, 1.2, 0.54), box(0.3, 0.12, 0.74, 1.1, 0.94)],
        box: [box(2.45, 0.92, 0.86, -0.42, 0.76)],
        dark: [box(3.1, 0.12, 0.7, -0.05, 0.24), ...wheels([-1.35, -0.95, 1.15], 0.18, 0.36)],
        glass: [box(0.03, 0.28, 0.66, 1.56, 0.68), box(0.34, 0.26, 0.82, 1.3, 0.69)],
        front: lamps(1.57, 0.34, 0.28),
        rear: lamps(-1.65, 0.4, 0.32),
      }),
      sign: { width: 2.4, height: 0.86, x: -0.42, y: 0.76, z: 0.436 },
      background: '#fff4e0',
      ink: '#1c1008',
    },
    { // Autobús
      parts: merge({
        body: [box(3.1, 0.9, 0.86, 0, 0.65)],
        box: [box(2.5, 0.06, 0.6, 0, 1.13)],
        dark: [box(2.9, 0.1, 0.74, 0, 0.18), ...wheels([-1, 1.05], 0.18, 0.38)],
        glass: [box(2.8, 0.24, 0.88, 0, 0.93), box(0.03, 0.42, 0.74, 1.55, 0.82)],
        front: lamps(1.56, 0.36, 0.3),
        rear: lamps(-1.56, 0.4, 0.32),
      }),
      sign: { width: 2.9, height: 0.52, x: 0, y: 0.53, z: 0.436 },
      background: '#141019',
      ink: '#ffd43b',
    },
    { // Taxi con cartel luminoso
      parts: merge({
        body: [box(1.8, 0.28, 0.76, 0, 0.3), box(0.85, 0.05, 0.62, -0.08, 0.7)],
        box: [box(1.34, 0.44, 0.1, -0.08, 0.96)],
        dark: [box(0.1, 0.06, 0.1, -0.4, 0.74), box(0.1, 0.06, 0.1, 0.24, 0.74), ...wheels([-0.56, 0.56], 0.15, 0.34)],
        glass: [box(0.95, 0.26, 0.66, -0.08, 0.56)],
        front: lamps(0.91, 0.32, 0.26),
        rear: lamps(-0.91, 0.32, 0.26),
      }),
      sign: { width: 1.3, height: 0.4, x: -0.08, y: 0.96, z: 0.056 },
      background: '#ffd43b',
      ink: '#1c1008',
    },
  ];
}

/** Escribe el artista lo más grande que entre; si es muy largo, recorta con "…". */
function drawSign(canvas: HTMLCanvasElement, text: string, background: string, ink: string) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#e8590c';
  ctx.fillRect(0, height * 0.92, width, height * 0.08);

  const maxWidth = width * 0.92;
  let size = height * 0.62;
  const setFont = () => { ctx.font = `800 ${size}px ${FONT}`; };
  setFont();
  const natural = ctx.measureText(text).width;
  if (natural > maxWidth) {
    size = Math.max(height * 0.22, (size * maxWidth) / natural);
    setFont();
  }
  let label = text;
  const chars = Array.from(text);
  while (chars.length > 1 && ctx.measureText(label).width > maxWidth + 1) {
    chars.pop();
    label = `${chars.join('').trimEnd()}…`;
  }
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, height * 0.48);
}

/** Tráfico de City: camiones, autobuses y taxis con el nombre del artista. */
export function CityTraffic({ lanes, artist, isPlaying }: CityTrafficProps) {
  const maxAnisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());
  const vehicleRefs = useRef<Array<THREE.Group | null>>([]);
  const distance = useRef(0);
  const pace = useRef(0);

  const kinds = useMemo(buildKinds, []);
  const materials = useMemo(() => ({
    bodies: BODY_COLORS.map((color) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.22, roughness: 0.35, metalness: 0.2 })),
    box: new THREE.MeshStandardMaterial({ color: '#ced4da', emissive: '#ced4da', emissiveIntensity: 0.12, roughness: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: '#0b0b0e', roughness: 0.7 }),
    glass: new THREE.MeshStandardMaterial({ color: '#101820', emissive: '#9bd4ff', emissiveIntensity: 0.35, roughness: 0.15 }),
    front: new THREE.MeshBasicMaterial({ color: '#fff6d8', toneMapped: false }),
    rear: new THREE.MeshBasicMaterial({ color: '#ff2a1f', toneMapped: false }),
  }), []);
  const signs = useMemo(() => kinds.map(({ sign }) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = Math.round((1024 * sign.height) / sign.width);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = maxAnisotropy;
    return {
      geometry: new THREE.PlaneGeometry(sign.width, sign.height),
      material: new THREE.MeshBasicMaterial({ map, toneMapped: false }),
      map,
    };
  }), [kinds, maxAnisotropy]);

  useEffect(() => () => kinds.forEach(({ parts }) => Object.values(parts).forEach((item) => item.dispose())), [kinds]);
  useEffect(() => () => Object.values(materials).flat().forEach((item) => item.dispose()), [materials]);
  useEffect(() => () => signs.forEach((item) => {
    item.geometry.dispose();
    item.material.dispose();
    item.map.dispose();
  }), [signs]);

  useEffect(() => {
    const text = artist.trim() || 'OA PLAYER';
    signs.forEach(({ map }, index) => {
      drawSign(map.image as HTMLCanvasElement, text, kinds[index].background, kinds[index].ink);
      map.needsUpdate = true;
    });
  }, [signs, kinds, artist]);

  // Reparto fijo: separación regular con un pequeño desfase para que no parezca
  // un desfile. Dentro de un carril todos van a la misma velocidad y no chocan.
  const vehicles = useMemo(() => lanes.flatMap((lane, laneIndex) =>
    Array.from({ length: VEHICLES_PER_LANE }, (_, slot) => {
      const id = laneIndex * VEHICLES_PER_LANE + slot;
      return {
        key: `${lane.name}_${slot}`,
        lane,
        direction: lane.userData.direction === -1 ? -1 : 1,
        speed: Number(lane.userData.speed) || 3,
        kind: (slot + laneIndex) % kinds.length,
        color: (id * 5 + laneIndex) % BODY_COLORS.length,
        offset: (slot + laneIndex * 0.37 + ((id * 7) % 5) * 0.06) * ((HALF_ROAD * 2) / VEHICLES_PER_LANE),
      };
    })), [lanes, kinds]);

  useFrame((_, delta) => {
    const step = Math.min(delta, 0.05);
    // Al pausar la música frenan suavemente; al reanudar vuelven a arrancar.
    pace.current = THREE.MathUtils.damp(pace.current, isPlaying ? 1 : 0, 2.5, step);
    distance.current += pace.current * step;
    vehicles.forEach(({ lane, direction, speed, offset }, index) => {
      const group = vehicleRefs.current[index];
      if (!group) return;
      const travelled = (offset + distance.current * speed) % (HALF_ROAD * 2);
      group.position.set(lane.position.x + direction * (travelled - HALF_ROAD), lane.position.y, lane.position.z);
      // Crecen y encogen en los extremos para que no aparezcan de golpe.
      const edge = Math.min(travelled, HALF_ROAD * 2 - travelled) / FADE_LENGTH;
      group.scale.setScalar(THREE.MathUtils.clamp(edge, 0.001, 1));
    });
  });

  return (
    <>
      {vehicles.map(({ key, direction, kind, color }, index) => {
        const { parts, sign } = kinds[kind];
        return (
          <group key={key} ref={(node) => { vehicleRefs.current[index] = node; }} rotation={[0, direction === 1 ? 0 : Math.PI, 0]}>
            <mesh geometry={parts.body} material={materials.bodies[color]} />
            <mesh geometry={parts.box} material={materials.box} />
            <mesh geometry={parts.dark} material={materials.dark} />
            <mesh geometry={parts.glass} material={materials.glass} />
            <mesh geometry={parts.front} material={materials.front} />
            <mesh geometry={parts.rear} material={materials.rear} />
            <mesh geometry={signs[kind].geometry} material={signs[kind].material} position={[sign.x, sign.y, sign.z]} />
            <mesh geometry={signs[kind].geometry} material={signs[kind].material} position={[sign.x, sign.y, -sign.z]} rotation={[0, Math.PI, 0]} />
          </group>
        );
      })}
    </>
  );
}
