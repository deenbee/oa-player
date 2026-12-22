import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface OaFloorLogoProps {
  analyserNode: AnalyserNode | null;
  isPlaying: boolean;
  /** Centro marcado por el modelo (Logo_Anchor). Sin él va delante de las barras. */
  anchor: THREE.Object3D | null;
  size: number;
  opacity: number;
  pulse: boolean;
  /** Color de las líneas de neón; null deja el naranja original. */
  color: string | null;
  /** Cambia de color con cada golpe de graves (tiene prioridad sobre color). */
  rhythm: boolean;
  /** Rayo que recorre la onda central, o null. */
  beam: { color: string; speed: number } | null;
}

// Radio del emblema en unidades de mundo con tamaño 1.
const BASE_RADIUS = 1.6;
// Borde trasero del emblema cuando va delante de las barras.
const FRONT_EDGE_Z = 0.8;
const IDLE_GLOW = 1.1;
const FFT_BINS = 1024;
const NEON_COLOR = '#ff5200';
// Un golpe es un pico claro sobre la media, y no más de unos tres por segundo.
const BEAT_RATIO = 1.18;
const BEAT_GAP = 0.33;
// El rayo sale y entra fuera del logo (que va de -1 a 1).
const BEAM_EDGE = 1.35;

/** Halo alargado del rayo. */
function haloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,255,255,0.75)');
    gradient.addColorStop(0.3, 'rgba(255,255,255,0.3)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}

/** Material de la onda: el rayo la ilumina y engrosa por donde pasa. */
function waveMaterial() {
  const uniforms = { uHead: { value: -BEAM_EDGE }, uBeam: { value: 0 }, uBeamColor: { value: new THREE.Color() } };
  const material = new THREE.MeshStandardMaterial({ color: '#1a0800', emissive: NEON_COLOR, emissiveIntensity: IDLE_GLOW, roughness: 0.4 });
  // Frente corto y estela larga por detrás.
  const beam = `
    uniform float uHead;
    uniform float uBeam;
    float beamAt(float x) {
      float d = x - uHead;
      return uBeam * exp(-pow(d / (d > 0.0 ? 0.05 : 0.3), 2.0));
    }`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying float vWaveX;${beam}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWaveX = position.x;\ntransformed += normal * beamAt(position.x) * 0.014;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vWaveX;\nuniform vec3 uBeamColor;${beam}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float beamLight = beamAt(vWaveX);
        totalEmissiveRadiance = mix(totalEmissiveRadiance, uBeamColor * (0.35 + 0.8 * beamLight) + vec3(0.12) * pow(beamLight, 6.0), smoothstep(0.04, 0.22, beamLight));`);
  };
  return { material, uniforms };
}

// El contorno está trazado sobre src/assets/OA_logo.png (1100 px, centro 550,545).
const px = (x: number) => (x - 550) / 550;
const py = (y: number) => (545 - y) / 550;

const smoothPath = (points: Array<[number, number]>, height: number) =>
  new THREE.CatmullRomCurve3(
    points.map(([x, y]) => new THREE.Vector3(px(x), py(y), height)), false, 'catmullrom', 0.4,
  );

function buildLogo() {
  const letterO = new THREE.Shape();
  letterO.absellipse(px(386), py(519), 187 / 550, 195 / 550, 0, Math.PI * 2, false, 0);
  const holeO = new THREE.Path();
  holeO.absellipse(px(386), py(517), 115 / 550, 122 / 550, 0, Math.PI * 2, true, 0);
  letterO.holes.push(holeO);

  const letterA = new THREE.Shape();
  letterA.moveTo(px(552), py(712));
  letterA.lineTo(px(684), py(376));
  letterA.quadraticCurveTo(px(700), py(338), px(736), py(338));
  letterA.quadraticCurveTo(px(770), py(338), px(786), py(376));
  letterA.lineTo(px(917), py(712));
  letterA.lineTo(px(872), py(712));
  letterA.quadraticCurveTo(px(846), py(710), px(836), py(686));
  letterA.lineTo(px(813), py(628));
  letterA.lineTo(px(686), py(628));
  letterA.quadraticCurveTo(px(700), py(566), px(745), py(563));
  letterA.lineTo(px(790), py(563));
  letterA.lineTo(px(733), py(424));
  letterA.lineTo(px(630), py(680));
  letterA.quadraticCurveTo(px(618), py(710), px(590), py(712));
  letterA.closePath();

  const play = new THREE.Shape();
  play.moveTo(px(516), py(852));
  play.lineTo(px(604), py(907));
  play.lineTo(px(516), py(962));
  play.closePath();

  const bevel = { bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.012, bevelSegments: 3, curveSegments: 48 };
  const tube = (points: Array<[number, number]>) =>
    new THREE.TubeGeometry(smoothPath(points, 0.06), points.length * 10, 0.011, 8);
  const torus = (x: number, y: number, radius: number, thickness: number, height: number) =>
    new THREE.TorusGeometry(radius / 550, thickness, 12, 96).translate(px(x), py(y), height);

  return {
    base: [
      new THREE.CylinderGeometry(0.85, 0.87, 0.03, 96).rotateX(Math.PI / 2).translate(0, 0, 0.015),
      new THREE.CylinderGeometry(138 / 550, 142 / 550, 0.05, 64).rotateX(Math.PI / 2).translate(px(550), py(910), 0.025),
    ],
    letters: [
      new THREE.ExtrudeGeometry(letterO, { depth: 0.045, ...bevel }).translate(0, 0, 0.05),
      new THREE.ExtrudeGeometry(letterA, { depth: 0.045, ...bevel }).translate(0, 0, 0.05),
      new THREE.ExtrudeGeometry(play, { depth: 0.02, ...bevel }).translate(0, 0, 0.06),
    ],
    glow: [
      torus(550, 545, 362, 0.014, 0.04),
      torus(550, 545, 470, 0.01, 0.03),
      torus(550, 910, 118, 0.016, 0.06),
    ],
    wave: [
      tube([[30, 534], [70, 534], [85, 518], [100, 548], [123, 435], [144, 632], [166, 474], [186, 565], [200, 534]]),
      tube([[274, 534], [300, 534], [313, 518], [322, 550], [344, 466], [366, 606], [391, 497], [414, 555], [430, 528], [446, 535], [492, 535]]),
      tube([[566, 412], [583, 495], [603, 318], [627, 512], [650, 396]]),
      tube([[856, 534], [872, 534], [883, 548], [898, 502], [918, 576], [942, 434], [963, 616], [985, 508], [1003, 554], [1018, 534], [1052, 534]]),
    ],
  };
}

/** Logo de OA Player en relieve, apoyado en el suelo del visor. */
export function OaFloorLogo({ analyserNode, isPlaying, anchor, size, opacity, pulse, color, rhythm, beam }: OaFloorLogoProps) {
  const spectrum = useRef(new Uint8Array(FFT_BINS));
  const groupRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const level = useRef(0);
  const beat = useRef({ average: 0, wait: 0, hue: 0.06 });
  const head = useRef(-BEAM_EDGE);
  const neon = useRef(new THREE.Color(NEON_COLOR));

  const geometry = useMemo(buildLogo, []);
  const wave = useMemo(waveMaterial, []);
  const halo = useMemo(() => {
    const map = haloTexture();
    return {
      map,
      geometry: new THREE.PlaneGeometry(0.75, 0.42),
      material: new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    };
  }, []);
  const materials = useMemo(() => ({
    wave: wave.material,
    base: new THREE.MeshStandardMaterial({ color: '#0b0705', roughness: 0.45, metalness: 0.5 }),
    letters: new THREE.MeshStandardMaterial({ color: '#f4efe9', emissive: '#f4efe9', emissiveIntensity: 0.25, roughness: 0.35 }),
    glow: new THREE.MeshStandardMaterial({ color: '#1a0800', emissive: NEON_COLOR, emissiveIntensity: IDLE_GLOW, roughness: 0.4 }),
  }), [wave]);

  // <primitive>/props externos no se liberan solos al desmontar.
  useEffect(() => () => {
    Object.values(geometry).flat().forEach((item) => item.dispose());
    Object.values(materials).forEach((item) => item.dispose());
  }, [geometry, materials]);
  useEffect(() => () => Object.values(halo).forEach((item) => item.dispose()), [halo]);

  useEffect(() => {
    Object.values(materials).forEach((material) => {
      material.transparent = opacity < 1;
      material.opacity = opacity;
      material.needsUpdate = true;
    });
  }, [materials, opacity]);

  // Con colores elegidos se evita el mapeo de tonos, que los volvería pálidos.
  const exactColors = !!color || rhythm || !!beam;
  useEffect(() => {
    [materials.glow, materials.wave].forEach((material) => {
      material.toneMapped = !exactColors;
      material.needsUpdate = true;
    });
  }, [materials, exactColors]);

  const radius = BASE_RADIUS * size * (anchor?.userData.scale ?? 1);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    let bass = 0;
    if ((pulse || rhythm) && isPlaying && analyserNode) {
      analyserNode.getByteFrequencyData(spectrum.current);
      // Pico de los graves, aprox. de 40 a 130 Hz.
      bass = Math.pow(Math.max(...spectrum.current.subarray(2, 7)) / 255, 2);
    }
    const target = pulse ? bass : 0;

    // Color: el del ritmo salta de tono en cada golpe y llega a él con suavidad.
    const state = beat.current;
    state.wait -= dt;
    if (rhythm && bass > 0.08 && bass > state.average * BEAT_RATIO && state.wait <= 0) {
      state.hue = (state.hue + 0.14) % 1;
      state.wait = BEAT_GAP;
    }
    state.average = THREE.MathUtils.damp(state.average, bass, 3, dt);
    if (rhythm) neon.current.setHSL(state.hue, 1, 0.5);
    else neon.current.set(color ?? NEON_COLOR);
    const blend = 1 - Math.exp(-9 * dt);
    [materials.glow, materials.wave].forEach((material) => {
      material.emissive.lerp(neon.current, blend);
      material.color.copy(material.emissive).multiplyScalar(0.1);
    });

    // Rayo de izquierda a derecha por la onda.
    if (beam) {
      head.current += dt * beam.speed;
      if (head.current > BEAM_EDGE) head.current = -BEAM_EDGE;
      wave.uniforms.uBeamColor.value.set(beam.color);
      halo.material.color.set(beam.color);
    }
    wave.uniforms.uBeam.value = beam ? 1 : 0;
    wave.uniforms.uHead.value = head.current;
    if (haloRef.current) haloRef.current.position.x = head.current - 0.08;
    // Se apaga al salir del borde del logo.
    halo.material.opacity = 0.6 * opacity * THREE.MathUtils.clamp((1.1 - Math.abs(head.current)) / 0.25, 0, 1);

    // Ataque rápido y caída lenta, como las barras.
    level.current = THREE.MathUtils.damp(level.current, target, target > level.current ? 22 : 6, dt);
    materials.glow.emissiveIntensity = IDLE_GLOW + level.current * 1.6;
    materials.wave.emissiveIntensity = materials.glow.emissiveIntensity;
    materials.letters.emissiveIntensity = 0.25 + level.current * 0.35;
    groupRef.current?.scale.set(radius, radius, radius * (1 + level.current * 0.3));
  });

  const position: [number, number, number] = anchor
    ? [anchor.position.x, anchor.position.y, anchor.position.z]
    : [0, 0.03, FRONT_EDGE_Z + radius];

  return (
    <group ref={groupRef} position={position} rotation={[-Math.PI / 2, 0, 0]} scale={radius}>
      {(['base', 'letters', 'glow', 'wave'] as const).flatMap((part) =>
        geometry[part].map((item, index) => (
          <mesh key={`${part}${index}`} geometry={item} material={materials[part]} />
        )))}
      {beam && <mesh ref={haloRef} geometry={halo.geometry} material={halo.material} position={[-BEAM_EDGE, 0.02, 0.15]} />}
    </group>
  );
}
