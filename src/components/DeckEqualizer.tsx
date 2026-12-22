import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EQ_FREQUENCIES, formatEqFrequency, type EqMode } from '../utils/eqUtils';
import { DECK_BODY, type DeckDesign } from './TurntableDeck';
import { woodTexture } from './woodTexture';

const FEET = 0.08;
const HEIGHT = 1.1;
/** Cuánto sube la bandeja cuando descansa sobre el ecualizador. */
export const EQUALIZER_HEIGHT = FEET + HEIGHT;

const MAX_GAIN = 12;
const WIDTH = DECK_BODY.width - 0.2;
const DEPTH = DECK_BODY.depth - 0.2;
const FRONT = DECK_BODY.z + DEPTH / 2;
// Frontal: medidas respecto a su centro, en unidades del modelo.
const PANEL = { width: WIDTH - 0.3, height: 0.96 };
const FADERS = { left: -2.5, right: 3.45, travel: 0.48, y: 0.08 };
const LED = { x: -3.32, y: 0.24 };
const PIXELS = 290;

interface EqualizerState {
  enabled: boolean;
  mode: EqMode;
  gains: number[];
}

function readEqualizer(): EqualizerState {
  const mode = Number(localStorage.getItem('eqMode'));
  let gains: number[] = [];
  try {
    const saved = JSON.parse(localStorage.getItem('eqGains') || '[]');
    if (Array.isArray(saved)) gains = saved.map((value) => THREE.MathUtils.clamp(Number(value) || 0, -MAX_GAIN, MAX_GAIN));
  } catch { /* se queda plano */ }
  return {
    enabled: localStorage.getItem('eqEnabled') === 'true',
    mode: mode === 16 || mode === 32 ? mode : 10,
    gains,
  };
}

/** Ajustes del ecualizador de OA Player, al día con sus otras ventanas. */
function useEqualizer() {
  const [state, setState] = useState(readEqualizer);
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'eqEnabled' || event.key === 'eqMode' || event.key === 'eqGains') setState(readEqualizer());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  return state;
}

const LOOK: Record<DeckDesign, { cabinet: string; wood: string | null; panel: string; ink: string; slot: string; knob: string; light: string }> = {
  dj: { cabinet: '#a9aeb6', wood: null, panel: '#c4c8ce', ink: '#1c1d21', slot: '#0c0d10', knob: '#1d1e23', light: '#ff3a1c' },
  wood: { cabinet: '#ffffff', wood: '#7a4522', panel: '#1d1712', ink: '#e3bd74', slot: '#050403', knob: '#d3a24c', light: '#ffb347' },
  classic: { cabinet: '#1b1c21', wood: null, panel: '#101115', ink: '#c9ced6', slot: '#000000', knob: '#c3c8cf', light: '#46e07a' },
  belt: { cabinet: '#ffffff', wood: '#c8965a', panel: '#cfd3d8', ink: '#2a2522', slot: '#15120f', knob: '#2b2c31', light: '#ff7a1a' },
};

const faderX = (index: number, count: number) => FADERS.left + ((FADERS.right - FADERS.left) * (index + 0.5)) / count;

/** Serigrafía del frontal: ranuras, escala en dB y frecuencias. */
function drawPanel(canvas: HTMLCanvasElement, look: (typeof LOOK)[DeckDesign], frequencies: number[]) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const x = (value: number) => (value + PANEL.width / 2) * PIXELS;
  const y = (value: number) => (PANEL.height / 2 - value) * PIXELS;
  ctx.fillStyle = look.panel;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.fillStyle = look.ink;
  ctx.strokeStyle = look.ink;
  ctx.font = "700 26px 'Segoe UI', 'Ubuntu', sans-serif";
  [MAX_GAIN, 0, -MAX_GAIN].forEach((gain) => {
    const level = y(FADERS.y + (gain / MAX_GAIN) * (FADERS.travel / 2));
    ctx.globalAlpha = gain === 0 ? 0.7 : 0.35;
    ctx.lineWidth = gain === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(x(FADERS.left), level);
    ctx.lineTo(x(FADERS.right), level);
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.fillText(gain > 0 ? `+${gain}` : String(gain), x(FADERS.left) - 8, level);
  });
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  // Con 32 bandas los números no caben todos: uno sí y otro no.
  const every = frequencies.length > 16 ? 2 : 1;
  ctx.font = `700 ${frequencies.length > 10 ? 27 : 32}px 'Segoe UI', 'Ubuntu', sans-serif`;
  frequencies.forEach((frequency, index) => {
    const center = x(faderX(index, frequencies.length));
    ctx.fillStyle = look.slot;
    ctx.fillRect(center - 5, y(FADERS.y + FADERS.travel / 2 + 0.05), 10, (FADERS.travel + 0.1) * PIXELS);
    ctx.fillStyle = look.ink;
    if (index % every === 0) ctx.fillText(formatEqFrequency(frequency), center, y(-0.41));
  });
  ctx.font = "800 34px 'Segoe UI', 'Ubuntu', sans-serif";
  ctx.fillText('EQ', x(LED.x), y(LED.y - 0.2));
}

interface DeckEqualizerProps {
  design: DeckDesign;
  isPlaying: boolean;
  /** Color de las luces por banda, o null para dejarlas quietas. */
  meterColor: string | null;
  /** Fuerza de la música en cada banda, de 0 a 1. */
  bandLevels: MutableRefObject<number[]>;
}

/** Resplandor suave alrededor de cada luz. */
function haloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.35, '#6a6a6a');
    glow.addColorStop(1, '#000000');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}

/** Ecualizador gráfico bajo la bandeja; muestra el ajuste real de OA Player. */
export function DeckEqualizer({ design, isPlaying, meterColor, bandLevels }: DeckEqualizerProps) {
  const { enabled, mode, gains } = useEqualizer();
  const maxAnisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());
  const frequencies = EQ_FREQUENCIES[mode];
  const count = frequencies.length;
  const look = LOOK[design];
  const knobsRef = useRef<THREE.InstancedMesh>(null);
  const linesRef = useRef<THREE.InstancedMesh>(null);
  const halosRef = useRef<THREE.InstancedMesh>(null);
  const levels = useRef<number[]>([]);
  const lights = useRef<number[]>([]);
  const hasMeter = meterColor !== null;

  const geometry = useMemo(() => {
    const knobWidth = Math.min(0.24, ((FADERS.right - FADERS.left) / count) * 0.62);
    return {
      cabinet: new RoundedBoxGeometry(WIDTH, HEIGHT, DEPTH, 4, 0.06).translate(DECK_BODY.x, FEET + HEIGHT / 2, DECK_BODY.z),
      feet: new THREE.BoxGeometry(WIDTH - 0.8, FEET, DEPTH - 0.8).translate(DECK_BODY.x, FEET / 2, DECK_BODY.z),
      panel: new THREE.PlaneGeometry(PANEL.width, PANEL.height),
      knob: new THREE.BoxGeometry(knobWidth, 0.1, 0.1),
      line: new THREE.BoxGeometry(knobWidth * (hasMeter ? 0.8 : 0.92), hasMeter ? 0.056 : 0.026, 0.012),
      halo: new THREE.PlaneGeometry(knobWidth * 2.6, 0.36),
      led: new THREE.SphereGeometry(0.062, 24, 12).scale(1, 1, 0.5),
      button: new THREE.BoxGeometry(0.26, 0.13, 0.08),
    };
  }, [count, hasMeter]);
  useEffect(() => () => Object.values(geometry).forEach((item) => item.dispose()), [geometry]);

  const wood = useMemo(() => {
    if (!look.wood) return null;
    const map = woodTexture(look.wood, 31);
    map.center.set(0.5, 0.5);
    map.rotation = Math.PI / 2;
    return map;
  }, [look]);
  useEffect(() => () => wood?.dispose(), [wood]);

  const print = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(PANEL.width * PIXELS);
    canvas.height = Math.round(PANEL.height * PIXELS);
    drawPanel(canvas, look, frequencies);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = maxAnisotropy;
    return map;
  }, [look, frequencies, maxAnisotropy]);
  useEffect(() => () => print.dispose(), [print]);

  // Los controles se deslizan hasta su valor, como si alguien los moviera.
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const halo = useMemo(haloTexture, []);
  useEffect(() => () => halo.dispose(), [halo]);
  const shade = useMemo(() => ({ base: new THREE.Color(), color: new THREE.Color(), white: new THREE.Color('#ffffff') }), []);
  useFrame((_, delta) => {
    const knobs = knobsRef.current;
    const lines = linesRef.current;
    const halos = halosRef.current;
    if (meterColor) shade.base.set(meterColor);
    if (!knobs || !lines) return;
    for (let index = 0; index < count; index += 1) {
      const target = gains[index] ?? 0;
      const level = THREE.MathUtils.damp(levels.current[index] ?? 0, target, 9, Math.min(delta, 0.05));
      levels.current[index] = level;
      const x = faderX(index, count);
      const y = FADERS.y + (level / MAX_GAIN) * (FADERS.travel / 2);
      knobs.setMatrixAt(index, matrix.makeTranslation(x, y, 0.06));
      lines.setMatrixAt(index, matrix.makeTranslation(x, y, 0.115));
      if (!meterColor) continue;
      // Se enciende rápido y se apaga despacio, como un vúmetro.
      const goal = isPlaying ? bandLevels.current[index] ?? 0 : 0;
      const before = lights.current[index] ?? 0;
      const light = THREE.MathUtils.damp(before, goal, goal > before ? 28 : 7, Math.min(delta, 0.05));
      lights.current[index] = light;
      const power = light ** 1.6;
      shade.color.copy(shade.base).multiplyScalar(0.1 + 0.9 * power).lerp(shade.white, Math.max(0, power - 0.6) * 0.6);
      lines.setColorAt(index, shade.color);
      if (halos) {
        halos.setMatrixAt(index, matrix.makeTranslation(x, y, 0.125));
        halos.setColorAt(index, shade.color.copy(shade.base).multiplyScalar(power * 0.8));
      }
    }
    knobs.instanceMatrix.needsUpdate = true;
    lines.instanceMatrix.needsUpdate = true;
    if (lines.instanceColor) lines.instanceColor.needsUpdate = true;
    if (halos) {
      halos.instanceMatrix.needsUpdate = true;
      if (halos.instanceColor) halos.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group>
      <mesh geometry={geometry.cabinet}>
        <meshStandardMaterial key={design} color={look.cabinet} emissive={look.cabinet} map={wood} emissiveMap={wood} emissiveIntensity={design === 'dj' ? 0.12 : 0.25} roughness={0.42} />
      </mesh>
      <mesh geometry={geometry.feet}>
        <meshStandardMaterial color="#141519" roughness={0.6} />
      </mesh>
      <group position={[DECK_BODY.x, FEET + HEIGHT / 2, FRONT + 0.006]}>
        <mesh geometry={geometry.panel}>
          <meshStandardMaterial map={print} emissive="#ffffff" emissiveMap={print} emissiveIntensity={0.4} roughness={0.5} />
        </mesh>
        <instancedMesh key={`knobs${count}`} ref={knobsRef} args={[geometry.knob, undefined, count]} frustumCulled={false}>
          <meshStandardMaterial color={look.knob} emissive={look.knob} emissiveIntensity={0.3} roughness={0.35} />
        </instancedMesh>
        <instancedMesh key={`lines${count}${hasMeter}`} ref={linesRef} args={[geometry.line, undefined, count]} frustumCulled={false}>
          <meshBasicMaterial color={hasMeter ? '#ffffff' : enabled ? look.light : '#8b8f96'} toneMapped={false} />
        </instancedMesh>
        {hasMeter && (
          <instancedMesh key={`halos${count}`} ref={halosRef} args={[geometry.halo, undefined, count]} frustumCulled={false}>
            <meshBasicMaterial map={halo} blending={THREE.AdditiveBlending} transparent depthWrite={false} toneMapped={false} />
          </instancedMesh>
        )}
        {/* Luz de encendido: verde con el ecualizador activo, apagada si no */}
        <mesh geometry={geometry.led} position={[LED.x, LED.y, 0.015]}>
          <meshBasicMaterial color={enabled ? '#2dff6a' : '#24302a'} toneMapped={false} />
        </mesh>
        <mesh geometry={geometry.button} position={[LED.x, LED.y - 0.42, enabled ? 0.02 : 0.05]}>
          <meshStandardMaterial color={look.knob} emissive={look.knob} emissiveIntensity={0.3} roughness={0.35} />
        </mesh>
      </group>
    </group>
  );
}
