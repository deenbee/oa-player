import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface OaFloorLogoProps {
  analyserNode: AnalyserNode | null;
  isPlaying: boolean;
  /** Centro marcado por el modelo (Logo_Anchor). Sin él va delante de las barras. */
  anchor: THREE.Vector3 | null;
  size: number;
  opacity: number;
  pulse: boolean;
}

// Radio del emblema en unidades de mundo con tamaño 1.
const BASE_RADIUS = 1.6;
// Borde trasero del emblema cuando va delante de las barras.
const FRONT_EDGE_Z = 0.8;
const IDLE_GLOW = 1.1;
const FFT_BINS = 1024;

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
      tube([[30, 534], [70, 534], [85, 518], [100, 548], [123, 435], [144, 632], [166, 474], [186, 565], [200, 534]]),
      tube([[274, 534], [300, 534], [313, 518], [322, 550], [344, 466], [366, 606], [391, 497], [414, 555], [430, 528], [446, 535], [492, 535]]),
      tube([[566, 412], [583, 495], [603, 318], [627, 512], [650, 396]]),
      tube([[856, 534], [872, 534], [883, 548], [898, 502], [918, 576], [942, 434], [963, 616], [985, 508], [1003, 554], [1018, 534], [1052, 534]]),
    ],
  };
}

/** Logo de OA Player en relieve, apoyado en el suelo del visor. */
export function OaFloorLogo({ analyserNode, isPlaying, anchor, size, opacity, pulse }: OaFloorLogoProps) {
  const spectrum = useRef(new Uint8Array(FFT_BINS));
  const groupRef = useRef<THREE.Group>(null);
  const level = useRef(0);

  const geometry = useMemo(buildLogo, []);
  const materials = useMemo(() => ({
    base: new THREE.MeshStandardMaterial({ color: '#0b0705', roughness: 0.45, metalness: 0.5 }),
    letters: new THREE.MeshStandardMaterial({ color: '#f4efe9', emissive: '#f4efe9', emissiveIntensity: 0.25, roughness: 0.35 }),
    glow: new THREE.MeshStandardMaterial({ color: '#1a0800', emissive: '#ff5200', emissiveIntensity: IDLE_GLOW, roughness: 0.4 }),
  }), []);

  // <primitive>/props externos no se liberan solos al desmontar.
  useEffect(() => () => {
    Object.values(geometry).flat().forEach((item) => item.dispose());
    Object.values(materials).forEach((item) => item.dispose());
  }, [geometry, materials]);

  useEffect(() => {
    Object.values(materials).forEach((material) => {
      material.transparent = opacity < 1;
      material.opacity = opacity;
      material.needsUpdate = true;
    });
  }, [materials, opacity]);

  const radius = BASE_RADIUS * size;

  useFrame((_, delta) => {
    let target = 0;
    if (pulse && isPlaying && analyserNode) {
      analyserNode.getByteFrequencyData(spectrum.current);
      // Pico de los graves, aprox. de 40 a 130 Hz.
      target = Math.pow(Math.max(...spectrum.current.subarray(2, 7)) / 255, 2);
    }
    // Ataque rápido y caída lenta, como las barras.
    level.current = THREE.MathUtils.damp(level.current, target, target > level.current ? 22 : 6, Math.min(delta, 0.05));
    materials.glow.emissiveIntensity = IDLE_GLOW + level.current * 1.6;
    materials.letters.emissiveIntensity = 0.25 + level.current * 0.35;
    groupRef.current?.scale.set(radius, radius, radius * (1 + level.current * 0.3));
  });

  const position: [number, number, number] = anchor
    ? [anchor.x, anchor.y, anchor.z]
    : [0, 0.03, FRONT_EDGE_Z + radius];

  return (
    <group ref={groupRef} position={position} rotation={[-Math.PI / 2, 0, 0]} scale={radius}>
      {(['base', 'letters', 'glow'] as const).flatMap((part) =>
        geometry[part].map((item, index) => (
          <mesh key={`${part}${index}`} geometry={item} material={materials[part]} />
        )))}
    </group>
  );
}
