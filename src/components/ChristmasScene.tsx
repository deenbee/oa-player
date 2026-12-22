import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RAINBOW_GLSL, advanceLed, type LedUniforms } from './ledLights';

/** Del 1 de diciembre al 6 de enero (Reyes), según el reloj del equipo. */
export function isChristmasSeason(date: Date) {
  const month = date.getMonth();
  return month === 11 || (month === 0 && date.getDate() <= 6);
}

/** Se revisa cada minuto: el visor puede quedar abierto al cambiar el día. */
export function useChristmasSeason() {
  const [active, setActive] = useState(() => isChristmasSeason(new Date()));
  useEffect(() => {
    const timer = window.setInterval(() => setActive(isChristmasSeason(new Date())), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return active;
}

/** Árbol navideño para la cabecera del visor. */
export function ChristmasIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect x="10.5" y="19" width="3" height="4" rx="0.6" fill="#8d5524" />
      <path d="M12 3.5 17 10h-2.4l4 5H16l4 5H4l4-5H5.4l4-5H7z" fill="#2f9e44" />
      <path d="m12 .8 1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3z" fill="#ffd43b" />
      <circle cx="10" cy="10.6" r="1.1" fill="#ff6b6b" />
      <circle cx="14" cy="13.6" r="1.1" fill="#ffd43b" />
      <circle cx="9.2" cy="16.8" r="1.1" fill="#4dabf7" />
      <circle cx="15" cy="18" r="1.1" fill="#ff6b6b" />
    </svg>
  );
}

interface ChristmasSceneProps {
  analyserNode: AnalyserNode | null;
  isPlaying: boolean;
  /** Lugar marcado por el modelo (Santa_Anchor). Sin él, delante y a la izquierda. */
  anchor: THREE.Object3D | null;
}

const DEFAULT_POSITION: [number, number, number] = [-3.95, 0.02, 1.5];
const DEFAULT_SCALE = 0.85;
const LIGHT_COLORS = ['#ff1414', '#ffa800', '#0a6cff', '#ff2fb3'];
const FFT_BINS = 1024;

type Point = [number, number, number];
const at = (geometry: THREE.BufferGeometry, [x, y, z]: Point) => geometry.translate(x, y, z);
const box = (w: number, h: number, d: number, p: Point) => at(new THREE.BoxGeometry(w, h, d), p);
const ball = (r: number, p: Point, scale: Point = [1, 1, 1]) =>
  at(new THREE.SphereGeometry(r, 24, 18).scale(...scale), p);
const cone = (r: number, h: number, p: Point) => at(new THREE.ConeGeometry(r, h, 32), p);
/** Cápsula entre dos puntos, para brazos y piernas. */
const limb = (from: Point, to: Point, radius: number) => {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const direction = b.clone().sub(a);
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
  return new THREE.CapsuleGeometry(radius, direction.length(), 6, 16)
    .applyQuaternion(turn)
    .translate(...a.add(b).multiplyScalar(0.5).toArray());
};
const join = (parts: THREE.BufferGeometry[]) => {
  // Las piezas extruidas no llevan índice; las demás sí: se igualan para unirlas.
  const flat = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const merged = mergeGeometries(flat);
  [...parts, ...flat].forEach((part) => part.dispose());
  return merged;
};

const EAR_Y = 0.18;
const TREE_X = -0.72;
const SANTA_X = 0.62;
// Pisos del árbol: radio, altura y base.
const TIERS = [[0.66, 0.78, 0.24], [0.54, 0.68, 0.66], [0.41, 0.58, 1.05], [0.27, 0.46, 1.42]] as const;
const treeRadius = (y: number) =>
  Math.max(0, ...TIERS.map(([r, h, base]) => (y >= base && y <= base + h ? r * (1 - (y - base) / h) : 0)));

function buildScene() {
  // Guirnalda de luces en espiral, repartida entre los cuatro colores.
  const lights: THREE.BufferGeometry[][] = LIGHT_COLORS.map(() => []);
  for (let k = 0; k < 52; k += 1) {
    const t = k / 51;
    const y = 0.3 + 1.42 * t;
    const angle = t * Math.PI * 2 * 5.5;
    const r = treeRadius(y) + 0.012;
    lights[k % 4].push(at(new THREE.SphereGeometry(0.038, 12, 10), [TREE_X + Math.cos(angle) * r, y, Math.sin(angle) * r]));
  }

  const star = new THREE.Shape();
  for (let k = 0; k < 10; k += 1) {
    const r = k % 2 ? 0.065 : 0.155, a = (k / 10) * Math.PI * 2 + Math.PI / 2;
    if (k) star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  star.closePath();

  return {
    lights: lights.map(join),
    star: new THREE.ExtrudeGeometry(star, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2 })
      .translate(TREE_X, 1.95, -0.02),
    leaves: join(TIERS.map(([r, h, base]) => cone(r, h, [TREE_X, base + h / 2, 0]))),
    wood: at(new THREE.CylinderGeometry(0.09, 0.11, 0.28, 16), [TREE_X, 0.14, 0]),
    // Cuerpo de Papá Noel, sentado en un regalo y mirando hacia +Z.
    red: join([
      ball(0.4, [SANTA_X, 0.86, 0], [1, 1.12, 0.88]),
      limb([SANTA_X - 0.19, 0.58, 0.12], [SANTA_X - 0.23, 0.56, 0.5], 0.135),
      limb([SANTA_X + 0.19, 0.58, 0.12], [SANTA_X + 0.23, 0.56, 0.5], 0.135),
      limb([SANTA_X - 0.23, 0.56, 0.5], [SANTA_X - 0.24, 0.26, 0.54], 0.115),
      limb([SANTA_X + 0.23, 0.56, 0.5], [SANTA_X + 0.24, 0.26, 0.54], 0.115),
      // Un brazo descansa en la rodilla y el otro sujeta el auricular.
      limb([SANTA_X - 0.32, 1.08, 0], [SANTA_X - 0.5, 0.84, 0.16], 0.1),
      limb([SANTA_X - 0.5, 0.84, 0.16], [SANTA_X - 0.31, 0.75, 0.42], 0.09),
      limb([SANTA_X + 0.32, 1.08, 0], [SANTA_X + 0.62, 1.06, 0.08], 0.1),
      limb([SANTA_X + 0.62, 1.06, 0.08], [SANTA_X + 0.43, 1.33, 0.09], 0.09),
      box(0.26, 0.2, 0.26, [-0.2, 0.12, 0.62]),
    ]),
    white: join([
      box(0.1, 0.5, 0.05, [SANTA_X, 0.92, 0.345]),
      at(new THREE.TorusGeometry(0.115, 0.045, 10, 24).rotateX(Math.PI / 2), [SANTA_X - 0.24, 0.25, 0.54]),
      at(new THREE.TorusGeometry(0.115, 0.045, 10, 24).rotateX(Math.PI / 2), [SANTA_X + 0.24, 0.25, 0.54]),
      ball(0.105, [SANTA_X - 0.34, 0.76, 0.38], [1, 0.8, 1]),
      ball(0.105, [SANTA_X + 0.45, 1.3, 0.09], [1, 0.8, 1]),
    ]),
    black: join([
      at(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 32).scale(1, 1, 0.9), [SANTA_X, 0.76, 0]),
      ball(0.13, [SANTA_X - 0.24, 0.1, 0.62], [0.85, 0.75, 1.35]),
      ball(0.13, [SANTA_X + 0.24, 0.1, 0.62], [0.85, 0.75, 1.35]),
      ball(0.085, [SANTA_X - 0.27, 0.72, 0.48]),
      ball(0.085, [SANTA_X + 0.37, 1.41, 0.08]),
    ]),
    gold: join([
      box(0.17, 0.15, 0.04, [SANTA_X, 0.76, 0.365]),
      box(0.12, 0.505, 0.71, [SANTA_X, 0.2525, -0.04]),
      box(0.86, 0.505, 0.12, [SANTA_X, 0.2525, -0.04]),
      box(0.06, 0.225, 0.265, [-0.2, 0.1125, 0.62]),
      box(0.265, 0.225, 0.06, [-0.2, 0.1125, 0.62]),
      box(0.07, 0.285, 0.345, [-1.05, 0.1425, 0.6]),
      box(0.345, 0.285, 0.07, [-1.05, 0.1425, 0.6]),
    ]),
    green: box(0.85, 0.5, 0.7, [SANTA_X, 0.25, -0.04]),
    blue: box(0.34, 0.28, 0.34, [-1.05, 0.14, 0.6]),
    // La cabeza va aparte, centrada en el cuello, para poder moverla.
    headSkin: join([ball(0.23, [0, 0.18, 0]), ball(0.04, [0, 0.17, 0.235])]),
    headWhite: join([
      ball(0.22, [0, 0.03, 0.1], [1, 1.15, 0.75]),
      ball(0.085, [-0.075, 0.115, 0.22], [1.15, 0.55, 0.6]),
      ball(0.085, [0.075, 0.115, 0.22], [1.15, 0.55, 0.6]),
      ball(0.035, [-0.085, 0.265, 0.2], [1.3, 0.5, 0.6]),
      ball(0.035, [0.085, 0.265, 0.2], [1.3, 0.5, 0.6]),
      at(new THREE.TorusGeometry(0.2, 0.05, 12, 32).rotateX(Math.PI / 2), [0, 0.325, 0]),
      ball(0.065, [0.27, 0.62, -0.02]),
    ]),
    headRed: join([
      new THREE.ConeGeometry(0.2, 0.34, 28).translate(0, 0.17, 0).rotateZ(-0.35).translate(0, 0.32, 0),
      limb([0.09, 0.55, 0], [0.22, 0.6, -0.01], 0.055),
    ]),
    headBlack: join([
      ball(0.024, [-0.085, 0.215, 0.205]),
      ball(0.024, [0.085, 0.215, 0.205]),
      // Auriculares: diadema por delante del gorro y dos copas.
      new THREE.TorusGeometry(0.285, 0.026, 10, 40, Math.PI).rotateX(0.62).translate(0, 0.18, 0),
      ...[-1, 1].map((side) =>
        new THREE.CylinderGeometry(0.115, 0.115, 0.09, 28).rotateZ(Math.PI / 2).translate(side * 0.265, 0.18, 0)),
    ]),
    // Aro grueso en el borde de cada copa, para que se vea también de frente.
    headGlow: join([-1, 1].flatMap((side) => [
      new THREE.TorusGeometry(0.108, 0.024, 14, 48).rotateY(Math.PI / 2).translate(side * 0.3, EAR_Y, 0),
      new THREE.CircleGeometry(0.105, 48).rotateY((side * Math.PI) / 2).translate(side * 0.313, EAR_Y, 0),
    ])),
  };
}

/** Aro de luces de los auriculares: recorre los colores como los parlantes LED. */
function headphoneMaterial() {
  return new THREE.ShaderMaterial({
    toneMapped: false,
    uniforms: { hue: { value: 0 }, power: { value: 0.6 } },
    vertexShader: `
      varying vec2 point;
      void main() {
        // Plano de la copa, con el centro a la altura de las orejas.
        point = vec2(position.z, position.y - ${EAR_Y.toFixed(2)});
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 point;
      uniform float hue;
      uniform float power;
      ${RAINBOW_GLSL}
      void main() {
        vec3 light = rainbow(hue + atan(point.y, point.x) / 6.28318);
        // Encendido en el aro; hacia el centro de la copa se apaga.
        float ring = exp(-max(0.09 - length(point), 0.0) * 45.0);
        vec3 color = mix(vec3(0.05), light * (0.35 + 0.65 * power), ring);
        gl_FragColor = vec4(pow(color, vec3(2.2)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

const GLINT_SECONDS = 1.1;

/** Destello de cuatro puntas para la estrella del árbol. */
function glintTexture() {
  const size = 128, c = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const glow = ctx.createRadialGradient(c, c, 0, c, c, c * 0.55);
    glow.addColorStop(0, 'rgba(255,250,225,1)');
    glow.addColorStop(0.25, 'rgba(255,225,130,0.55)');
    glow.addColorStop(1, 'rgba(255,200,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#fffbe8';
    for (let k = 0; k < 4; k += 1) {
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate((k * Math.PI) / 2);
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(0, -c);
      ctx.lineTo(4, 0);
      ctx.fill();
      ctx.restore();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

const PART_MATERIALS = [
  ['leaves', 'green'], ['wood', 'wood'], ['star', 'star'], ['red', 'red'], ['white', 'white'],
  ['black', 'black'], ['gold', 'gold'], ['green', 'gift'], ['blue', 'blue'],
] as const;
const HEAD_MATERIALS = [
  ['headSkin', 'skin'], ['headWhite', 'white'], ['headRed', 'red'], ['headBlack', 'black'], ['headGlow', 'glow'],
] as const;

/** Papá Noel con auriculares, sentado junto a un árbol de Navidad. */
export function ChristmasScene({ analyserNode, isPlaying, anchor }: ChristmasSceneProps) {
  const spectrum = useRef(new Uint8Array(FFT_BINS));
  const headRef = useRef<THREE.Group>(null);
  const level = useRef(0);
  const beat = useRef(0);
  const glintRef = useRef<THREE.Sprite>(null);
  // Segundos hasta el próximo destello; en negativo, el tiempo que lleva encendido.
  const nextGlint = useRef(3);

  const geometry = useMemo(buildScene, []);
  const materials = useMemo(() => {
    // Un poco de emisión para que se vean también en las escenas oscuras.
    const matte = (color: string, glow = 0.18, roughness = 0.75) =>
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness });
    return {
      green: matte('#1f7a3a', 0.25),
      gift: matte('#2b8a3e'),
      wood: matte('#7a4a21'),
      red: matte('#d6202a', 0.25),
      white: matte('#fbf7f0', 0.25, 0.9),
      black: matte('#17171b', 0.1, 0.4),
      gold: matte('#f2b01e', 0.35, 0.35),
      blue: matte('#1c7ed6', 0.2),
      skin: matte('#f0b592', 0.2),
      star: new THREE.MeshStandardMaterial({ color: '#ffd43b', emissive: '#ffc21a', emissiveIntensity: 1.2 }),
      glow: headphoneMaterial(),
    };
  }, []);
  const lightMaterials = useMemo(() => LIGHT_COLORS.map((color) =>
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1 })), []);

  const glint = useMemo(() => new THREE.SpriteMaterial({
    map: glintTexture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, opacity: 0,
  }), []);
  useEffect(() => () => {
    glint.map?.dispose();
    glint.dispose();
  }, [glint]);

  useEffect(() => () => {
    Object.values(geometry).flat().forEach((item) => item.dispose());
    Object.values(materials).forEach((item) => item.dispose());
    lightMaterials.forEach((item) => item.dispose());
  }, [geometry, materials, lightMaterials]);

  useFrame(({ clock }, delta) => {
    const step = Math.min(delta, 0.05);
    let target = 0;
    if (isPlaying && analyserNode) {
      analyserNode.getByteFrequencyData(spectrum.current);
      // Pico de los graves, aprox. de 40 a 130 Hz.
      target = Math.pow(Math.max(...spectrum.current.subarray(2, 7)) / 255, 2);
    }
    level.current = THREE.MathUtils.damp(level.current, target, target > level.current ? 22 : 6, step);

    // Mueve la cabeza al ritmo mientras suena la música y se queda quieto en pausa.
    if (isPlaying) beat.current += step;
    if (headRef.current) {
      headRef.current.rotation.z = Math.sin(beat.current * 3.2) * 0.07;
      headRef.current.rotation.x = 0.04 + level.current * 0.12;
    }
    advanceLed(materials.glow.uniforms as LedUniforms, delta, isPlaying, level.current);
    lightMaterials.forEach((material, index) => {
      // Cada color se prende y se apaga del todo, por turnos y sin parpadeo brusco.
      const wave = THREE.MathUtils.smoothstep(Math.sin(clock.elapsedTime * 2 + (index * Math.PI) / 2), -0.25, 0.25);
      material.emissiveIntensity = wave * (1 + level.current * 0.3);
      material.color.set(LIGHT_COLORS[index]).multiplyScalar(0.12 + 0.88 * wave);
    });

    // La estrella destella de vez en cuando, cada 4 a 9 segundos.
    nextGlint.current -= step;
    if (nextGlint.current < -GLINT_SECONDS) nextGlint.current = 4 + Math.random() * 5;
    const flash = nextGlint.current < 0 ? Math.sin((-nextGlint.current / GLINT_SECONDS) * Math.PI) : 0;
    materials.star.emissiveIntensity = 1 + flash * 1.4;
    glint.opacity = flash;
    glint.rotation = nextGlint.current * 0.5;
    if (glintRef.current) {
      glintRef.current.visible = flash > 0;
      glintRef.current.scale.setScalar(0.3 + flash * 0.8);
    }
  });

  const position: Point = anchor ? [anchor.position.x, anchor.position.y, anchor.position.z] : DEFAULT_POSITION;

  return (
    <group position={position} rotation={[0, 0.25, 0]} scale={anchor?.userData.scale ?? DEFAULT_SCALE}>
      {PART_MATERIALS.map(([part, material]) => (
        <mesh key={part} geometry={geometry[part]} material={materials[material]} />
      ))}
      {geometry.lights.map((item, index) => (
        <mesh key={index} geometry={item} material={lightMaterials[index]} />
      ))}
      <sprite ref={glintRef} material={glint} position={[TREE_X, 1.95, 0.12]} visible={false} />
      <group ref={headRef} position={[SANTA_X, 1.24, 0.02]}>
        {HEAD_MATERIALS.map(([part, material]) => (
          <mesh key={part} geometry={geometry[part]} material={materials[material]} />
        ))}
      </group>
    </group>
  );
}
