import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { woodTexture } from './woodTexture';

export const DECK_DESIGNS = ['dj', 'wood', 'classic', 'belt'] as const;
export type DeckDesign = typeof DECK_DESIGNS[number];

// Alto del mueble y grosor del plato, en las unidades del modelo.
const BODY_HEIGHT: Record<DeckDesign, number> = { dj: 0.5, wood: 0.95, classic: 0.42, belt: 0.32 };
// El de correa lleva un plato grueso para que se vea por fuera.
const PLATTER_HEIGHT: Record<DeckDesign, number> = { dj: 0.14, wood: 0.14, classic: 0.14, belt: 0.36 };
const PLATTER_RADIUS = 3.22;
const FOOT_HEIGHT = 0.12;
// Mueble en planta: deja sitio al plato, al brazo y a los mandos.
export const DECK_BODY = { width: 7.9, depth: 6.55, x: 0.4, z: 1.175 };
// Lámpara estroboscópica, delante a la izquierda y pegada al plato.
const LAMP = { x: -2.95, z: 3.45 };
// Destellos por segundo: lento a propósito, por seguridad fotosensible.
const LAMP_RATE = 1.8;
// Motor de la correa, en la misma esquina, y su polea.
const MOTOR = { x: -2.95, z: 3.65, radius: 0.42, pulley: 0.2 };
const BELT = { height: 0.1, width: 0.05, level: 0.2, repeats: 30 };
export const BELT_DEFAULT_COLOR = '#f26a1b';

/** El conjunto se reduce un poco con bandeja para que quepa en la vista inicial. */
export const DECK_SCALE = 0.86;
export const DECK_OFFSET_Z = -0.084;
/** Altura a la que queda el disco sobre la bandeja. */
export const deckTop = (design: DeckDesign) => FOOT_HEIGHT + BODY_HEIGHT[design] + PLATTER_HEIGHT[design];

interface TurntableDeckProps {
  design: DeckDesign;
  isPlaying: boolean;
  /** Giro del disco en rad/s: la correa va a su par. */
  discSpeed: number;
  /** Color de la correa a la vista. */
  beltColor: string;
  /** Centro del disco y eje del brazo del modelo. */
  disc: THREE.Object3D;
  pivot: THREE.Object3D;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const knob = (radius: number, h: number, x: number, y: number, z: number) => new THREE.CylinderGeometry(radius, radius * 1.05, h, 40).translate(x, y + h / 2, z);

/** Correa cerrada alrededor del plato y de la polea; u avanza a lo largo. */
function buildBelt(y: number, discX: number, discZ: number) {
  const big = PLATTER_RADIUS + 0.01;
  const small = MOTOR.pulley;
  const facing = Math.atan2(MOTOR.z - discZ, MOTOR.x - discX);
  const reach = Math.acos((big - small) / Math.hypot(MOTOR.x - discX, MOTOR.z - discZ));
  const path: Array<{ x: number; z: number; angle: number }> = [];
  const arc = (cx: number, cz: number, radius: number, from: number, to: number, steps: number) => {
    for (let i = 0; i <= steps; i += 1) {
      const angle = from + ((to - from) * i) / steps;
      path.push({ x: cx + Math.cos(angle) * radius, z: cz + Math.sin(angle) * radius, angle });
    }
  };
  // Los tramos rectos salen solos al unir los dos arcos.
  arc(discX, discZ, big, facing + reach, facing + Math.PI * 2 - reach, 160);
  arc(MOTOR.x, MOTOR.z, small, facing - reach, facing + reach, 24);
  path.push(path[0]);

  const lengths = [0];
  for (let i = 1; i < path.length; i += 1) lengths.push(lengths[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z));
  const total = lengths[lengths.length - 1];
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const half = BELT.height / 2;
  path.forEach(({ x, z, angle }, i) => {
    const outX = x + Math.cos(angle) * BELT.width;
    const outZ = z + Math.sin(angle) * BELT.width;
    // Cara exterior (dos puntos) y canto superior (otros dos).
    positions.push(outX, y - half, outZ, outX, y + half, outZ, x, y + half, z);
    const u = (lengths[i] / total) * BELT.repeats;
    uvs.push(u, 0, u, 0.6, u, 1);
    if (i === 0) return;
    const a = (i - 1) * 3;
    const b = i * 3;
    indices.push(a, a + 1, b, b, a + 1, b + 1, a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, length: total };
}

/** Goma naranja con marcas, para que se note que la correa avanza. */
function beltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 8;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

/** Tiñe la correa. Las líneas que delatan el giro son del mismo tono, más
 *  oscuras, o más claras si el color ya es oscuro. */
function paintBelt(map: THREE.Texture, color: string) {
  const canvas = map.image as HTMLCanvasElement;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const base = new THREE.Color(color);
  const isDark = 0.2126 * base.r + 0.7152 * base.g + 0.0722 * base.b < 0.06;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 8);
  ctx.fillStyle = `#${(isDark ? base.lerp(new THREE.Color('#ffffff'), 0.4) : base.multiplyScalar(0.16)).getHexString()}`;
  ctx.fillRect(0, 0, 14, 8);
  map.needsUpdate = true;
}

function buildControls(design: DeckDesign, top: number, discX: number, discZ: number) {
  const front = DECK_BODY.z + DECK_BODY.depth / 2;
  const left = DECK_BODY.x - DECK_BODY.width / 2;
  const trim = new THREE.TorusGeometry(PLATTER_RADIUS + 0.03, 0.025, 10, 128).rotateX(Math.PI / 2).translate(discX, top + 0.02, discZ);
  if (design === 'dj') {
    return {
      metal: [
        trim,
        box(0.56, 0.07, 0.5, LAMP.x, top + 0.035, 4.05),
        box(0.34, 0.09, 0.2, 3.85, top + 0.075, 2.95),
        knob(0.07, 0.12, 2.9, top, 4.1),
      ],
      dark: [
        knob(0.27, 0.3, LAMP.x, top, LAMP.z),
        box(0.2, 0.05, 0.24, -2.33, top + 0.02, 4.17), box(0.2, 0.05, 0.24, -2.05, top + 0.02, 4.17),
        box(0.44, 0.012, 2.3, 3.85, top + 0.006, 2.95),
        ...Array.from({ length: 9 }, (_, i) => box(i === 4 ? 0.16 : 0.09, 0.012, 0.02, 4.17, top + 0.006, 1.99 + i * 0.24)),
      ],
      accent: [],
    };
  }
  if (design === 'belt') {
    return {
      metal: [
        trim,
        new THREE.TorusGeometry(MOTOR.radius, 0.025, 10, 64).rotateX(Math.PI / 2).translate(MOTOR.x, top + 0.13, MOTOR.z),
        knob(0.2, 0.1, 3.75, top, front - 0.6),
      ],
      dark: [knob(MOTOR.radius, 0.12, MOTOR.x, top, MOTOR.z), box(0.03, 0.012, 0.14, 3.75, top + 0.105, front - 0.67)],
      accent: [knob(0.035, 0.02, 3.35, top, front - 0.6)],
    };
  }
  if (design === 'wood') {
    return {
      metal: [
        trim,
        knob(0.2, 0.16, left + 0.55, top, front - 0.55), knob(0.2, 0.16, 3.75, top, front - 0.55),
        box(DECK_BODY.width - 0.5, 0.03, 0.03, DECK_BODY.x, FOOT_HEIGHT + 0.14, front),
      ],
      dark: [box(0.03, 0.012, 0.14, left + 0.55, top + 0.165, front - 0.62), box(0.03, 0.012, 0.14, 3.75, top + 0.165, front - 0.62)],
      accent: [knob(0.035, 0.02, left + 0.95, top, front - 0.55)],
    };
  }
  return {
    metal: [
      trim,
      box(DECK_BODY.width - 0.1, 0.09, 0.03, DECK_BODY.x, FOOT_HEIGHT + 0.2, front),
      knob(0.17, 0.1, 3.8, top, front - 0.45), knob(0.17, 0.1, 3.8, top, front - 1),
      knob(0.24, 0.12, left + 0.55, top, front - 0.55),
    ],
    dark: [box(0.03, 0.012, 0.18, left + 0.55, top + 0.125, front - 0.62)],
    accent: [knob(0.035, 0.02, left + 0.98, top, front - 0.55)],
  };
}

const LOOK: Record<DeckDesign, { body: string; metal: string; accent: string }> = {
  dj: { body: '#a9aeb6', metal: '#d5d9df', accent: '#ff2a12' },
  wood: { body: '#ffffff', metal: '#d3a24c', accent: '#ffb347' },
  classic: { body: '#1b1c21', metal: '#c3c8cf', accent: '#46e07a' },
  belt: { body: '#ffffff', metal: '#cfd4da', accent: '#46e07a' },
};

/** Resplandor rojo de la lámpara sobre el plato. */
function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,60,30,0.95)');
    gradient.addColorStop(0.35, 'rgba(255,30,10,0.4)');
    gradient.addColorStop(1, 'rgba(255,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Bandeja del tocadiscos bajo el disco: mueble, plato y mandos, sin marcas. */
export function TurntableDeck({ design, isPlaying, discSpeed, beltColor, disc, pivot }: TurntableDeckProps) {
  const top = FOOT_HEIGHT + BODY_HEIGHT[design];
  const discX = disc.position.x;
  const discZ = disc.position.z;
  const pivotX = pivot.position.x;
  const pivotZ = pivot.position.z;
  const lampTime = useRef(0);
  const pulleyRef = useRef<THREE.Group>(null);
  const beltSpeed = useRef(0);
  const platterHeight = PLATTER_HEIGHT[design];

  const geometry = useMemo(() => {
    const controls = buildControls(design, top, discX, discZ);
    const merge = (items: THREE.BufferGeometry[]) => {
      if (!items.length) return null;
      const merged = mergeGeometries(items);
      items.forEach((item) => item.dispose());
      return merged;
    };
    const feet = [-1, 1].flatMap((sx) => [-1, 1].map((sz) =>
      new THREE.CylinderGeometry(0.4, 0.34, FOOT_HEIGHT, 32).translate(DECK_BODY.x + sx * (DECK_BODY.width / 2 - 0.65), FOOT_HEIGHT / 2, DECK_BODY.z + sz * (DECK_BODY.depth / 2 - 0.65))));
    return {
      body: new RoundedBoxGeometry(DECK_BODY.width, BODY_HEIGHT[design], DECK_BODY.depth, 4, 0.07).translate(DECK_BODY.x, FOOT_HEIGHT + BODY_HEIGHT[design] / 2, DECK_BODY.z),
      platter: new THREE.CylinderGeometry(PLATTER_RADIUS, PLATTER_RADIUS, platterHeight, 128).translate(discX, top + platterHeight / 2, discZ),
      metal: merge(controls.metal),
      // La peana del brazo salva la altura del plato.
      dark: merge([...controls.dark, ...feet, knob(0.52, platterHeight + 0.012, pivotX, top, pivotZ)]),
      accent: merge(controls.accent),
    };
  }, [design, top, platterHeight, discX, discZ, pivotX, pivotZ]);
  useEffect(() => () => Object.values(geometry).forEach((item) => item?.dispose()), [geometry]);

  const wood = useMemo(() => {
    const map = woodTexture('#7a4522', 11);
    // La veta corre a lo ancho del mueble.
    map.center.set(0.5, 0.5);
    map.rotation = Math.PI / 2;
    map.repeat.set(1.5, 1);
    return map;
  }, []);
  const maple = useMemo(() => {
    const map = woodTexture('#c8965a', 23);
    map.center.set(0.5, 0.5);
    map.rotation = Math.PI / 2;
    return map;
  }, []);
  const belt = useMemo(() => {
    if (design !== 'belt') return null;
    const { geometry: band, length } = buildBelt(top + BELT.level, discX, discZ);
    const map = beltTexture();
    const pulley = MOTOR.pulley;
    return {
      band, map, length,
      material: new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.45, roughness: 0.7, side: THREE.DoubleSide }),
      // Polea con pestaña y tres marcas que delatan el giro.
      pulley: mergeGeometries([
        new THREE.CylinderGeometry(pulley, pulley, 0.2, 40).translate(0, 0.2, 0),
        new THREE.CylinderGeometry(pulley + 0.07, pulley + 0.07, 0.03, 40).translate(0, 0.3, 0),
      ]),
      marks: mergeGeometries([0, 1, 2].map((i) => new THREE.BoxGeometry(0.15, 0.02, 0.07).translate(0.15, 0.32, 0).rotateY((i * Math.PI * 2) / 3))),
    };
  }, [design, top, discX, discZ]);
  useEffect(() => () => {
    if (!belt) return;
    [belt.band, belt.map, belt.material, belt.pulley, belt.marks].forEach((item) => item.dispose());
  }, [belt]);
  useEffect(() => {
    if (belt) paintBelt(belt.map, beltColor);
  }, [belt, beltColor]);
  const lamp = useMemo(() => ({
    dome: new THREE.SphereGeometry(0.17, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    glow: new THREE.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2),
    map: glowTexture(),
  }), []);
  const materials = useMemo(() => ({
    body: new THREE.MeshStandardMaterial({ roughness: 0.42 }),
    metal: new THREE.MeshStandardMaterial({ metalness: 0.4, roughness: 0.28, emissiveIntensity: 0.22 }),
    dark: new THREE.MeshStandardMaterial({ color: '#141519', emissive: '#141519', emissiveIntensity: 0.4, roughness: 0.55 }),
    accent: new THREE.MeshStandardMaterial({ color: '#0c0c0c', emissiveIntensity: 1.4 }),
    lamp: new THREE.MeshStandardMaterial({ color: '#3a0500', emissive: '#ff2408', emissiveIntensity: 0.3, roughness: 0.3 }),
    glow: new THREE.MeshBasicMaterial({ map: lamp.map, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  }), [lamp]);
  useEffect(() => () => {
    wood.dispose();
    maple.dispose();
    lamp.dome.dispose();
    lamp.glow.dispose();
    lamp.map.dispose();
    Object.values(materials).forEach((item) => item.dispose());
  }, [wood, maple, lamp, materials]);

  useEffect(() => {
    const look = LOOK[design];
    const map = design === 'wood' ? wood : design === 'belt' ? maple : null;
    materials.body.map = map;
    materials.body.emissiveMap = map;
    materials.body.color.set(look.body);
    materials.body.emissive.set(look.body);
    materials.body.emissiveIntensity = design === 'dj' ? 0.12 : 0.25;
    materials.body.needsUpdate = true;
    materials.metal.color.set(look.metal);
    materials.metal.emissive.set(look.metal);
    materials.accent.emissive.set(look.accent);
  }, [design, wood, maple, materials]);

  useFrame((_, delta) => {
    if (belt) {
      const dt = Math.min(delta, 0.05);
      // Arranca y frena con inercia.
      beltSpeed.current = THREE.MathUtils.damp(beltSpeed.current, isPlaying ? discSpeed * PLATTER_RADIUS : 0, 5, dt);
      belt.map.offset.x = (belt.map.offset.x - (beltSpeed.current * dt * BELT.repeats) / belt.length) % 1;
      // A la mitad de su giro real: más rápido parecería ir hacia atrás.
      if (pulleyRef.current) pulleyRef.current.rotation.y -= (beltSpeed.current * dt) / MOTOR.pulley / 2;
    }
    if (design !== 'dj') return;
    lampTime.current += Math.min(delta, 0.05);
    // Parpadea con la música sonando; en pausa queda tenue y fija.
    const pulse = isPlaying ? (0.5 + 0.5 * Math.sin(lampTime.current * Math.PI * 2 * LAMP_RATE)) ** 2 : 0;
    materials.lamp.emissiveIntensity = 0.35 + pulse * 2.4;
    materials.glow.opacity = 0.12 + pulse * 0.88;
  });

  return (
    <group>
      <mesh geometry={geometry.body} material={materials.body} />
      <mesh geometry={geometry.platter} material={[design === 'classic' ? materials.dark : materials.metal, materials.dark, materials.dark]} />
      {geometry.metal && <mesh geometry={geometry.metal} material={materials.metal} />}
      {geometry.dark && <mesh geometry={geometry.dark} material={materials.dark} />}
      {geometry.accent && <mesh geometry={geometry.accent} material={materials.accent} />}
      {belt && (
        <>
          <mesh geometry={belt.band} material={belt.material} />
          <group ref={pulleyRef} position={[MOTOR.x, top, MOTOR.z]}>
            <mesh geometry={belt.pulley} material={materials.metal} />
            <mesh geometry={belt.marks} material={materials.dark} />
          </group>
        </>
      )}
      {design === 'dj' && (
        <>
          <mesh geometry={lamp.dome} material={materials.lamp} position={[LAMP.x, top + 0.3, LAMP.z]} />
          <mesh geometry={lamp.glow} material={materials.glow} position={[LAMP.x + 0.45, top + platterHeight + 0.03, LAMP.z - 0.36]} />
        </>
      )}
    </group>
  );
}
