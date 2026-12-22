import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RAINBOW_GLSL, advanceLed, type LedUniforms } from './ledLights';
import { woodTexture } from './woodTexture';

export const SPEAKER_DESIGNS = ['tower', 'monitor', 'vintage', 'vanthot', 'vanthotWhite', 'nearfield', 'led', 'energy'] as const;
export type SpeakerDesign = typeof SPEAKER_DESIGNS[number];
export const SPEAKER_FINISHES = ['dark', 'wood', 'custom'] as const;
export type SpeakerFinish = typeof SPEAKER_FINISHES[number];

interface HifiSpeakersProps {
  analyserNode: AnalyserNode | null;
  isPlaying: boolean;
  /** Nodo Speaker_Anchor: sitio de la caja derecha; la izquierda es su reflejo. */
  anchor: THREE.Object3D;
  /** Desplazamiento extra hacia fuera cuando hay más barras. */
  spread: number;
  design: SpeakerDesign;
  finish: SpeakerFinish;
  color: string;
  /** Recorrido de los conos: 0 quietos, 1 normal, 2 el doble. */
  sensitivity: number;
}

type Part = 'cabinet' | 'dark' | 'metal' | 'accent';
interface Driver { x: number; y: number; radius: number; cone: string; /** Color de la cúpula, si no es el del cono. */ cap?: string }
interface Design {
  parts: Record<Part, THREE.BufferGeometry>;
  /** Altavoces de cono, los que se mueven con la música. */
  drivers: Driver[];
  front: number;
  /** Marca impresa en el frente. */
  badge?: { text: string; color: string; x?: number; y: number; z?: number; width: number };
  /** Altura del centro de la rejilla con luces LED. */
  ledY?: number;
  /** Cuerpo cilíndrico de tela, en lugar de una rejilla plana. */
  tube?: { radius: number; height: number };
}

const FFT_BINS = 1024;
/** Medidas de un altavoz sobre el frente de la caja. El borde del cono va fijo al
 *  aro y solo se mueve el centro, que nunca pasa de la altura del aro. */
function driverDepth(radius: number) {
  const rim = THREE.MathUtils.clamp(radius * 0.32, 0.07, 0.1);
  return { rim, lip: rim * 0.85, rest: 0.018, reach: rim * 0.62 - 0.018, cap: rim * 0.35 };
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** Aro de un altavoz, mirando hacia +Z. */
const ring = (x: number, y: number, z: number, radius: number) =>
  new THREE.TorusGeometry(radius, radius * 0.09, 12, 48).translate(x, y, z);
const disc = (x: number, y: number, z: number, radius: number, depth = 0.03) =>
  new THREE.CylinderGeometry(radius, radius, depth, 40).rotateX(Math.PI / 2).translate(x, y, z);
const dome = (x: number, y: number, z: number, radius: number) =>
  new THREE.SphereGeometry(radius, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(x, y, z);

function merge(parts: Record<Part, THREE.BufferGeometry[]>) {
  return Object.fromEntries(Object.entries(parts).map(([name, list]) => {
    const merged = mergeGeometries(list);
    list.forEach((item) => item.dispose());
    return [name, merged];
  })) as Record<Part, THREE.BufferGeometry>;
}

/** Rótulo de la marca. */
function badgeTexture(text: string, color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = "700 128px 'Segoe UI', 'Ubuntu', 'Noto Sans', sans-serif";
    ctx.fillText(text, 512, 84, 1000);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Rejilla negra con un ocho de luces LED que va recorriendo los colores. */
function ledMaterial() {
  return new THREE.ShaderMaterial({
    toneMapped: false,
    uniforms: { hue: { value: 0 }, power: { value: 0.6 } },
    vertexShader: `
      varying vec2 point;
      void main() {
        point = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 point;
      uniform float hue;
      uniform float power;
      ${RAINBOW_GLSL}
      void main() {
        float top = length(point - vec2(0.0, 0.46));
        float bottom = length(point + vec2(0.0, 0.46));
        // Contorno exterior de los dos aros, fundidos en el centro.
        float a = top - 0.43;
        float b = bottom - 0.43;
        float mixer = clamp(0.5 + 0.5 * (b - a) / 0.16, 0.0, 1.0);
        float outer = mix(b, a, mixer) - 0.16 * mixer * (1.0 - mixer);
        float hole = 0.3 - min(top, bottom);
        float edge = max(outer, hole);
        float soft = max(fwidth(edge), 0.004);
        float band = 1.0 - smoothstep(-soft, soft, edge);
        float glow = exp(-max(edge, 0.0) * 13.0) * 0.4;
        // Trama de la rejilla; de lejos se funde para que no parpadee.
        vec2 cell = point * 34.0;
        float dots = smoothstep(0.42, 0.3, length(fract(cell) - 0.5));
        dots = mix(dots, 0.3, smoothstep(0.25, 0.6, max(fwidth(cell.x), fwidth(cell.y))));
        vec3 light = rainbow(hue + point.y * 0.42 + point.x * 0.3);
        vec3 color = mix(vec3(0.13, 0.135, 0.15), vec3(0.03), dots);
        color += light * glow * power;
        color = mix(color, light * (0.35 + 0.65 * power) * (1.0 - dots * 0.18), band);
        gl_FragColor = vec4(pow(color, vec3(2.2)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Cilindro de tela con un aro de luz arriba y otro abajo, de celeste a magenta. */
function tubeMaterial(height: number) {
  return new THREE.ShaderMaterial({
    toneMapped: false,
    uniforms: { hue: { value: 0 }, power: { value: 0.6 }, fabric: { value: new THREE.Color('#2a2b31') }, ring: { value: height / 2 - 0.1 } },
    vertexShader: `
      varying vec3 point;
      varying vec3 facing;
      void main() {
        point = position;
        facing = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 point;
      varying vec3 facing;
      uniform float hue;
      uniform float power;
      uniform float ring;
      uniform vec3 fabric;
      void main() {
        float angle = atan(point.x, point.z);
        // Trama de la tela; de lejos se funde para que no parpadee.
        vec2 cell = vec2(angle * 28.0, point.y * 40.0);
        // El ángulo salta en la espalda del cilindro: se mide sin él.
        float size = max(fwidth(cell.y), length(fwidth(point.xz)) * 44.0);
        float weave = sin(cell.x * 3.14159) * sin(cell.y * 3.14159);
        weave = mix(0.5 + 0.5 * weave, 0.5, smoothstep(0.3, 0.8, size));
        float shade = 0.35 + 0.65 * max(facing.z, 0.0);
        vec3 color = pow(fabric, vec3(1.0 / 2.2)) * (0.55 + 0.6 * weave) * shade;
        // De celeste a magenta pasando por el azul, girando alrededor.
        float turn = 0.5 + 0.5 * sin(angle + hue * 6.28318);
        vec3 light = mix(mix(vec3(0.1, 0.85, 1.0), vec3(0.25, 0.3, 1.0), smoothstep(0.0, 0.45, turn)), vec3(1.0, 0.15, 0.9), smoothstep(0.4, 0.85, turn));
        float away = abs(abs(point.y) - ring);
        float soft = max(fwidth(point.y), 0.004);
        color += light * exp(-away * 11.0) * 0.55 * power;
        float band = 1.0 - smoothstep(0.035 - soft, 0.035 + soft, away);
        float core = 1.0 - smoothstep(0.0, 0.03, away);
        color = mix(color, mix(light, vec3(1.0), core * 0.55) * (0.4 + 0.6 * power), band);
        gl_FragColor = vec4(pow(min(color, 1.0), vec3(2.2)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

function buildDesign(design: SpeakerDesign): Design {
  if (design === 'tower') {
    // Columna estrecha de tres vías con dos graves.
    const front = 0.45;
    const drivers = [
      { x: 0, y: 0.72, radius: 0.3, cone: '#26272c' },
      { x: 0, y: 1.42, radius: 0.3, cone: '#26272c' },
      { x: 0, y: 2.04, radius: 0.2, cone: '#3a3c43' },
    ];
    return {
      front, drivers,
      parts: merge({
        cabinet: [box(0.86, 2.75, 0.9, 0, 1.495, 0)],
        dark: [box(1.06, 0.08, 1.08, 0, 0.08, 0), disc(0, 2.52, front, 0.16), ...drivers.map((d) => disc(d.x, d.y, front, d.radius))],
        metal: [...drivers.map((d) => ring(d.x, d.y, front + 0.015, d.radius)), ring(0, 2.52, front + 0.015, 0.16), dome(0, 2.52, front + 0.01, 0.07)],
        accent: [box(0.22, 0.035, 0.02, 0, 0.27, front)],
      }),
    };
  }
  if (design === 'monitor') {
    // Monitor de estudio sobre pie, con el cono claro.
    const front = 0.42;
    const drivers = [{ x: 0, y: 1.62, radius: 0.36, cone: '#f1f3f5' }];
    return {
      front, drivers,
      parts: merge({
        cabinet: [box(1.02, 1.5, 0.84, 0, 1.87, 0)],
        dark: [
          box(0.95, 0.07, 0.85, 0, 0.035, 0), box(0.2, 1.02, 0.24, 0, 0.58, -0.05), box(0.85, 0.06, 0.7, 0, 1.09, 0),
          disc(0, 1.62, front, 0.36), disc(-0.12, 2.33, front, 0.17), disc(0.33, 2.33, front, 0.08),
        ],
        metal: [ring(0, 1.62, front + 0.015, 0.36), ring(-0.12, 2.33, front + 0.015, 0.17), dome(-0.12, 2.33, front + 0.01, 0.075)],
        accent: [box(0.16, 0.03, 0.02, 0.33, 1.22, front)],
      }),
    };
  }
  if (design === 'vanthot') {
    // Torre de dos vías: laterales de madera, frente negro y dos graves amarillos.
    const front = 0.56;
    const drivers = [
      { x: 0, y: 0.83, radius: 0.37, cone: '#f5d90a', cap: '#17181c' },
      { x: 0, y: 1.72, radius: 0.37, cone: '#f5d90a', cap: '#17181c' },
    ];
    const side = 0.515;
    const corners = [[-0.42, 0.2], [0.42, 0.2], [-0.42, 2.72], [0.42, 2.72]];
    return {
      front, drivers,
      badge: { text: 'OA VanThot', color: '#e4e7ec', y: 0.27, width: 0.62 },
      parts: merge({
        cabinet: [box(1.02, 2.72, 1, 0, 1.46, 0)],
        dark: [
          box(1.03, 2.73, 0.06, 0, 1.46, front - 0.035), box(0.9, 0.1, 0.9, 0, 0.05, 0),
          ...drivers.map((d) => new THREE.TorusGeometry(d.radius * 0.97, 0.045, 14, 48).translate(d.x, d.y, front + 0.01)),
          disc(0, 2.41, front + 0.005, 0.24, 0.02), dome(0, 2.41, front + 0.015, 0.085),
          // Mandos en el lateral, como en una caja activa.
          box(0.02, 0.72, 0.26, side, 2.2, 0.1),
        ],
        metal: [
          ...drivers.map((d) => new THREE.TorusGeometry(d.radius * 1.09, 0.008, 8, 64).translate(d.x, d.y, front)),
          new THREE.TorusGeometry(0.245, 0.007, 8, 64).translate(0, 2.41, front + 0.012),
          new THREE.TorusGeometry(0.1, 0.009, 8, 40).translate(0, 2.41, front + 0.018),
          ...corners.map(([x, y]) => disc(x, y, front, 0.022, 0.015)),
          ...[1.98, 2.2, 2.42].map((y) => new THREE.CylinderGeometry(0.06, 0.065, 0.07, 28).rotateZ(Math.PI / 2).translate(side + 0.04, y, 0.1)),
        ],
        accent: [disc(0.36, 0.27, front, 0.012, 0.015)],
      }),
    };
  }
  if (design === 'vanthotWhite') {
    // La misma torre lacada entera en blanco, con los altavoces negros a la vista.
    const front = 0.56;
    const drivers = [
      { x: 0, y: 0.84, radius: 0.36, cone: '#f5d90a', cap: '#17181c' },
      { x: 0, y: 1.73, radius: 0.36, cone: '#f5d90a', cap: '#17181c' },
    ];
    const side = 0.53;
    return {
      front, drivers,
      badge: { text: 'OA VanThot', color: '#17181c', y: 0.25, width: 0.56 },
      parts: merge({
        cabinet: [new RoundedBoxGeometry(1.06, 2.76, 1.08, 4, 0.05).translate(0, 1.44, front - 0.545)],
        dark: [
          box(0.9, 0.08, 0.9, 0, 0.04, 0),
          ...drivers.flatMap((d) => [disc(d.x, d.y, front, 0.42, 0.03), new THREE.TorusGeometry(d.radius * 0.99, 0.05, 14, 48).translate(d.x, d.y, front + 0.02)]),
          disc(0, 2.43, front, 0.23, 0.03), dome(0, 2.43, front + 0.015, 0.085),
          disc(0.33, 2.2, front + 0.02, 0.045, 0.06),
          box(0.02, 0.62, 0.13, side, 2.2, 0.12),
        ],
        metal: [
          new THREE.TorusGeometry(0.105, 0.009, 8, 40).translate(0, 2.43, front + 0.018),
          ...[2.02, 2.14, 2.26, 2.38].map((y) => new THREE.CylinderGeometry(0.028, 0.028, 0.02, 24).rotateZ(Math.PI / 2).translate(side + 0.015, y, 0.12)),
        ],
        accent: [new THREE.TorusGeometry(0.052, 0.006, 8, 32).translate(0.33, 2.2, front + 0.02)],
      }),
    };
  }
  if (design === 'nearfield') {
    // Monitor de campo cercano: caja negra moldeada, frente biselado y un grave amarillo.
    const front = 0.46;
    const drivers = [{ x: 0, y: 1.79, radius: 0.3, cone: '#f5c80a', cap: '#17181c' }];
    // Bisel: un bloque cuya cara delantera es más pequeña que la trasera.
    const bevel = new THREE.BoxGeometry(1.1, 1.66, 0.12).toNonIndexed();
    const points = bevel.attributes.position;
    for (let index = 0; index < points.count; index += 1) {
      if (points.getZ(index) > 0) points.setXY(index, points.getX(index) * 0.86, points.getY(index) * 0.92);
    }
    bevel.computeVertexNormals();
    bevel.translate(0, 1.95, front - 0.06);
    return {
      front, drivers,
      badge: { text: 'OA', color: '#eef0f3', x: -0.3, y: 2.2, z: 0.02, width: 0.66 },
      parts: merge({
        cabinet: [new RoundedBoxGeometry(1.12, 1.68, 0.84, 4, 0.05).translate(0, 1.95, front - 0.51), bevel],
        dark: [
          // Pie, como el del monitor de estudio.
          box(0.95, 0.07, 0.85, 0, 0.035, 0), box(0.2, 1.02, 0.24, 0, 0.58, -0.05), box(0.85, 0.06, 0.7, 0, 1.08, 0),
          disc(0, 1.79, front, 0.37, 0.02), new THREE.TorusGeometry(0.315, 0.05, 14, 48).translate(0, 1.79, front + 0.015),
          disc(0, 2.4, front, 0.19, 0.02), dome(0, 2.4, front + 0.012, 0.075),
          // Salida de graves alargada, abajo.
          box(0.56, 0.1, 0.02, 0, 1.3, front), disc(-0.28, 1.3, front, 0.05, 0.02), disc(0.28, 1.3, front, 0.05, 0.02),
          box(0.17, 0.1, 0.024, -0.3, 2.2, front),
        ],
        metal: [
          new THREE.TorusGeometry(0.095, 0.008, 8, 40).translate(0, 2.4, front + 0.016),
          box(0.19, 0.12, 0.012, -0.3, 2.2, front),
        ],
        accent: [disc(0.36, 1.3, front, 0.011, 0.015)],
      }),
    };
  }
  if (design === 'led') {
    // Altavoz de fiesta: rejilla con luces, tapa y asa para llevarlo.
    const front = 0.47;
    const ledY = 1.28;
    const drivers = [
      { x: 0, y: ledY - 0.46, radius: 0.27, cone: '#1d1e23' },
      { x: 0, y: ledY + 0.46, radius: 0.27, cone: '#1d1e23' },
    ];
    return {
      front, drivers, ledY,
      badge: { text: 'OA Modern LED', color: '#e4e7ec', y: 2.5, z: 0.036, width: 0.6 },
      parts: merge({
        cabinet: [
          new RoundedBoxGeometry(1.14, 2.42, 0.94, 4, 0.08).translate(0, 1.29, 0),
          new RoundedBoxGeometry(1.2, 0.22, 1, 4, 0.06).translate(0, 2.5, 0),
          new RoundedBoxGeometry(0.96, 0.09, 0.2, 4, 0.04).translate(0, 2.8, 0),
          ...[-0.42, 0.42].map((x) => new RoundedBoxGeometry(0.11, 0.28, 0.18, 4, 0.04).translate(x, 2.69, 0)),
        ],
        dark: [box(0.95, 0.08, 0.8, 0, 0.04, 0)],
        metal: drivers.map((d) => new THREE.TorusGeometry(d.radius, 0.008, 8, 48).translate(d.x, d.y, front + 0.03)),
        accent: [disc(0.5, 2.5, 0.5, 0.012, 0.015)],
      }),
    };
  }
  if (design === 'energy') {
    // Cilindro de tela con las tapas redondeadas; los altavoces van por dentro.
    const front = 0.66;
    const tube = { radius: front, height: 2.2 };
    const base = 0.12;
    const top = base + tube.height;
    const cap = (points: number[][]) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 72);
    return {
      front, drivers: [], tube, ledY: base + tube.height / 2,
      badge: { text: 'OA Modern Energy', color: '#e4e7ec', y: 0.62, z: 0.012, width: 0.56 },
      parts: merge({
        cabinet: [
          cap([[front, top], [front - 0.012, top + 0.045], [front - 0.05, top + 0.085], [front - 0.11, top + 0.1], [0, top + 0.1]]),
          cap([[0, 0.02], [front - 0.11, 0.02], [front - 0.05, 0.035], [front - 0.012, 0.075], [front, base]]),
        ],
        dark: [new THREE.CylinderGeometry(0.4, 0.4, 0.02, 48).translate(0, top + 0.105, 0)],
        metal: [new THREE.TorusGeometry(0.4, 0.01, 8, 64).rotateX(Math.PI / 2).translate(0, top + 0.112, 0)],
        accent: [disc(0, 0.5, front, 0.012, 0.015)],
      }),
    };
  }
  // Caja ancha de los 70: marco del acabado, frente negro, bocina y mandos.
  const front = 0.42;
  const drivers = [
    { x: 0, y: 0.78, radius: 0.46, cone: '#2b2422' },
    { x: -0.3, y: 1.62, radius: 0.22, cone: '#4a3b32' },
  ];
  return {
    front, drivers,
    parts: merge({
      cabinet: [
        box(1.5, 2.2, 0.8, 0, 1.18, -0.03),
        box(0.09, 2.2, 0.16, -0.705, 1.18, front), box(0.09, 2.2, 0.16, 0.705, 1.18, front),
        box(1.5, 0.09, 0.16, 0, 0.125, front), box(1.5, 0.09, 0.16, 0, 2.235, front),
      ],
      dark: [box(1.34, 2.04, 0.06, 0, 1.18, front - 0.04), box(1.3, 0.08, 0.7, 0, 0.04, -0.03), box(0.5, 0.2, 0.08, 0.3, 1.86, front)],
      metal: [
        ...drivers.map((d) => ring(d.x, d.y, front + 0.015, d.radius)),
        box(0.56, 0.02, 0.03, 0.3, 1.97, front + 0.035), box(0.56, 0.02, 0.03, 0.3, 1.75, front + 0.035),
        ...[0.12, 0.3, 0.48].map((x) => box(0.015, 0.2, 0.03, x, 1.86, front + 0.035)),
        disc(0.2, 1.48, front + 0.02, 0.06, 0.06), disc(0.42, 1.48, front + 0.02, 0.06, 0.06),
      ],
      accent: [box(0.3, 0.05, 0.02, -0.42, 2.06, front)],
    }),
  };
}

/** Pareja de cajas hifi a los lados de las barras; los conos siguen los graves. */
export function HifiSpeakers({ analyserNode, isPlaying, anchor, spread, design, finish, color, sensitivity }: HifiSpeakersProps) {
  const spectrum = useRef(new Uint8Array(FFT_BINS));
  const coneRefs = useRef<Array<THREE.Group | null>>([]);
  const level = useRef(0);

  const model = useMemo(() => buildDesign(design), [design]);
  const maxAnisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());
  const badge = useMemo(() => {
    if (!model.badge) return null;
    const map = badgeTexture(model.badge.text, model.badge.color);
    map.anisotropy = maxAnisotropy;
    return { map, geometry: new THREE.PlaneGeometry(model.badge.width, model.badge.width * 0.156).translate(model.badge.x ?? 0, model.badge.y, model.front + (model.badge.z ?? 0.004)) };
  }, [model, maxAnisotropy]);
  useEffect(() => () => {
    badge?.map.dispose();
    badge?.geometry.dispose();
  }, [badge]);
  const led = useMemo(() => (model.ledY === undefined ? null : {
    material: model.tube ? tubeMaterial(model.tube.height) : ledMaterial(),
    geometry: model.tube
      ? new THREE.CylinderGeometry(model.tube.radius, model.tube.radius, model.tube.height, 96, 1, true)
      : new THREE.PlaneGeometry(1, 2.12),
  }), [model]);
  useEffect(() => () => {
    led?.material.dispose();
    led?.geometry.dispose();
  }, [led]);
  const cones = useMemo(() => model.drivers.map(({ radius, cone, cap }) => ({
    depth: driverDepth(radius),
    // Aro de goma con el borde redondeado, dentro del cual se mueve la membrana.
    frame: new THREE.LatheGeometry(
      [[1, 0], [1, 0.8], [0.98, 0.95], [0.94, 1], [0.9, 0.95], [0.88, 0.8], [0.88, 0]]
        .map(([r, h]) => new THREE.Vector2(r * radius, h * driverDepth(radius).rim)), 48,
    ).rotateX(Math.PI / 2),
    // Cono de fondo 1, del centro (z = 0) al borde (z = 1): se escala al moverse.
    shell: new THREE.CylinderGeometry(radius * 0.88, radius * 0.3, 1, 48, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5),
    cap: new THREE.SphereGeometry(radius * 0.32, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, driverDepth(radius).cap / (radius * 0.32), 1).rotateX(Math.PI / 2),
    material: new THREE.MeshStandardMaterial({ color: cone, emissive: cone, emissiveIntensity: 0.2, roughness: 0.7, side: THREE.DoubleSide }),
    capMaterial: cap ? new THREE.MeshStandardMaterial({ color: cap, emissive: cap, emissiveIntensity: 0.2, roughness: 0.4 }) : null,
  })), [model]);
  // Esta caja va en madera cereza; las demás, en nogal.
  const woodTone = design === 'vanthot' ? '#6e211d' : '#8a5327';
  const wood = useMemo(() => woodTexture(woodTone), [woodTone]);
  useEffect(() => () => wood.dispose(), [wood]);
  const materials = useMemo(() => ({
    cabinet: new THREE.MeshStandardMaterial({ roughness: 0.45 }),
    dark: new THREE.MeshStandardMaterial({ color: '#0d0d10', roughness: 0.6 }),
    metal: new THREE.MeshStandardMaterial({ color: '#c9ced6', emissive: '#c9ced6', emissiveIntensity: 0.15, metalness: 0.4, roughness: 0.3 }),
    accent: new THREE.MeshStandardMaterial({ color: '#1a0800', emissive: '#ff5200', emissiveIntensity: 1.2 }),
  }), []);

  useEffect(() => () => Object.values(model.parts).forEach((item) => item.dispose()), [model]);
  useEffect(() => () => cones.forEach((item) => {
    item.frame.dispose();
    item.shell.dispose();
    item.cap.dispose();
    item.material.dispose();
    item.capMaterial?.dispose();
  }), [cones]);
  useEffect(() => () => {
    Object.values(materials).forEach((item) => item.dispose());
  }, [materials]);

  useEffect(() => {
    const { cabinet } = materials;
    // La blanca lo es siempre, salvo que se elija un color propio.
    const isWhite = design === 'vanthotWhite' && finish !== 'custom';
    // Estas son de plástico moldeado: nunca de madera.
    const isPlastic = design === 'nearfield' || design === 'led' || design === 'energy';
    const isWood = finish === 'wood' && !isWhite && !isPlastic;
    const tint = isWood ? '#ffffff' : isWhite ? '#e9ebee' : finish === 'custom' ? color : '#2a2b31';
    cabinet.map = isWood ? wood : null;
    cabinet.emissiveMap = isWood ? wood : null;
    cabinet.color.set(tint);
    cabinet.emissive.set(tint);
    cabinet.emissiveIntensity = 0.22;
    cabinet.needsUpdate = true;
    led?.material.uniforms.fabric?.value.set(tint);
  }, [materials, wood, led, design, finish, color]);

  useFrame((_, delta) => {
    let target = 0;
    if (isPlaying && analyserNode) {
      analyserNode.getByteFrequencyData(spectrum.current);
      // Pico de los graves, aprox. de 40 a 130 Hz.
      target = Math.pow(Math.max(...spectrum.current.subarray(2, 7)) / 255, 2);
    }
    level.current = THREE.MathUtils.damp(level.current, target, target > level.current ? 26 : 9, Math.min(delta, 0.05));
    if (led) advanceLed(led.material.uniforms as LedUniforms, delta, isPlaying, level.current * sensitivity);
    // Más sensibilidad acerca antes la membrana a su tope, sin pasarlo.
    const push = 1 - Math.exp(-1.8 * level.current * sensitivity);
    coneRefs.current.forEach((cone, index) => {
      const item = cones[index % cones.length];
      if (!cone || !item) return;
      const { lip, rest, reach } = item.depth;
      const [shell, cap] = cone.children;
      const back = rest + reach * push;
      shell.position.z = back;
      shell.scale.z = lip - back;
      cap.position.z = back;
    });
  });

  return (
    <>
      {[-1, 1].map((side, sideIndex) => (
        <group
          key={side}
          position={[side * (anchor.position.x + spread), anchor.position.y, anchor.position.z]}
          rotation={[0, -side * 0.22, 0]}
        >
          {(['cabinet', 'dark', 'metal', 'accent'] as const).map((part) => (
            <mesh key={part} geometry={model.parts[part]} material={materials[part]} />
          ))}
          {led && <mesh geometry={led.geometry} material={led.material} position={[0, model.ledY ?? 0, model.tube ? 0 : model.front + 0.004]} />}
          {badge && (
            <mesh geometry={badge.geometry}>
              <meshBasicMaterial map={badge.map} transparent depthWrite={false} toneMapped={false} />
            </mesh>
          )}
          {cones.map(({ frame, shell, cap, material, capMaterial }, index) => (
            <group key={index} position={[model.drivers[index].x, model.drivers[index].y, model.front]}>
              <mesh geometry={frame} material={materials.dark} />
              <group ref={(node) => { coneRefs.current[sideIndex * cones.length + index] = node; }}>
                <mesh name="cone" geometry={shell} material={material} />
                <mesh name="cone-cap" geometry={cap} material={capMaterial ?? material} />
              </group>
            </group>
          ))}
        </group>
      ))}
    </>
  );
}
