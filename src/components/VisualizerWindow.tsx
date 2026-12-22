import React, { useRef, useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF, useAnimations } from '@react-three/drei';
import * as THREE from 'three';
import { motion, AnimatePresence } from 'framer-motion';
import { Box, Maximize2, Minimize2, X, RefreshCw, Layers, Volume2, Sparkles, Settings } from 'lucide-react';
import { useThemeSync } from '../hooks/useThemeSync';
import { translations } from '../translations';
import { OaFloorLogo } from './OaFloorLogo';
import { LABEL_DEFAULT_BORDER, LABEL_DEFAULT_COLOR, VinylTrackLabel } from './VinylTrackLabel';
import { CityTraffic } from './CityTraffic';
import { ARM_DESIGNS, VinylTonearm, type ArmDesign } from './VinylTonearm';
import { DeckEqualizer, EQUALIZER_HEIGHT } from './DeckEqualizer';
import { BELT_DEFAULT_COLOR, DECK_DESIGNS, DECK_OFFSET_Z, DECK_SCALE, TurntableDeck, deckTop, type DeckDesign } from './TurntableDeck';
import { DiscWarp } from './discWarp';
import { CoverFrame } from './CoverFrame';
import { WALL_FONTS, WALL_FONT_STYLES, WallTrackText, type WallFont } from './WallTrackText';
import { SKIRTINGS, SKIRTING_DESIGNS, WoodSkirting, type SkirtingDesign } from './WoodSkirting';
import { HifiSpeakers, SPEAKER_DESIGNS, SPEAKER_FINISHES, type SpeakerDesign, type SpeakerFinish } from './HifiSpeakers';
import { ChristmasIcon, ChristmasScene, useChristmasSeason } from './ChristmasScene';

// ── Blender Frequency Bands Mapping ──────────────────────────────────────────
const BANDS = [
  { nodeName: 'Bar_40Hz', hz: 40 },
  { nodeName: 'Bar_80Hz', hz: 80 },
  { nodeName: 'Bar_160Hz', hz: 160 },
  { nodeName: 'Bar_400Hz', hz: 400 },
  { nodeName: 'Bar_1000Hz', hz: 1000 },
  { nodeName: 'Bar_2500Hz', hz: 2500 },
  { nodeName: 'Bar_6000Hz', hz: 6000 },
  { nodeName: 'Bar_12000Hz', hz: 12000 },
];

interface VisualizerProps {
  analyserNode: AnalyserNode | null;
  modelUrl: string;
  isPlaying: boolean;
  accentColor: string;
  wallColor: string;
  barMode: string;
  barSingle: string;
  barCustom: string[];
  barEmission: number;
  emissionSensitivity: number;
  blinkEnabled: boolean;
  blinkSequence: BlinkSequenceMode;
  barStyle: string;
  barRadius: number;
  responseSpeed: number;
  heightRange: number;
  bandMultiplier: number;
  wallBrightness: number;
  wallRoughness: number;
  showLogo: boolean;
  logoSize: number;
  logoOpacity: number;
  logoPulse: boolean;
  logoColor: string | null;
  logoRhythm: boolean;
  logoBeam: { color: string; speed: number } | null;
  showTraffic: boolean;
  isChristmas: boolean;
  showTonearm: boolean;
  armDesign: ArmDesign;
  /** Bandeja bajo el disco de Vinyl Arena, o null para verlo en el suelo. */
  deck: DeckDesign | null;
  /** Ecualizador bajo la bandeja. */
  showDeckEq: boolean;
  /** Color de las luces por banda del ecualizador, o null si están apagadas. */
  deckEqLedColor: string | null;
  eqBandLevels: React.MutableRefObject<number[]>;
  /** Color de la correa de la bandeja con correa a la vista. */
  beltColor: string;
  /** Fondo y borde de la etiqueta del disco. */
  labelColor: string;
  labelBorder: string;
  /** Velocidad del disco, o etiqueta quieta para leerla. */
  discMode: DiscMode;
  discWobble: number;
  showSpeakers: boolean;
  speakerDesign: SpeakerDesign;
  speakerFinish: SpeakerFinish;
  speakerColor: string;
  speakerSensitivity: number;
  /** Portada para el cuadro de la pared; null si no hay o está desactivado. */
  wallCover: string | null;
  /** Portada en curso, para la etiqueta del vinilo. */
  trackCover: string | null;
  showWallText: boolean;
  wallTextFont: WallFont;
  wallTextSize: number;
  /** Zócalo de madera elegido; null si está desactivado. */
  skirting: SkirtingDesign | null;
  cartridge: string;
  vinylActive: boolean;
  trackProgress: React.MutableRefObject<number>;
  trackTitle: string;
  trackArtist: string;
}

type OrbitRotationMode = 'off' | 'clockwise' | 'counterclockwise' | 'random';
type BlinkSequenceMode = 'independent' | 'sequential' | 'pingpong';

type CameraState = {
  position: [number, number, number];
  target: [number, number, number];
};

interface SmoothOrbitControlsProps {
  controlsRef: React.MutableRefObject<any>;
  mode: OrbitRotationMode;
  randomDirection: 1 | -1;
  rotationSpeed: number;
  initialCamera: CameraState | null;
  onCameraChange: (camera: CameraState) => void;
}

// Izquierdo rota; central y derecho arrastran la vista. El zoom va en la rueda.
const MOUSE_BUTTONS = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };

function SmoothOrbitControls({ controlsRef, mode, randomDirection, rotationSpeed, initialCamera, onCameraChange, panRange }: SmoothOrbitControlsProps & { panRange: number }) {
  const orbitRef = useRef<any>(null);
  const speedRef = useRef(0);
  const lastCameraSave = useRef(0);

  useEffect(() => {
    controlsRef.current = orbitRef.current;
    return () => {
      if (controlsRef.current === orbitRef.current) controlsRef.current = null;
    };
  }, [controlsRef]);

  useEffect(() => {
    const controls = orbitRef.current;
    if (!controls || !initialCamera) return;

    controls.object.position.fromArray(initialCamera.position);
    controls.target.fromArray(initialCamera.target);
    controls.update();
  }, [initialCamera]);

  useFrame((_, delta) => {
    const targetSpeed = mode === 'clockwise'
      ? 1.2 * rotationSpeed
      : mode === 'counterclockwise'
        ? -1.2 * rotationSpeed
        : mode === 'random'
          ? randomDirection * 1.2 * rotationSpeed
          : 0;

    // Al cambiar de sentido, la velocidad pasa suavemente por cero antes de
    // alcanzar el nuevo valor, evitando un giro brusco.
    speedRef.current = THREE.MathUtils.damp(speedRef.current, targetSpeed, 1.33, delta);
    if (orbitRef.current) {
      orbitRef.current.autoRotateSpeed = speedRef.current;
      // Límite radial de paneo: recorta el target a una esfera de radio
      // panRange alrededor del target default. Con 0 queda clavado.
      const t = orbitRef.current.target;
      panTmpVec.set(t.x - DEFAULT_TARGET[0], t.y - DEFAULT_TARGET[1], t.z - DEFAULT_TARGET[2]);
      if (panTmpVec.length() > panRange) {
        panTmpVec.setLength(Math.max(0, panRange));
        t.set(DEFAULT_TARGET[0] + panTmpVec.x, DEFAULT_TARGET[1] + panTmpVec.y, DEFAULT_TARGET[2] + panTmpVec.z);
      }
    }
  });

  return (
    <OrbitControls
      ref={orbitRef}
      mouseButtons={MOUSE_BUTTONS}
      enableDamping
      dampingFactor={0.06}
      autoRotate={mode !== 'off'}
      autoRotateSpeed={speedRef.current}
      onChange={() => {
        const controls = orbitRef.current;
        if (!controls) return;

        const now = performance.now();
        if (now - lastCameraSave.current < 100) return;
        lastCameraSave.current = now;

        const position = controls.object.position;
        const target = controls.target;
        onCameraChange({
          position: [position.x, position.y, position.z],
          target: [target.x, target.y, target.z],
        });
      }}
      target={[0, 1.5, 0]}
      minPolarAngle={0.15}
      maxPolarAngle={Math.PI / 2 - 0.05}
      minDistance={2}
      maxDistance={35}
    />
  );
}

// Vector temporal para el clamp de paneo (una sola ventana Canvas)
const panTmpVec = new THREE.Vector3();

// ── Piso/paredes: nombre del material compartido en Blender ───────────────────
const FLOOR_MATERIAL_NAME = 'Mat_Floor';

// 🎨 Paleta de piso/paredes (se aplica al material Mat_Floor).
// Edita los hex a gusto o agrega/quita entradas; el `id` solo es la key de React.
const WALL_COLORS = [
  { id: 'cyan', label: 'Cyan', hex: '#0d4e58ff' },
  { id: 'magenta', label: 'Magenta', hex: '#5d0e69ff' },
  { id: 'amber', label: 'Ámbar', hex: '#bb8600ff' },
  { id: 'lime', label: 'Lima', hex: '#6aac00ff' },
  { id: 'violet', label: 'Violeta', hex: '#593c9bff' },
  { id: 'red', label: 'Rojo', hex: '#a80000ff' },
  { id: 'blue', label: 'Azul', hex: '#2555a3ff' },
  { id: 'emerald', label: 'Esmeralda', hex: '#007a51ff' },
];

// Three.js aplica el color con RGB. El byte final de la paleta se reserva para
// la vista previa CSS; no se usa como transparencia porque el material es
// compartido por piso y paredes y eso provoca franjas en sus uniones.
const parseWallColor = (value: string) => {
  const clean = value.replace('#', '');
  return { rgb: `#${clean.slice(0, 6)}` };
};

const WALL_COLOR_STORAGE_KEY = 'visualizerWallColor';
const SELECTED_MODEL_STORAGE_KEY = 'visualizerSelectedModel';
const RESPONSE_SPEED_STORAGE_KEY = 'visualizerResponseSpeed';
const HEIGHT_RANGE_STORAGE_KEY = 'visualizerHeightRange';
const BAND_MULTIPLIER_STORAGE_KEY = 'visualizerBandMultiplier';
const ORBIT_ROTATION_MODE_STORAGE_KEY = 'visualizerOrbitRotationMode';
const ORBIT_ROTATION_SPEED_STORAGE_KEY = 'visualizerOrbitRotationSpeed';
const WALL_BRIGHTNESS_STORAGE_KEY = 'visualizerWallBrightness';
const WALL_ROUGHNESS_STORAGE_KEY = 'visualizerWallRoughness';
const CAMERA_STORAGE_KEY = 'visualizerCamera';
const DEFAULT_MODEL = 'default.glb';

const WALL_COLOR_LABEL_KEYS = {
  cyan: 'wallCyan',
  magenta: 'wallMagenta',
  amber: 'wallAmber',
  lime: 'wallLime',
  violet: 'wallViolet',
  red: 'wallRed',
  blue: 'wallBlue',
  emerald: 'wallEmerald',
} as const;

// ── Barras: modos de color (setup independiente del piso/paredes) ─────────────
// 'default': colores emissive originales de Blender. 'single': un solo color
// para las 8 bandas. 'custom': un color manual por banda (orden de BANDS).
const BAR_COLOR_MODES = ['default', 'single', 'custom'] as const;

// 🎨 Colores emissive originales de Blender por banda (orden de BANDS).
// Solo se usan como base inicial del modo personalizado; edítalos a gusto.
const BAR_DEFAULT_HEXES = [
  '#ff0059', // 40Hz
  '#ff3300', // 80Hz
  '#ff9900', // 160Hz
  '#1aff1a', // 400Hz
  '#00ccff', // 1000Hz
  '#004dff', // 2500Hz
  '#8000ff', // 6000Hz
  '#ff00ff', // 12000Hz
];

const BAR_MODE_STORAGE_KEY = 'visualizerBarMode';
const BAR_SINGLE_STORAGE_KEY = 'visualizerBarSingle';
const BAR_CUSTOM_STORAGE_KEY = 'visualizerBarCustom';
// Estilo de barra: 'box' (mallas Blender) o 'cylinder' (procedural, misma
// altura 1 y base en y=0 que la geometría original). Radio 0.15-0.45.
const BAR_STYLE_STORAGE_KEY = 'visualizerBarStyle';
const BAR_RADIUS_STORAGE_KEY = 'visualizerBarRadius';
// Límite radial de paneo (click derecho) en unidades de mundo alrededor del
// target default [0, 1.5, 0]. 0 = paneo bloqueado.
const PAN_RANGE_STORAGE_KEY = 'visualizerPanRange';
const DEFAULT_TARGET: [number, number, number] = [0, 1.5, 0];

// ── Iluminación de barras: parpadeo bipolar (setup persistido) ───────────────
// barEmission: fuerza de parpadeo 0-5 (< 1.0 = desactivado, look Blender fijo).
// emissionSensitivity: velocidad de variación apagado↔pico, 0.2-1.0 paso 0.01.
// DEFAULT_EMISSION: intensidad emissive original de Blender (verificado en
// ambos .glb: emissiveStrength 2).
const BAR_EMISSION_STORAGE_KEY = 'visualizerBarEmission';
const EMISSION_SENSITIVITY_STORAGE_KEY = 'visualizerEmissionSensitivity';
const BLINK_ENABLED_STORAGE_KEY = 'visualizerBlinkEnabled';
const BLINK_SEQUENCE_STORAGE_KEY = 'visualizerBlinkSequence';
const DEFAULT_EMISSION = 2;

// ── Logo OA en el suelo ──────────────────────────────────────────────────────
const LOGO_ENABLED_STORAGE_KEY = 'visualizerLogoEnabled';
const LOGO_SIZE_STORAGE_KEY = 'visualizerLogoSize';
const LOGO_OPACITY_STORAGE_KEY = 'visualizerLogoOpacity';
const LOGO_PULSE_STORAGE_KEY = 'visualizerLogoPulse';
const LOGO_COLOR_ENABLED_STORAGE_KEY = 'visualizerLogoColorEnabled';
const LOGO_COLOR_STORAGE_KEY = 'visualizerLogoColor';
const LOGO_RHYTHM_STORAGE_KEY = 'visualizerLogoRhythm';
const LOGO_BEAM_ENABLED_STORAGE_KEY = 'visualizerLogoBeamEnabled';
const LOGO_BEAM_COLOR_STORAGE_KEY = 'visualizerLogoBeamColor';
const LOGO_BEAM_SPEED_STORAGE_KEY = 'visualizerLogoBeamSpeed';
// Vehículos con el artista en los modelos con carriles (City)
const TRAFFIC_ENABLED_STORAGE_KEY = 'visualizerTrafficEnabled';
// Brazo y cápsula sobre el disco (Vinyl Arena)
const TONEARM_ENABLED_STORAGE_KEY = 'visualizerTonearmEnabled';
const ARM_DESIGN_STORAGE_KEY = 'visualizerArmDesign';
const DECK_ENABLED_STORAGE_KEY = 'visualizerDeckEnabled';
// La ventana principal lee esta clave para saber si debe medir las bandas.
const DECK_EQ_LEDS_STORAGE_KEY = 'visualizerDeckEqLeds';
const DECK_EQ_LED_COLOR_STORAGE_KEY = 'visualizerDeckEqLedColor';
const BELT_COLOR_STORAGE_KEY = 'visualizerBeltColor';
const LABEL_COLOR_STORAGE_KEY = 'visualizerLabelColor';
const LABEL_BORDER_STORAGE_KEY = 'visualizerLabelBorder';
const DISC_MODE_STORAGE_KEY = 'visualizerDiscMode';
const DISC_MODES = ['33', '45', 'fixed'] as const;
type DiscMode = typeof DISC_MODES[number];
const discSpeedOf = (mode: DiscMode) => ((mode === '45' ? 45 : 100 / 3) * Math.PI * 2) / 60;
const DECK_EQ_STORAGE_KEY = 'visualizerDeckEqEnabled';
const DECK_DESIGN_STORAGE_KEY = 'visualizerDeckDesign';
const ARM_DESIGN_KEYS = { curved: 'armCurved', straight: 'armStraight', wood: 'armWood' } as const;
const DECK_DESIGN_KEYS = { dj: 'deckDj', wood: 'deckWood', classic: 'deckClassic', belt: 'deckBelt' } as const;
// Piezas del modelo que van sobre la bandeja; los aros de neón son sólo del suelo.
const DECK_NODES = ['Floor_Disc', 'Floor_Spindle', 'Floor_Strobe'];
const DECK_LOGO_Z = -1.05;
const isHiddenByDeck = (name: string, design: DeckDesign) =>
  name === 'Floor_Rim' || (name === 'Floor_Strobe' && design !== 'dj');
// Balanceo del disco (Vinyl Arena), en grados de inclinación
const WOBBLE_ENABLED_STORAGE_KEY = 'visualizerDiscWobbleEnabled';
const WOBBLE_AMOUNT_STORAGE_KEY = 'visualizerDiscWobbleAmount';
const WOBBLE_MIN = 0.2;
const WOBBLE_MAX = 3.5;
const ORIGIN = new THREE.Vector3();
// Cajas hifi a los lados de las barras (Vinyl Arena)
const SPEAKERS_ENABLED_STORAGE_KEY = 'visualizerSpeakersEnabled';
const SPEAKER_DESIGN_STORAGE_KEY = 'visualizerSpeakerDesign';
const SPEAKER_FINISH_STORAGE_KEY = 'visualizerSpeakerFinish';
const SPEAKER_COLOR_STORAGE_KEY = 'visualizerSpeakerColor';
const SPEAKER_SENSITIVITY_STORAGE_KEY = 'visualizerSpeakerSensitivity';
// Cuadro con la portada en la pared del fondo
const COVER_ENABLED_STORAGE_KEY = 'visualizerCoverEnabled';
const COVER_REQUEST_STORAGE_KEY = 'visualizerCoverRequest';
// A la izquierda: desde la cámara inicial no lo tapan ni los controles ni las barras.
const COVER_POSITION: [number, number, number] = [-38, 8.4, -73.8];
const COVER_SIZE = 9.5;
// Título y artista a la derecha del cuadro, alineados con su borde inferior.
const WALL_TEXT_ENABLED_STORAGE_KEY = 'visualizerWallTextEnabled';
const WALL_TEXT_FONT_STORAGE_KEY = 'visualizerWallTextFont';
const WALL_TEXT_SIZE_STORAGE_KEY = 'visualizerWallTextSize';
const WALL_TEXT_POSITION: [number, number, number] = [-31, 2.1, -73.75];
const WALL_TEXT_WIDTH = 68;
const WALL_FONT_KEYS = {
  modern: 'wallFontModern', classic: 'wallFontClassic', poster: 'wallFontPoster',
  script: 'wallFontScript', typewriter: 'wallFontTypewriter', handwritten: 'wallFontHandwritten',
} as const;
// Zócalos de las paredes
const SKIRTING_ENABLED_STORAGE_KEY = 'visualizerSkirtingEnabled';
const SKIRTING_DESIGN_STORAGE_KEY = 'visualizerSkirtingDesign';
const SKIRTING_KEYS = {
  pine: 'woodPine', oak: 'woodOak', walnut: 'woodWalnut', cherry: 'woodCherry',
  mahogany: 'woodMahogany', beech: 'woodBeech', teak: 'woodTeak', wenge: 'woodWenge',
} as const;
const SPEAKER_DESIGN_KEYS = { tower: 'visualizerSpeakerTower', monitor: 'visualizerSpeakerMonitor', vintage: 'visualizerSpeakerVintage', vanthot: 'visualizerSpeakerVanThot', vanthotWhite: 'visualizerSpeakerVanThotWhite', nearfield: 'visualizerSpeakerNearField', led: 'visualizerSpeakerLed', energy: 'visualizerSpeakerEnergy' } as const;
const SPEAKER_FINISH_KEYS = { dark: 'visualizerFinishDark', wood: 'visualizerFinishWood', custom: 'visualizerBarCustomColor' } as const;

const readStoredColor = (key: string, fallback: string) => {
  try {
    const raw = localStorage.getItem(key);
    return isHexColor(raw) ? raw : fallback;
  } catch {
    return fallback;
  }
};

const readStoredNumber = (key: string, min: number, max: number, fallback: number) => {
  try {
    const raw = localStorage.getItem(key);
    const saved = Number(raw);
    if (raw !== null && Number.isFinite(saved) && saved >= min && saved <= max) return saved;
  } catch { /* noop */ }
  return fallback;
};
const readStoredBoolean = (key: string, fallback: boolean) => {
  try {
    const saved = localStorage.getItem(key);
    if (saved === 'true' || saved === 'false') return saved === 'true';
  } catch { /* noop */ }
  return fallback;
};

const readStoredOption = <T extends string>(key: string, options: readonly T[], fallback: T): T => {
  try {
    const saved = localStorage.getItem(key) as T | null;
    if (saved && options.includes(saved)) return saved;
  } catch { /* noop */ }
  return fallback;
};

const isHexColor = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);

// ── Barras VU: constantes de animación (editables) ────────────────────────────
// MIN_SCALE_Y: nub visible en silencio (~10px). MAX: altura a máximo nivel.
// NOISE_GATE: por debajo de este nivel se considera silencio (el maximizador
// levanta el piso de la señal). BAR_LIFT: micro-separación sobre el piso.
const MIN_SCALE_Y = 0.06;
const MAX_SCALE_Y = 3.5;
const NOISE_GATE = 8 / 255;
const BAR_LIFT = 0.015;

// Distribuye las bandas adicionales en escala logarítmica, que se adapta mejor
// a cómo percibimos las frecuencias. Con x1 se conservan las 8 frecuencias
// originales; x2 y x3 cubren el mismo rango con 16 y 24 puntos reales.
const getExpandedBandFrequency = (audioBandIndex: number, audioBandCount: number) => {
  if (audioBandCount === BANDS.length) return BANDS[audioBandIndex]?.hz ?? BANDS[0].hz;
  const minHz = BANDS[0].hz;
  const maxHz = BANDS[BANDS.length - 1].hz;
  const progress = audioBandCount <= 1 ? 0 : audioBandIndex / (audioBandCount - 1);
  return Math.exp(Math.log(minHz) + progress * (Math.log(maxHz) - Math.log(minHz)));
};

// ── 3D Scene Model Renderer ──────────────────────────────────────────────────
function Bands3DVisualizer({ analyserNode, modelUrl, isPlaying, accentColor, wallColor, responseSpeed, heightRange, bandMultiplier, wallBrightness, wallRoughness, barMode, barSingle, barCustom, barEmission, emissionSensitivity, blinkEnabled, blinkSequence, barStyle, barRadius, showLogo, logoSize, logoOpacity, logoPulse, logoColor, logoRhythm, logoBeam, showTraffic, isChristmas, showTonearm, armDesign, deck, showDeckEq, deckEqLedColor, eqBandLevels, beltColor, labelColor, labelBorder, discMode, discWobble, showSpeakers, speakerDesign, speakerFinish, speakerColor, speakerSensitivity, wallCover, trackCover, showWallText, wallTextFont, wallTextSize, skirting, cartridge, vinylActive, trackProgress, trackTitle, trackArtist }: VisualizerProps) {
  const maxAnisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());
  const groupRef = useRef<THREE.Group>(null);
  const discWarp = useMemo(() => new DiscWarp(), []);
  const discLabelRef = useRef<THREE.Group>(null);
  // De 0 (parado) a 1: las piezas giratorias arrancan y frenan con inercia.
  const spinLevel = useRef(0);
  const gltf = useGLTF(modelUrl) as any;
  const { nodes, materials, scene, animations } = gltf;
  const { actions, names } = useAnimations(animations || [], groupRef);

  const fftSize = 2048;
  const dataArray = useRef(new Uint8Array(fftSize / 2));

  // El origen de las barras está en el centro de la geometría. Guardamos su
  // borde inferior en coordenadas del padre para que el escalado nunca mueva
  // la base: solo cambia el alto visible.
  const baseInfo = useRef<Record<string, { bottomY: number; minY: number; sx: number; sz: number }>>({});
  // Parpadeo por banda: fase del oscilador + envolvente de audio.
  // Las copias del multiplicador comparten material con su banda.
  const blinkPhase = useRef<number[]>([]);
  const blinkEnv = useRef<number[]>([]);
  const sequencePhase = useRef(0);

  // Default, Crystal y Vinyl Arena tienen paredes; City y Synthwave son abiertos.
  const discDeck = nodes?.Tonearm_Pivot && nodes?.Floor_Disc ? deck : null;
  const deckBase = showDeckEq ? EQUALIZER_HEIGHT : 0;
  const logoAnchor = useMemo(() => {
    const anchor: THREE.Object3D | null = nodes?.Logo_Anchor ?? null;
    if (!anchor || !discDeck) return anchor;
    // Más atrás y a la derecha, para que la bandeja no lo tape.
    const moved = anchor.clone();
    moved.position.z = DECK_LOGO_Z;
    moved.position.x += 0.6;
    return moved;
  }, [nodes, discDeck]);
  const hasWalls = !!(nodes?.Floor_Room || nodes?.Floor_Reflective);

  // Determine if this model has the Blender frequency band nodes
  const hasBandNodes = useMemo(() => {
    return BANDS.some((b) => !!nodes?.[b.nodeName]);
  }, [nodes]);

  // Geometría cilíndrica compartida (altura 1, base en y=0 como la original).
  // Se recrea solo al cambiar estilo o radio; se libera la anterior.
  const cylGeometry = useMemo(() => {
    if (barStyle !== 'cylinder') return null;
    const geo = new THREE.CylinderGeometry(barRadius, barRadius, 1, 24);
    geo.translate(0, 0.5, 0);
    return geo;
  }, [barStyle, barRadius]);

  useEffect(() => {
    return () => {
      cylGeometry?.dispose();
    };
  }, [cylGeometry]);

  // Crear copias laterales de cada barra según el valor seleccionado.
  const bandInstances = useMemo(() => {
    if (!hasBandNodes || !nodes) return [];

    const copies = Math.max(1, Math.round(bandMultiplier));
    const sourcePositions = BANDS
      .map((band) => (nodes[band.nodeName] as THREE.Mesh | undefined)?.position.x)
      .filter((x): x is number => typeof x === 'number')
      .sort((a, b) => a - b);
    const uniquePositions = sourcePositions.filter(
      (x, index) => index === 0 || Math.abs(x - sourcePositions[index - 1]) > 0.0001
    );
    const gaps = uniquePositions
      .slice(1)
      .map((x, index) => x - uniquePositions[index])
      .filter((gap) => gap > 0.0001);
    const spacing = gaps.length > 0
      ? gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length
      : 0.16;
    const modelCenterX = uniquePositions.length > 1
      ? (uniquePositions[0] + uniquePositions[uniquePositions.length - 1]) / 2
      : 0;
    const audioBandCount = BANDS.length * copies;
    const instances: Array<{ key: string; hz: number; bandIndex: number; audioBandIndex: number; mesh: THREE.Mesh }> = [];

    BANDS.forEach((band, bandIndex) => {
      const source = nodes[band.nodeName] as THREE.Mesh | undefined;
      if (!source) return;

      for (let copyIndex = 0; copyIndex < copies; copyIndex += 1) {
        const audioBandIndex = bandIndex * copies + copyIndex;
        // En modo cilindro se crea malla procedural con el MISMO material de
        // la banda (colores, emisión y parpadeo aplican gratis). Las mallas
        // Blender originales nunca se renderizan (solo las instancias).
        const mesh = barStyle === 'cylinder' && cylGeometry
          ? new THREE.Mesh(cylGeometry, (source as THREE.Mesh).material)
          : (source as THREE.Mesh).clone();
        // Modelos con textura por altura (extras.tileUV): cada barra necesita
        // sus propias UV para repetir la textura en vez de estirarla.
        if (source.userData.tileUV) {
          mesh.geometry = mesh.geometry.clone();
          mesh.userData.tileBaseV = Array.from(mesh.geometry.getAttribute('uv').array).filter((_, i) => i % 2 === 1);
        }
        mesh.name = `${band.nodeName}_copy_${copyIndex}_${barStyle}`;
        mesh.position.copy(source.position);
        // Escalamos la disposición completa para que cada copia conserve el
        // mismo paso que las barras originales, incluida la separación entre
        // el final de un grupo y el inicio del siguiente.
        mesh.position.x = modelCenterX
          + (source.position.x - modelCenterX) * copies
          + (copyIndex - (copies - 1) / 2) * spacing;
        instances.push({
          key: `${band.nodeName}_${copyIndex}_${barStyle}`,
          hz: getExpandedBandFrequency(audioBandIndex, audioBandCount),
          bandIndex,
          audioBandIndex,
          mesh,
        });
      }
    });

    return instances;
  }, [hasBandNodes, nodes, bandMultiplier, barStyle, barRadius, cylGeometry]);

  useEffect(() => () => {
    bandInstances.forEach(({ mesh }) => {
      if (mesh.userData.tileBaseV) mesh.geometry.dispose();
    });
  }, [bandInstances]);

  // Al cambiar de modelo, invalidar la caché de bases y remedir el techo del piso
  useEffect(() => {
    baseInfo.current = {};
    blinkPhase.current = [];
    blinkEnv.current = [];
    sequencePhase.current = 0;
  }, [modelUrl, nodes, bandMultiplier, barStyle]);

  // Nodos de piso/paredes: todos los que empiecen con 'Floor'
  // (1 plano en el modelo viejo, 5 en el nuevo con paredes)
  const floorNodes = useMemo(() => {
    if (!nodes) return [];
    return Object.keys(nodes).filter((k) => k.startsWith('Floor'));
  }, [nodes]);

  // Carriles para los vehículos: solo los modelos con nodos Traffic_Lane_*.
  const trafficLanes = useMemo(() => Object.keys(nodes ?? {})
    .filter((name) => name.startsWith('Traffic_Lane'))
    .sort()
    .map((name) => nodes[name] as THREE.Object3D), [nodes]);

  // El suelo se mira casi de canto: sin anisotropía los detalles finos (surcos,
  // rejillas) se emborronan.
  useEffect(() => {
    floorNodes.forEach((name) => {
      // Lo translúcido del suelo se pinta antes que las barras translúcidas.
      if ((nodes[name].material as THREE.Material | undefined)?.transparent) nodes[name].renderOrder = -1;
      const mat = nodes[name].material as THREE.MeshStandardMaterial | undefined;
      [mat?.map, mat?.emissiveMap].forEach((texture) => {
        if (!texture || texture.anisotropy === maxAnisotropy) return;
        texture.anisotropy = maxAnisotropy;
        texture.needsUpdate = true;
      });
    });
  }, [floorNodes, nodes, maxAnisotropy]);

  // Aplicar el color elegido al material compartido de piso/paredes (Mat_Floor).
  // Las barras usan sus propios materiales y no se ven afectadas.
  useEffect(() => {
    if (!wallColor || !materials) return;
    const mat = materials[FLOOR_MATERIAL_NAME] as THREE.MeshStandardMaterial | undefined;
    if (!mat) return;
    try {
      const { rgb } = parseWallColor(wallColor);
      mat.color?.set(rgb);
      mat.transparent = false;
      mat.opacity = 1;
      if ((mat as any).emissive) {
        (mat as any).emissive.set(rgb);
        mat.emissiveIntensity = wallBrightness;
      }
      mat.roughness = wallRoughness;
      mat.needsUpdate = true;
    } catch { /* material no compatible, se ignora */ }
  }, [wallColor, wallBrightness, wallRoughness, materials, modelUrl]);

  // Snapshot de los colores emissive originales de Blender por modelo.
  // useGLTF cachea los materiales, así que se fotografían antes de la primera
  // mutación para que el modo 'default' restaure el look exacto.
  const barOriginals = useRef<Record<string, Record<string, { color: string; emissive: string; emissiveIntensity: number }>>>({});

  // Aplicar el setup de color de barras (independiente de piso/paredes).
  // Resuelve cada material vía nodes[Bar_*].material.name (robusto ante clones).
  useEffect(() => {
    if (!materials || !nodes) return;
    if (!barOriginals.current[modelUrl]) {
      const snap: Record<string, { color: string; emissive: string; emissiveIntensity: number }> = {};
      BANDS.forEach((band) => {
        const mesh = nodes[band.nodeName] as THREE.Mesh | undefined;
        const mat = mesh?.material as THREE.MeshStandardMaterial | undefined;
        const name = (mat as any)?.name;
        if (!mat || !name || snap[name]) return;
        try {
          snap[name] = {
            color: `#${(mat.color as THREE.Color)?.getHexString?.() || '000000'}`,
            emissive: `#${(mat.emissive as THREE.Color)?.getHexString?.() || '000000'}`,
            emissiveIntensity: typeof mat.emissiveIntensity === 'number' ? mat.emissiveIntensity : 1,
          };
        } catch { /* se ignora */ }
      });
      barOriginals.current[modelUrl] = snap;
    }
    const snap = barOriginals.current[modelUrl];
    BANDS.forEach((band, bandIndex) => {
      const mesh = nodes[band.nodeName] as THREE.Mesh | undefined;
      const mat = mesh?.material as THREE.MeshStandardMaterial | undefined;
      const name = (mat as any)?.name as string | undefined;
      if (!mat || !name) return;
      try {
        if (barMode === 'single' && isHexColor(barSingle)) {
          (mat.emissive as THREE.Color)?.set?.(barSingle);
        } else if (barMode === 'custom' && isHexColor(barCustom?.[bandIndex])) {
          (mat.emissive as THREE.Color)?.set?.(barCustom[bandIndex]);
        } else {
          // 'default' o valores inválidos: restaurar original de Blender
          const orig = snap[name];
          if (!orig) return;
          (mat.color as THREE.Color)?.set?.(orig.color);
          (mat.emissive as THREE.Color)?.set?.(orig.emissive);
          mat.emissiveIntensity = orig.emissiveIntensity;
        }
        mat.needsUpdate = true;
      } catch { /* material no compatible, se ignora */ }
    });
  }, [barMode, barSingle, barCustom, materials, nodes, modelUrl]);

  // Handle embedded Blender animations (if any)
  useEffect(() => {
    if (!names || names.length === 0) return;
    names.forEach((name) => {
      const action = actions[name];
      if (action) {
        if (isPlaying) {
          action.reset().fadeIn(0.3).play();
        } else {
          action.fadeOut(0.5);
        }
      }
    });
  }, [isPlaying, actions, names]);

  useFrame((_, delta) => {
    if (!analyserNode) return;
    // dt capado para que un frame largo no dispare la fase del parpadeo
    const dt = Math.min(Math.max(delta || 0, 0), 0.05);

    analyserNode.getByteFrequencyData(dataArray.current);
    const sampleRate = analyserNode.context?.sampleRate || 44100;

    if (hasBandNodes) {
      if (blinkSequence === 'sequential' || blinkSequence === 'pingpong') {
        // El ping-pong necesita recorrer toda la escala de frecuencias con
        // más agilidad: velocidad base x3 frente al modo secuencial.
        sequencePhase.current += dt * emissionSensitivity * (blinkSequence === 'pingpong' ? 12.6 : 1.4);
      }
      const audioBandCount = Math.max(1, bandInstances.length);
      const pingPongLength = audioBandCount - 1;
      const pingPongCycle = pingPongLength * 2;
      const pingPongPhase = pingPongCycle > 0 ? sequencePhase.current % pingPongCycle : 0;
      const pingPongPosition = pingPongPhase <= pingPongLength
        ? pingPongPhase
        : pingPongCycle - pingPongPhase;
      bandInstances.forEach((instance) => {
        const mesh = instance.mesh;

        // ── Borde inferior local de la geometría (una sola vez por barra) ──
        let base = baseInfo.current[instance.key];
        if (!base) {
          const geom = mesh.geometry as THREE.BufferGeometry | undefined;
          let minY = -0.5;
          if (geom) {
            if (!geom.boundingBox) geom.computeBoundingBox();
            if (geom.boundingBox) minY = geom.boundingBox.min.y;
          }
          base = {
            bottomY: mesh.position.y + minY * mesh.scale.y,
            minY,
            sx: mesh.scale.x,
            sz: mesh.scale.z,
          };
          baseInfo.current[instance.key] = base;
        }

        // Calcular el índice de frecuencia correspondiente
        const index = Math.floor((instance.hz / sampleRate) * fftSize);
        let raw = isPlaying ? (dataArray.current[index] || 0) / 255 : 0; // 0.0 a 1.0
        // Puerta de ruido: el maximizador levanta el piso de la señal,
        // sin esto las bandas en silencio nunca bajan
        if (raw < NOISE_GATE) raw = 0;
        // Curva leve para que los graves no saturen y los medios respondan
        const intensity = Math.min(1, Math.pow(raw, 0.8));

        // VU-meter vertical: nub mínimo en silencio, máxima MAX_SCALE_Y
        const maxScaleY = MAX_SCALE_Y * heightRange;
        const targetY = MIN_SCALE_Y + intensity * (maxScaleY - MIN_SCALE_Y);

        // Ataque rápido / caída lenta estilo VU
        // Todas las velocidades de respuesta se aceleran un 50% manteniendo
        // las mismas opciones visibles y los mismos valores guardados.
        const rate = Math.min(1, (targetY > mesh.scale.y ? 0.45 : 0.12) * responseSpeed * 1.5);
        const nextY = THREE.MathUtils.lerp(mesh.scale.y, targetY, rate);

        // Congelar horizontal y reubicar el centro para conservar exactamente
        // el borde inferior original. No se acumula position.y frame a frame.
        mesh.scale.x = base.sx;
        mesh.scale.z = base.sz;
        mesh.scale.y = nextY;
        mesh.position.y = base.bottomY - base.minY * nextY + BAR_LIFT;
        const tileBaseV = mesh.userData.tileBaseV as number[] | undefined;
        if (tileBaseV) {
          const uv = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute;
          tileBaseV.forEach((v, i) => uv.setY(i, v * nextY));
          uv.needsUpdate = true;
        }

        // ── Parpadeo bipolar rítmico ──
        // Switch apagado → 2 fijo (look Blender default).
        // Encendido → oscila entre apagado (0, silencio) y la fuerza a pleno audio.
        // El fader regula la velocidad de variación apagado↔pico.
        const bandIdx = instance.audioBandIndex;
        const prevEnv = blinkEnv.current[bandIdx] ?? 0;
        const envRate = intensity > prevEnv ? 0.5 : 0.15;
        const env = THREE.MathUtils.lerp(prevEnv, intensity, Math.min(1, envRate));
        blinkEnv.current[bandIdx] = env;
        const freq = emissionSensitivity * (0.6 + 2.4 * env);
        const phase = blinkSequence === 'sequential'
          ? sequencePhase.current + bandIdx * (Math.PI * 2 / audioBandCount)
          : (blinkPhase.current[bandIdx] ?? bandIdx * 1.618)
            + dt * Math.PI * 2 * freq;
        blinkPhase.current[bandIdx] = phase;
        const pulse = ((Math.sin(phase) + 1) / 2) * Math.min(1, env * 1.5);
        const pingPongBlackBand = Math.round(pingPongPosition);
        const nextEmission = !blinkEnabled
          ? DEFAULT_EMISSION
          : blinkSequence === 'pingpong'
            ? (bandIdx === pingPongBlackBand ? 0 : Math.min(5, Math.max(0, barEmission)))
            : Math.min(5, Math.max(0, barEmission * pulse));
        const bandMat = mesh.material as THREE.MeshStandardMaterial | undefined;
        if (bandMat && (bandMat as any).emissive) {
          try { bandMat.emissiveIntensity = nextEmission; } catch { /* noop */ }
        }
      });
      // Piezas giratorias del modelo (extras.spin, en rad/s)
      spinLevel.current = THREE.MathUtils.damp(spinLevel.current, isPlaying ? 1 : 0, 5, dt);
      if (spinLevel.current > 0.001) {
        floorNodes.forEach((name) => {
          const { spin, warpRadius } = nodes[name].userData ?? {};
          if (spin) nodes[name].rotation.y += (warpRadius ? -discSpeedOf(discMode) : spin) * spinLevel.current * dt;
        });
      }
      // Balanceo del disco (extras.warpRadius); la etiqueta gira con él, salvo que se elija fija.
      const disc = floorNodes.find((name) => nodes[name].userData?.warpRadius);
      if (disc) {
        discWarp.update(nodes[disc], discWobble, dt);
        if (discLabelRef.current) {
          discLabelRef.current.position.y = nodes.Track_Label.position.y + discWarp.lift;
          discLabelRef.current.quaternion.copy(discMode === 'fixed' ? discWarp.tilt : nodes[disc].quaternion);
        }
      }
    } else if (groupRef.current) {
      // Generic model fallback: react to bass and average volume
      const bassIntensity = isPlaying ? (dataArray.current[2] || 0) / 255 : 0;
      const targetScale = 1 + bassIntensity * 0.15;
      groupRef.current.scale.set(
        THREE.MathUtils.lerp(groupRef.current.scale.x, targetScale, 0.2),
        THREE.MathUtils.lerp(groupRef.current.scale.y, targetScale, 0.2),
        THREE.MathUtils.lerp(groupRef.current.scale.z, targetScale, 0.2)
      );
    }
  });

  return (
    <group ref={groupRef} dispose={null}>
      {hasBandNodes ? (
        <>
          {bandInstances.map((instance) => (
            <primitive key={instance.key} object={instance.mesh} />
          ))}
          {floorNodes.filter((name) => !discDeck || !(DECK_NODES.includes(name) || isHiddenByDeck(name, discDeck))).map((name) => (
            <primitive key={name} object={nodes[name]} />
          ))}
        </>
      ) : (
        <primitive object={scene} />
      )}
      {/* Disco, etiqueta y brazo: en el suelo o, juntos, sobre la bandeja */}
      <group scale={discDeck ? DECK_SCALE : 1} position={[0, 0, discDeck ? DECK_OFFSET_Z : 0]}>
        {discDeck && showDeckEq && <DeckEqualizer design={discDeck} isPlaying={isPlaying} meterColor={deckEqLedColor} bandLevels={eqBandLevels} />}
        {discDeck && (
          <group position={[0, deckBase, 0]}>
            <TurntableDeck design={discDeck} isPlaying={isPlaying} discSpeed={discSpeedOf(discMode)} beltColor={beltColor} disc={nodes.Floor_Disc} pivot={nodes.Tonearm_Pivot} />
          </group>
        )}
        <group position={[0, discDeck ? deckBase + deckTop(discDeck) : 0, 0]}>
          {discDeck && floorNodes.filter((name) => DECK_NODES.includes(name) && !isHiddenByDeck(name, discDeck)).map((name) => (
            <primitive key={name} object={nodes[name]} />
          ))}
          {nodes?.Track_Label && (
            <group ref={discLabelRef} position={nodes.Track_Label.position}>
              <VinylTrackLabel
                position={ORIGIN}
                radius={nodes.Track_Label.userData.radius ?? 1}
                title={trackTitle}
                artist={trackArtist}
                cover={trackCover}
                color={labelColor}
                borderColor={labelBorder}
                fixed={discMode === 'fixed'}
              />
            </group>
          )}
          {showTonearm && nodes?.Tonearm_Pivot && nodes?.Floor_Disc && (
            <VinylTonearm
              design={armDesign}
              pivot={nodes.Tonearm_Pivot}
              cartridge={cartridge}
              vinylActive={vinylActive}
              isPlaying={isPlaying}
              progress={trackProgress}
              disc={nodes.Floor_Disc}
              labelRadius={nodes.Track_Label?.userData.radius ?? 1}
              warp={discWarp}
            />
          )}
        </group>
      </group>
      {showSpeakers && nodes?.Speaker_Anchor && (
        <HifiSpeakers
          analyserNode={analyserNode}
          isPlaying={isPlaying}
          anchor={nodes.Speaker_Anchor}
          spread={(Math.max(1, Math.round(bandMultiplier)) - 1) * (nodes.Speaker_Anchor.userData.spread ?? 0)}
          design={speakerDesign}
          finish={speakerFinish}
          color={speakerColor}
          sensitivity={speakerSensitivity}
        />
      )}
      {hasWalls && skirting && <WoodSkirting design={skirting} />}
      {hasWalls && wallCover && (
        <CoverFrame src={wallCover} position={COVER_POSITION} size={COVER_SIZE} />
      )}
      {hasWalls && showWallText && (
        <WallTrackText
          title={trackTitle}
          artist={trackArtist}
          font={wallTextFont}
          scale={wallTextSize}
          position={WALL_TEXT_POSITION}
          maxWidth={WALL_TEXT_WIDTH}
        />
      )}
      {isChristmas && (
        <ChristmasScene analyserNode={analyserNode} isPlaying={isPlaying} anchor={nodes?.Santa_Anchor ?? null} />
      )}
      {showTraffic && trafficLanes.length > 0 && (
        <CityTraffic lanes={trafficLanes} artist={trackArtist} isPlaying={isPlaying} />
      )}
      {showLogo && (
        <OaFloorLogo
          analyserNode={analyserNode}
          isPlaying={isPlaying}
          anchor={logoAnchor}
          size={logoSize}
          opacity={logoOpacity}
          pulse={logoPulse}
          color={logoColor}
          rhythm={logoRhythm}
          beam={logoBeam}
        />
      )}
    </group>
  );
}

// ── Dynamic 3D Models Discovery ──────────────────────────────────────────────
// Reads models from Vite asset glob and falls back to standard path
const discoveredGlbModules = import.meta.glob<{ default: string }>('/src/assets/3d_glb/*.glb', {
  eager: true,
});

function getDiscoveredModels(): Record<string, string> {
  const models: Record<string, string> = {};
  for (const path in discoveredGlbModules) {
    const filename = path.split('/').pop() || 'model.glb';
    const mod = discoveredGlbModules[path] as any;
    models[filename] = typeof mod === 'string' ? mod : mod?.default || String(mod);
  }
  // Default fallback if the bundler has not matched the base model.
  if (!models[DEFAULT_MODEL]) {
    models[DEFAULT_MODEL] = new URL(
      '../assets/3d_glb/default.glb',
      import.meta.url
    ).href;
  }
  return models;
}

/** Fila de botones para elegir el diseño de un extra. */
function OptionButtons<T extends string>({ options, value, onChange, enabled, accentColor, label }: {
  options: readonly T[]; value: T; onChange: (value: T) => void; enabled: boolean; accentColor: string; label: (option: T) => string;
}) {
  return (
    <div style={{ display: 'flex', gap: '6px', margin: '10px 0 16px 21px', maxWidth: '460px', opacity: enabled ? 1 : 0.35 }}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          disabled={!enabled}
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          style={{
            flex: 1,
            padding: '7px 4px',
            borderRadius: '6px',
            border: value === option ? `1px solid ${accentColor}` : '1px solid rgba(255,255,255,0.12)',
            background: value === option ? 'rgba(255,255,255,0.1)' : 'transparent',
            color: 'inherit',
            fontSize: '10px',
            fontWeight: 700,
            cursor: enabled ? 'pointer' : 'default',
          }}
        >
          {label(option)}
        </button>
      ))}
    </div>
  );
}

// ── Main Visualizer Window Component ─────────────────────────────────────────
export default function VisualizerWindow() {
  const { isLight, activeSkin } = useThemeSync();
  const accentColor = activeSkin.accentColor || '#38bdf8';

  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('language');
    if (saved) return saved;
    const sysLang = window.navigator.language.split('-')[0];
    return translations[sysLang] ? sysLang : 'en';
  });

  const t = (key: keyof typeof translations['en']) =>
    translations[language]?.[key] || translations.en?.[key] || key;

  // Window State
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [track, setTrack] = useState({ title: '', artist: '', cartridge: '', vinylActive: false });
  // En una ref: cambia en cada paquete y no debe volver a renderizar.
  const trackProgressRef = useRef(0);
  // Llega con cada paquete de audio: solo se actualiza si algo cambió.
  const updateTrack = (next: any) => {
    if (!next) return;
    trackProgressRef.current = Number.isFinite(next.progress) ? next.progress : 0;
    const title = String(next.title ?? '');
    const artist = String(next.artist ?? '');
    const cartridge = String(next.cartridge ?? '');
    const vinylActive = next.vinylActive === true;
    setTrack((prev) => (
      prev.title === title && prev.artist === artist && prev.cartridge === cartridge && prev.vinylActive === vinylActive
        ? prev
        : { title, artist, cartridge, vinylActive }
    ));
  };
  const [modelsMap, setModelsMap] = useState<Record<string, string>>(getDiscoveredModels);
  // Último modelo usado (persistido: al reabrir carga el que el usuario dejó)
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(SELECTED_MODEL_STORAGE_KEY);
      if (saved) return saved;
    } catch { /* sin acceso a localStorage */ }
    return DEFAULT_MODEL;
  });
  // Color de piso/paredes (persistido)
  const [wallColor, setWallColor] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(WALL_COLOR_STORAGE_KEY);
      if (saved) return saved;
    } catch { /* sin acceso a localStorage */ }
    return WALL_COLORS[0].hex;
  });
  const [responseSpeed, setResponseSpeed] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(RESPONSE_SPEED_STORAGE_KEY));
      if ([0.5, 1, 1.5, 2].includes(saved)) return saved;
    } catch { /* sin acceso a localStorage */ }
    return 1;
  });
  const [heightRange, setHeightRange] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(HEIGHT_RANGE_STORAGE_KEY));
      if ([1, 1.5, 2, 3].includes(saved)) return saved;
    } catch { /* sin acceso a localStorage */ }
    return 1;
  });
  const [bandMultiplier, setBandMultiplier] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(BAND_MULTIPLIER_STORAGE_KEY));
      if ([1, 2, 3].includes(saved)) return saved;
    } catch { /* sin acceso a localStorage */ }
    return 1;
  });
  const [wallBrightness, setWallBrightness] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(WALL_BRIGHTNESS_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= 0 && saved <= 2) return saved;
    } catch { /* noop */ }
    return 0.6;
  });
  const [wallRoughness, setWallRoughness] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(WALL_ROUGHNESS_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= 0.05 && saved <= 1) return saved;
    } catch { /* noop */ }
    return 0.35;
  });
  // Setup de colores de barras (independiente de piso/paredes, persistido)
  const [barMode, setBarMode] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(BAR_MODE_STORAGE_KEY);
      if ((BAR_COLOR_MODES as readonly string[]).includes(saved || '')) return saved as string;
    } catch { /* noop */ }
    return 'default';
  });
  const [barSingle, setBarSingle] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(BAR_SINGLE_STORAGE_KEY);
      if (isHexColor(saved)) return saved;
    } catch { /* noop */ }
    return '#22d3ee';
  });
  const [barCustom, setBarCustom] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(BAR_CUSTOM_STORAGE_KEY) || 'null');
      if (Array.isArray(saved) && saved.length === BANDS.length && saved.every(isHexColor)) {
        return saved as string[];
      }
    } catch { /* noop */ }
    return [...BAR_DEFAULT_HEXES];
  });
  // Iluminación de barras (persistida): fuerza 1.0-5.0, velocidad y switch.
  // Switch default activo para conservar el setup actual.
  // Guardados viejos de fuerza < 1.0 (época del umbral) se normalizan a 2.0.
  const [barEmission, setBarEmission] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(BAR_EMISSION_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= 1 && saved <= 5) return saved;
    } catch { /* noop */ }
    return 2;
  });
  const [blinkEnabled, setBlinkEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(BLINK_ENABLED_STORAGE_KEY);
      if (saved === 'true') return true;
      if (saved === 'false') return false;
    } catch { /* noop */ }
    return true;
  });
  const [blinkSequence, setBlinkSequence] = useState<BlinkSequenceMode>(() => {
    try {
      const saved = localStorage.getItem(BLINK_SEQUENCE_STORAGE_KEY);
      if (saved === 'sequential') return 'sequential';
      if (saved === 'pingpong') return 'pingpong';
    } catch { /* noop */ }
    return 'independent';
  });
  // Estilo de barra: 'box' (Blender) o 'cylinder' (procedural). Radio del
  // cilindro 0.15-0.45 (default 0.3 = mismo ancho que la caja).
  const [barStyle, setBarStyle] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(BAR_STYLE_STORAGE_KEY);
      if (saved === 'cylinder' || saved === 'box') return saved;
    } catch { /* noop */ }
    return 'box';
  });
  const [barRadius, setBarRadius] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(BAR_RADIUS_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= 0.15 && saved <= 0.45) return saved;
    } catch { /* noop */ }
    return 0.3;
  });
  // Límite radial de paneo en unidades de mundo (0 = bloqueado).
  const [panRange, setPanRange] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(PAN_RANGE_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= 0 && saved <= 10) return saved;
    } catch { /* noop */ }
    return 4;
  });
  // Logo OA en el suelo (persistido)
  const [showLogo, setShowLogo] = useState(() => readStoredBoolean(LOGO_ENABLED_STORAGE_KEY, false));
  const [logoSize, setLogoSize] = useState(() => readStoredNumber(LOGO_SIZE_STORAGE_KEY, 0.5, 1.5, 1));
  const [logoOpacity, setLogoOpacity] = useState(() => readStoredNumber(LOGO_OPACITY_STORAGE_KEY, 0.1, 1, 1));
  const [logoPulse, setLogoPulse] = useState(() => readStoredBoolean(LOGO_PULSE_STORAGE_KEY, true));
  const [logoColorEnabled, setLogoColorEnabled] = useState(() => readStoredBoolean(LOGO_COLOR_ENABLED_STORAGE_KEY, false));
  const [logoColor, setLogoColor] = useState(() => readStoredColor(LOGO_COLOR_STORAGE_KEY, '#ff5200'));
  const [logoRhythm, setLogoRhythm] = useState(() => readStoredBoolean(LOGO_RHYTHM_STORAGE_KEY, false));
  const [logoBeamEnabled, setLogoBeamEnabled] = useState(() => readStoredBoolean(LOGO_BEAM_ENABLED_STORAGE_KEY, false));
  const [logoBeamColor, setLogoBeamColor] = useState(() => readStoredColor(LOGO_BEAM_COLOR_STORAGE_KEY, '#38c8ff'));
  const [logoBeamSpeed, setLogoBeamSpeed] = useState(() => readStoredNumber(LOGO_BEAM_SPEED_STORAGE_KEY, 0.3, 3, 1.2));
  const logoBeam = useMemo(
    () => (logoBeamEnabled ? { color: logoBeamColor, speed: logoBeamSpeed } : null),
    [logoBeamEnabled, logoBeamColor, logoBeamSpeed],
  );
  // Decoración navideña automática según la fecha del equipo
  const isChristmas = useChristmasSeason();
  const [armDesign, setArmDesign] = useState(() => readStoredOption(ARM_DESIGN_STORAGE_KEY, ARM_DESIGNS, 'curved'));
  const [showDeck, setShowDeck] = useState(() => readStoredBoolean(DECK_ENABLED_STORAGE_KEY, false));
  const [showDeckEqLeds, setShowDeckEqLeds] = useState(() => readStoredBoolean(DECK_EQ_LEDS_STORAGE_KEY, false));
  const [deckEqLedColor, setDeckEqLedColor] = useState(() => readStoredColor(DECK_EQ_LED_COLOR_STORAGE_KEY, '#ff2a1a'));
  const eqBandLevels = useRef<number[]>([]);
  const [beltColor, setBeltColor] = useState(() => readStoredColor(BELT_COLOR_STORAGE_KEY, BELT_DEFAULT_COLOR));
  const [labelColor, setLabelColor] = useState(() => readStoredColor(LABEL_COLOR_STORAGE_KEY, LABEL_DEFAULT_COLOR));
  const [labelBorder, setLabelBorder] = useState(() => readStoredColor(LABEL_BORDER_STORAGE_KEY, LABEL_DEFAULT_BORDER));
  const [discMode, setDiscMode] = useState(() => readStoredOption(DISC_MODE_STORAGE_KEY, DISC_MODES, '33'));
  const [showDeckEq, setShowDeckEq] = useState(() => readStoredBoolean(DECK_EQ_STORAGE_KEY, false));
  const [deckDesign, setDeckDesign] = useState(() => readStoredOption(DECK_DESIGN_STORAGE_KEY, DECK_DESIGNS, 'dj'));
  const [showTonearm, setShowTonearm] = useState(() => readStoredBoolean(TONEARM_ENABLED_STORAGE_KEY, false));
  const [wobbleEnabled, setWobbleEnabled] = useState(() => readStoredBoolean(WOBBLE_ENABLED_STORAGE_KEY, false));
  const [wobbleAmount, setWobbleAmount] = useState(() => readStoredNumber(WOBBLE_AMOUNT_STORAGE_KEY, WOBBLE_MIN, WOBBLE_MAX, 1.5));
  const [showSpeakers, setShowSpeakers] = useState(() => readStoredBoolean(SPEAKERS_ENABLED_STORAGE_KEY, false));
  const [speakerDesign, setSpeakerDesign] = useState(() => readStoredOption(SPEAKER_DESIGN_STORAGE_KEY, SPEAKER_DESIGNS, 'tower'));
  const [speakerFinish, setSpeakerFinish] = useState(() => readStoredOption(SPEAKER_FINISH_STORAGE_KEY, SPEAKER_FINISHES, 'wood'));
  const [speakerColor, setSpeakerColor] = useState(() => {
    const saved = localStorage.getItem(SPEAKER_COLOR_STORAGE_KEY);
    return isHexColor(saved) ? saved : '#c92a2a';
  });
  const [speakerSensitivity, setSpeakerSensitivity] = useState(() => readStoredNumber(SPEAKER_SENSITIVITY_STORAGE_KEY, 0, 2, 1));
  const [showCover, setShowCover] = useState(() => readStoredBoolean(COVER_ENABLED_STORAGE_KEY, false));
  const [showWallText, setShowWallText] = useState(() => readStoredBoolean(WALL_TEXT_ENABLED_STORAGE_KEY, false));
  const [wallTextFont, setWallTextFont] = useState(() => readStoredOption(WALL_TEXT_FONT_STORAGE_KEY, WALL_FONTS, 'modern'));
  const [wallTextSize, setWallTextSize] = useState(() => readStoredNumber(WALL_TEXT_SIZE_STORAGE_KEY, 0.5, 2, 1));
  const [showSkirting, setShowSkirting] = useState(() => readStoredBoolean(SKIRTING_ENABLED_STORAGE_KEY, false));
  const [skirtingDesign, setSkirtingDesign] = useState(() => readStoredOption(SKIRTING_DESIGN_STORAGE_KEY, SKIRTING_DESIGNS, 'oak'));
  const [cover, setCover] = useState<string | null>(null);
  const [showTraffic, setShowTraffic] = useState(() => readStoredBoolean(TRAFFIC_ENABLED_STORAGE_KEY, false));
  const [emissionSensitivity, setEmissionSensitivity] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(EMISSION_SENSITIVITY_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= 0.2 && saved <= 1) return saved;
    } catch { /* noop */ }
    return 1;
  });
  const [orbitRotationMode, setOrbitRotationMode] = useState<OrbitRotationMode>(() => {
    try {
      const saved = localStorage.getItem(ORBIT_ROTATION_MODE_STORAGE_KEY);
      if (saved === 'clockwise' || saved === 'counterclockwise' || saved === 'random') return saved;
    } catch { /* noop */ }
    return 'off';
  });
  const [randomRotationDirection, setRandomRotationDirection] = useState<1 | -1>(1);
  const [rotationSpeed, setRotationSpeed] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(ORBIT_ROTATION_SPEED_STORAGE_KEY));
      if ([0.2, 0.3, 0.5, 1].includes(saved)) return saved;
    } catch { /* noop */ }
    return 1;
  });
  const [initialCamera] = useState<CameraState | null>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CAMERA_STORAGE_KEY) || 'null');
      if (
        Array.isArray(saved?.position) && saved.position.length === 3 &&
        Array.isArray(saved?.target) && saved.target.length === 3 &&
        saved.position.every((value: unknown) => typeof value === 'number' && Number.isFinite(value)) &&
        saved.target.every((value: unknown) => typeof value === 'number' && Number.isFinite(value))
      ) {
        return { position: saved.position, target: saved.target } as CameraState;
      }
    } catch { /* noop */ }
    return null;
  });
  const controlsRef = useRef<any>(null);

  useEffect(() => {
    try { localStorage.setItem(ORBIT_ROTATION_MODE_STORAGE_KEY, orbitRotationMode); } catch { /* noop */ }
  }, [orbitRotationMode]);

  useEffect(() => {
    try { localStorage.setItem(ORBIT_ROTATION_SPEED_STORAGE_KEY, String(rotationSpeed)); } catch { /* noop */ }
  }, [rotationSpeed]);
  useEffect(() => {
    try { localStorage.setItem(WALL_BRIGHTNESS_STORAGE_KEY, String(wallBrightness)); } catch { /* noop */ }
  }, [wallBrightness]);
  useEffect(() => {
    try { localStorage.setItem(WALL_ROUGHNESS_STORAGE_KEY, String(wallRoughness)); } catch { /* noop */ }
  }, [wallRoughness]);
  useEffect(() => {
    try { localStorage.setItem(BAR_MODE_STORAGE_KEY, barMode); } catch { /* noop */ }
  }, [barMode]);
  useEffect(() => {
    try { localStorage.setItem(BAR_SINGLE_STORAGE_KEY, barSingle); } catch { /* noop */ }
  }, [barSingle]);
  useEffect(() => {
    try { localStorage.setItem(BAR_CUSTOM_STORAGE_KEY, JSON.stringify(barCustom)); } catch { /* noop */ }
  }, [barCustom]);
  useEffect(() => {
    try { localStorage.setItem(BAR_EMISSION_STORAGE_KEY, String(barEmission)); } catch { /* noop */ }
  }, [barEmission]);
  useEffect(() => {
    try { localStorage.setItem(EMISSION_SENSITIVITY_STORAGE_KEY, String(emissionSensitivity)); } catch { /* noop */ }
  }, [emissionSensitivity]);
  useEffect(() => {
    try { localStorage.setItem(BLINK_ENABLED_STORAGE_KEY, String(blinkEnabled)); } catch { /* noop */ }
  }, [blinkEnabled]);
  useEffect(() => {
    try { localStorage.setItem(BLINK_SEQUENCE_STORAGE_KEY, blinkSequence); } catch { /* noop */ }
  }, [blinkSequence]);
  useEffect(() => {
    try { localStorage.setItem(BAR_STYLE_STORAGE_KEY, barStyle); } catch { /* noop */ }
  }, [barStyle]);
  useEffect(() => {
    try { localStorage.setItem(BAR_RADIUS_STORAGE_KEY, String(barRadius)); } catch { /* noop */ }
  }, [barRadius]);
  useEffect(() => {
    try { localStorage.setItem(PAN_RANGE_STORAGE_KEY, String(panRange)); } catch { /* noop */ }
  }, [panRange]);

  useEffect(() => {
    try {
      localStorage.setItem(LOGO_ENABLED_STORAGE_KEY, String(showLogo));
      localStorage.setItem(LOGO_SIZE_STORAGE_KEY, String(logoSize));
      localStorage.setItem(LOGO_OPACITY_STORAGE_KEY, String(logoOpacity));
      localStorage.setItem(LOGO_PULSE_STORAGE_KEY, String(logoPulse));
      localStorage.setItem(LOGO_COLOR_ENABLED_STORAGE_KEY, String(logoColorEnabled));
      localStorage.setItem(LOGO_COLOR_STORAGE_KEY, logoColor);
      localStorage.setItem(LOGO_RHYTHM_STORAGE_KEY, String(logoRhythm));
      localStorage.setItem(LOGO_BEAM_ENABLED_STORAGE_KEY, String(logoBeamEnabled));
      localStorage.setItem(LOGO_BEAM_COLOR_STORAGE_KEY, logoBeamColor);
      localStorage.setItem(LOGO_BEAM_SPEED_STORAGE_KEY, String(logoBeamSpeed));
    } catch { /* noop */ }
  }, [showLogo, logoSize, logoOpacity, logoPulse, logoColorEnabled, logoColor, logoRhythm, logoBeamEnabled, logoBeamColor, logoBeamSpeed]);

  useEffect(() => {
    try {
      localStorage.setItem(SPEAKERS_ENABLED_STORAGE_KEY, String(showSpeakers));
      localStorage.setItem(SPEAKER_DESIGN_STORAGE_KEY, speakerDesign);
      localStorage.setItem(SPEAKER_FINISH_STORAGE_KEY, speakerFinish);
      localStorage.setItem(SPEAKER_COLOR_STORAGE_KEY, speakerColor);
      localStorage.setItem(SPEAKER_SENSITIVITY_STORAGE_KEY, String(speakerSensitivity));
      localStorage.setItem(COVER_ENABLED_STORAGE_KEY, String(showCover));
      localStorage.setItem(WALL_TEXT_ENABLED_STORAGE_KEY, String(showWallText));
      localStorage.setItem(WALL_TEXT_FONT_STORAGE_KEY, wallTextFont);
      localStorage.setItem(WALL_TEXT_SIZE_STORAGE_KEY, String(wallTextSize));
      localStorage.setItem(SKIRTING_ENABLED_STORAGE_KEY, String(showSkirting));
      localStorage.setItem(SKIRTING_DESIGN_STORAGE_KEY, skirtingDesign);
    } catch { /* noop */ }
  }, [showSpeakers, speakerDesign, speakerFinish, speakerColor, speakerSensitivity, showCover, showWallText, wallTextFont, wallTextSize, showSkirting, skirtingDesign]);

  useEffect(() => {
    try {
      localStorage.setItem(TRAFFIC_ENABLED_STORAGE_KEY, String(showTraffic));
      localStorage.setItem(TONEARM_ENABLED_STORAGE_KEY, String(showTonearm));
      localStorage.setItem(ARM_DESIGN_STORAGE_KEY, armDesign);
      localStorage.setItem(DECK_ENABLED_STORAGE_KEY, String(showDeck));
      localStorage.setItem(DECK_DESIGN_STORAGE_KEY, deckDesign);
      localStorage.setItem(DECK_EQ_STORAGE_KEY, String(showDeckEq));
      localStorage.setItem(DISC_MODE_STORAGE_KEY, discMode);
      localStorage.setItem(BELT_COLOR_STORAGE_KEY, beltColor);
      localStorage.setItem(LABEL_COLOR_STORAGE_KEY, labelColor);
      localStorage.setItem(LABEL_BORDER_STORAGE_KEY, labelBorder);
      localStorage.setItem(DECK_EQ_LEDS_STORAGE_KEY, String(showDeckEqLeds));
      localStorage.setItem(DECK_EQ_LED_COLOR_STORAGE_KEY, deckEqLedColor);
      localStorage.setItem(WOBBLE_ENABLED_STORAGE_KEY, String(wobbleEnabled));
      localStorage.setItem(WOBBLE_AMOUNT_STORAGE_KEY, String(wobbleAmount));
    } catch { /* noop */ }
  }, [showTraffic, showTonearm, armDesign, showDeck, deckDesign, showDeckEq, showDeckEqLeds, deckEqLedColor, beltColor, labelColor, labelBorder, discMode, wobbleEnabled, wobbleAmount]);

  const handleCameraChange = useCallback((camera: CameraState) => {
    try { localStorage.setItem(CAMERA_STORAGE_KEY, JSON.stringify(camera)); } catch { /* noop */ }
  }, []);

  useEffect(() => {
    if (orbitRotationMode !== 'random') return;

    setRandomRotationDirection(Math.random() < 0.5 ? 1 : -1);
    const timer = setInterval(() => {
      setRandomRotationDirection((direction) => direction === 1 ? -1 : 1);
    }, 30000);

    return () => clearInterval(timer);
  }, [orbitRotationMode]);
  const [showVisualizerSettings, setShowVisualizerSettings] = useState(false);
  const [showTuningControls, setShowTuningControls] = useState(true);
  const hideTuningControlsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleVisualizerMouseMove = () => {
    setShowTuningControls(true);
    if (hideTuningControlsTimer.current) {
      clearTimeout(hideTuningControlsTimer.current);
    }
    hideTuningControlsTimer.current = setTimeout(() => {
      setShowTuningControls(false);
      hideTuningControlsTimer.current = null;
    }, 2000);
  };

  useEffect(() => {
    return () => {
      if (hideTuningControlsTimer.current) {
        clearTimeout(hideTuningControlsTimer.current);
      }
    };
  }, []);

  // Persistir modelo y color elegidos
  useEffect(() => {
    try { localStorage.setItem(SELECTED_MODEL_STORAGE_KEY, selectedModel); } catch { /* noop */ }
  }, [selectedModel]);
  useEffect(() => {
    try { localStorage.setItem(WALL_COLOR_STORAGE_KEY, wallColor); } catch { /* noop */ }
  }, [wallColor]);
  useEffect(() => {
    try { localStorage.setItem(RESPONSE_SPEED_STORAGE_KEY, String(responseSpeed)); } catch { /* noop */ }
  }, [responseSpeed]);
  useEffect(() => {
    try { localStorage.setItem(HEIGHT_RANGE_STORAGE_KEY, String(heightRange)); } catch { /* noop */ }
  }, [heightRange]);
  useEffect(() => {
    try { localStorage.setItem(BAND_MULTIPLIER_STORAGE_KEY, String(bandMultiplier)); } catch { /* noop */ }
  }, [bandMultiplier]);

  // Si el modelo guardado ya no existe entre los descubiertos, volver al default
  useEffect(() => {
    if (Object.keys(modelsMap).length === 0) return;
    if (!modelsMap[selectedModel]) {
      setSelectedModel(DEFAULT_MODEL);
    }
  }, [modelsMap, selectedModel]);

  // Audio Data References
  const latestSpectrumRef = useRef<Uint8Array>(new Uint8Array(1024));
  const sampleRateRef = useRef<number>(44100);

  // AnalyserNode Mock Adapter satisfying the VisualizerProps contract
  const analyserAdapter = useMemo(() => {
    return {
      fftSize: 2048,
      frequencyBinCount: 1024,
      context: {
        get sampleRate() {
          return sampleRateRef.current || 44100;
        },
      },
      getByteFrequencyData: (arr: Uint8Array) => {
        const src = latestSpectrumRef.current;
        if (!src || src.length === 0) {
          arr.fill(0);
          return;
        }
        if (arr.length === src.length) {
          arr.set(src);
        } else {
          const step = src.length / arr.length;
          for (let i = 0; i < arr.length; i++) {
            const idx = Math.min(Math.floor(i * step), src.length - 1);
            arr[i] = src[idx];
          }
        }
      },
    } as unknown as AnalyserNode;
  }, []);

  // Listen for audio spectrum data from Electron IPC and BroadcastChannel
  useEffect(() => {
    // 1. BroadcastChannel (ultra-low latency in Chromium)
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('oa-player-3d-visualizer');
      bc.onmessage = (e) => {
        const data = e.data;
        if (data?.spectrum) {
          if (data.spectrum instanceof Uint8Array) {
            latestSpectrumRef.current = data.spectrum;
          } else if (Array.isArray(data.spectrum)) {
            latestSpectrumRef.current = new Uint8Array(data.spectrum);
          }
        }
        if (data?.sampleRate) sampleRateRef.current = data.sampleRate;
        if (Array.isArray(data?.eqLevels)) eqBandLevels.current = data.eqLevels;
        if (typeof data?.isPlaying === 'boolean') setIsPlaying(data.isPlaying);
        updateTrack(data?.track);
      };
    } catch { }

    // 2. Electron IPC fallback
    const cleanupIpc = window.ipcRenderer?.on('visualizer-audio-data', (data: any) => {
      if (data?.spectrum) {
        if (Array.isArray(data.spectrum)) {
          latestSpectrumRef.current = new Uint8Array(data.spectrum);
        } else if (data.spectrum instanceof Uint8Array) {
          latestSpectrumRef.current = data.spectrum;
        }
      }
      if (data?.sampleRate) sampleRateRef.current = data.sampleRate;
      if (Array.isArray(data?.eqLevels)) eqBandLevels.current = data.eqLevels;
      if (typeof data?.isPlaying === 'boolean') setIsPlaying(data.isPlaying);
      if (data && 'cover' in data) setCover(typeof data.cover === 'string' && data.cover ? data.cover : null);
      updateTrack(data?.track);
    });
    // Pide la portada actual a la ventana principal (evento storage)
    try { localStorage.setItem(COVER_REQUEST_STORAGE_KEY, String(Date.now())); } catch { /* noop */ }

    // Fullscreen state sync from Electron
    const cleanupFs = window.ipcRenderer?.on('visualizer-fullscreen-change', (fsState: boolean) => {
      setIsFullscreen(fsState);
    });

    return () => {
      bc?.close();
      cleanupIpc?.();
      cleanupFs?.();
    };
  }, []);

  // Load any dynamic models from Electron IPC
  useEffect(() => {
    window.ipcRenderer?.invoke('get-visualizer-models').then((files: string[]) => {
      if (Array.isArray(files) && files.length > 0) {
        setModelsMap((prev) => {
          const available = new Set(files);
          Object.entries(prev).forEach(([name, url]) => {
            if (!available.has(name)) useGLTF.clear(url);
          });
          const next: Record<string, string> = {};
          files.forEach((file) => {
            next[file] = prev[file] || `/assets/3d_glb/${file}`;
          });
          return next;
        });
      }
    }).catch(() => { });
  }, []);

  // Keyboard shortcuts (F11 fullscreen, Esc exit)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === 'Escape' && isFullscreen) {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen]);

  // Estado explícito (no toggle ciego): el renderer conoce su estado real por
  // 'visualizer-fullscreen-change', y el isFullScreen() de ventanas sin marco
  // transparentes puede mentir en Windows (entra pero nunca sale).
  const toggleFullscreen = () => {
    window.ipcRenderer?.send('set-visualizer-fullscreen', !isFullscreen);
  };

  const handleClose = () => {
    window.ipcRenderer?.send('close-visualizer');
  };

  const handleResetCamera = () => {
    if (controlsRef.current) {
      try { localStorage.removeItem(CAMERA_STORAGE_KEY); } catch { /* noop */ }
      controlsRef.current.reset();
    }
  };

  const modelUrl = modelsMap[selectedModel] || modelsMap[DEFAULT_MODEL];

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        background: 'transparent',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        padding: isFullscreen ? '0px' : '8px',
        boxSizing: 'border-box',
        minWidth: 0,
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
      onMouseMove={handleVisualizerMouseMove}
    >
      <div
        className="glass"
        style={{
          width: '100%',
          height: '100%',
          maxWidth: '100%',
          maxHeight: '100%',
          minWidth: 0,
          minHeight: 0,
          margin: 0,
          padding: 0,
          boxSizing: 'border-box',
          borderRadius: isFullscreen ? '0px' : '14px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          border: isFullscreen ? 'none' : undefined,
          boxShadow: isFullscreen ? 'none' : '0 16px 40px rgba(0,0,0,0.6)',
          position: 'relative',
        }}
      >
        {/* ── Title Bar (Draggable, sin doble-click: el fullscreen vive en el viewport) ── */}
        <div
          className="settings-header"
          style={
            {
              flexShrink: 0,
              WebkitAppRegion: 'drag',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              margin: 0,
              marginBottom: 0,
              padding: '10px 16px',
              borderBottom: '1px solid rgba(255,255,255,0.06)',
              borderTopLeftRadius: isFullscreen ? '0px' : '14px',
              borderTopRightRadius: isFullscreen ? '0px' : '14px',
              overflow: 'hidden',
              background: isLight ? 'rgba(255,255,255,0.5)' : 'rgba(10,10,12,0.6)',
              backdropFilter: 'blur(12px)',
              zIndex: 10,
            } as any
          }
        >
          {/* Left Title & Status */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Box size={18} style={{ color: accentColor }} />
            <span
              style={{
                fontSize: '12px',
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}
            >
              {t('visualizer3D').toUpperCase()}
            </span>
            {isChristmas && <ChristmasIcon size={22} />}

            {/* Playback indicator pill */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '10px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '12px',
                background: isPlaying
                  ? 'rgba(34, 197, 94, 0.15)'
                  : 'rgba(255, 255, 255, 0.06)',
                color: isPlaying ? '#22c55e' : 'var(--text-dim)',
                border: `1px solid ${isPlaying ? 'rgba(34, 197, 94, 0.3)' : 'transparent'}`,
              }}
            >
              <span
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  background: isPlaying ? '#22c55e' : '#888',
                  boxShadow: isPlaying ? '0 0 6px #22c55e' : 'none',
                }}
              />
              <span>{isPlaying ? t('visualizerAudioSync') : t('visualizerReady')}</span>
            </div>
          </div>

          {/* Center Model Selector */}
          <div
            style={
              {
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                WebkitAppRegion: 'no-drag',
              } as any
            }
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                background: 'rgba(0,0,0,0.3)',
                padding: '2px 8px',
                borderRadius: '6px',
                border: '1px solid rgba(255,255,255,0.08)',
                gap: '6px',
              }}
            >
              <Layers size={13} style={{ color: accentColor }} />
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'inherit',
                  fontSize: '11px',
                  fontWeight: 600,
                  outline: 'none',
                  cursor: 'pointer',
                  maxWidth: '180px',
                }}
                title={t('visualizerModel')}
              >
                {Object.keys(modelsMap).map((m) => (
                  <option key={m} value={m} style={{ background: '#18181b', color: '#fff' }}>
                    {m.replace('.glb', '').replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>

            {/* Wall/floor color swatches (Mat_Floor) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                background: 'rgba(0,0,0,0.3)',
                padding: '2px 6px',
                borderRadius: '6px',
                border: '1px solid rgba(255,255,255,0.08)',
                gap: '4px',
              }}
              title={t('visualizerWallColor')}
            >
              {WALL_COLORS.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setWallColor(c.hex)}
                  title={t(WALL_COLOR_LABEL_KEYS[c.id as keyof typeof WALL_COLOR_LABEL_KEYS])}
                  style={{
                    width: '13px',
                    height: '13px',
                    borderRadius: '50%',
                    background: c.hex,
                    border: wallColor.toLowerCase() === c.hex.toLowerCase()
                      ? '2px solid #fff'
                      : '1px solid rgba(255,255,255,0.35)',
                    cursor: 'pointer',
                    padding: 0,
                    boxShadow: wallColor.toLowerCase() === c.hex.toLowerCase()
                      ? `0 0 6px ${c.hex}`
                      : 'none',
                  }}
                />
              ))}
              <label
                title={t('visualizerCustomColor')}
                style={{
                  width: '13px',
                  height: '13px',
                  borderRadius: '50%',
                  background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)',
                  border: '1px solid rgba(255,255,255,0.35)',
                  cursor: 'pointer',
                  overflow: 'hidden',
                  position: 'relative',
                }}
              >
                <input
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(wallColor) ? wallColor : '#22d3ee'}
                  onChange={(e) => setWallColor(e.target.value)}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    opacity: 0,
                    cursor: 'pointer',
                    width: '100%',
                    height: '100%',
                  }}
                />
              </label>
            </div>

            {/* Reset Camera button */}
            <button
              onClick={handleResetCamera}
              className="control-btn"
              title={t('visualizerResetCamera')}
              style={{ width: '28px', height: '28px', borderRadius: '6px' }}
            >
              <RefreshCw size={13} />
            </button>
          </div>

          {/* Right Window Controls */}
          <div
            style={
              {
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                WebkitAppRegion: 'no-drag',
              } as any
            }
          >
            <button
              onClick={() => setShowVisualizerSettings((visible) => !visible)}
              className="control-btn"
              title={showVisualizerSettings ? t('visualizerBack') : t('visualizerSettings')}
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '6px',
                color: showVisualizerSettings ? accentColor : 'inherit',
                background: showVisualizerSettings ? 'rgba(255,255,255,0.1)' : 'transparent',
              }}
            >
              <Settings size={15} />
            </button>
            <button
              onClick={toggleFullscreen}
              className="control-btn"
              title={isFullscreen ? t('visualizerExitFullscreen') : t('visualizerFullscreen')}
              style={{ width: '30px', height: '30px', borderRadius: '6px' }}
            >
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
            <button
              onClick={handleClose}
              className="control-btn"
              title={t('visualizerClose')}
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '6px',
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* ── 3D Viewport Canvas (doble-click aquí = fullscreen) ────────────── */}
        <div
          onDoubleClick={toggleFullscreen}
          style={{
            flex: 1,
            minHeight: 0,
            minWidth: 0,
            width: '100%',
            height: 'auto',
            position: 'relative',
            overflow: 'hidden',
            borderBottomLeftRadius: isFullscreen ? '0px' : '14px',
            borderBottomRightRadius: isFullscreen ? '0px' : '14px',
            background: isLight
              ? 'radial-gradient(circle at center, #f1f5f9 0%, #cbd5e1 100%)'
              : 'radial-gradient(circle at center, #0d1117 0%, #050608 100%)',
          }}
        >
          <Canvas
            // Evita el desplazamiento automático del navegador con el botón central
            onMouseDown={(e) => { if (e.button === 1) e.preventDefault(); }}
            shadows
            camera={{ position: [0, 4, 10], fov: 42 }}
            gl={{ antialias: true, alpha: true }}
            style={{ width: '100%', height: '100%', display: showVisualizerSettings ? 'none' : 'block' }}
          >
            {/* Ambient and directional illumination */}
            <ambientLight intensity={isLight ? 1.2 : 0.8} />
            <directionalLight
              position={[6, 10, 6]}
              intensity={isLight ? 1.5 : 1.2}
              castShadow
              shadow-mapSize-width={2048}
              shadow-mapSize-height={2048}
              shadow-bias={-0.0005}
              shadow-normalBias={0.025}
              shadow-camera-near={0.1}
              shadow-camera-far={40}
            />
            {/* Accent colored glow light for OA Player style */}
            <pointLight
              position={[0, 5, 2]}
              intensity={1.8}
              color={accentColor}
              distance={18}
            />
            <pointLight position={[-6, 3, -4]} intensity={0.6} color="#ffffff" />

            <Suspense
              fallback={
                <mesh position={[0, 0, 0]}>
                  <boxGeometry args={[1, 1, 1]} />
                  <meshStandardMaterial color={accentColor} wireframe />
                </mesh>
              }
            >
              {/* Sin <Center>: los modelos ya vienen centrados en Blender y Center
                  recentraría el grupo cada vez que las barras cambian de altura,
                  haciendo flotar la escena. */}
              <Bands3DVisualizer
                analyserNode={analyserAdapter}
                modelUrl={modelUrl}
                isPlaying={isPlaying}
                accentColor={accentColor}
                wallColor={wallColor}
                responseSpeed={responseSpeed}
                heightRange={heightRange}
                bandMultiplier={bandMultiplier}
                wallBrightness={wallBrightness}
                wallRoughness={wallRoughness}
                barMode={barMode}
                barSingle={barSingle}
                barCustom={barCustom}
                barEmission={barEmission}
                emissionSensitivity={emissionSensitivity}
                blinkEnabled={blinkEnabled}
                blinkSequence={blinkSequence}
                barStyle={barStyle}
                barRadius={barRadius}
                showLogo={showLogo}
                logoSize={logoSize}
                logoOpacity={logoOpacity}
                logoPulse={logoPulse}
                logoColor={logoColorEnabled ? logoColor : null}
                logoRhythm={logoRhythm}
                logoBeam={logoBeam}
                showTraffic={showTraffic}
                isChristmas={isChristmas}
                showTonearm={showTonearm}
                armDesign={armDesign}
                deck={showDeck ? deckDesign : null}
                showDeckEq={showDeckEq}
                deckEqLedColor={showDeckEqLeds ? deckEqLedColor : null}
                eqBandLevels={eqBandLevels}
                beltColor={beltColor}
                labelColor={labelColor}
                labelBorder={labelBorder}
                discMode={discMode}
                discWobble={wobbleEnabled ? wobbleAmount : 0}
                showSpeakers={showSpeakers}
                speakerDesign={speakerDesign}
                speakerFinish={speakerFinish}
                speakerColor={speakerColor}
                speakerSensitivity={speakerSensitivity}
                wallCover={showCover ? cover : null}
                trackCover={cover}
                showWallText={showWallText}
                wallTextFont={wallTextFont}
                wallTextSize={wallTextSize}
                skirting={showSkirting ? skirtingDesign : null}
                cartridge={track.cartridge}
                vinylActive={track.vinylActive}
                trackProgress={trackProgressRef}
                trackTitle={track.title}
                trackArtist={track.artist}
              />
            </Suspense>

            <SmoothOrbitControls
              controlsRef={controlsRef}
              mode={orbitRotationMode}
              randomDirection={randomRotationDirection}
              rotationSpeed={rotationSpeed}
              initialCamera={initialCamera}
              onCameraChange={handleCameraChange}
              panRange={panRange}
            />
          </Canvas>

          {showVisualizerSettings && (
            <div
              onDoubleClick={(e) => e.stopPropagation()}
              style={{
                position: 'absolute',
                inset: 0,
                overflowY: 'auto',
                padding: '24px',
                boxSizing: 'border-box',
                background: isLight
                  ? 'linear-gradient(135deg, rgba(241,245,249,0.98), rgba(203,213,225,0.98))'
                  : 'linear-gradient(135deg, rgba(13,17,23,0.98), rgba(5,6,8,0.98))',
                color: 'inherit',
              }}
            >
              <div style={{ maxWidth: '760px', margin: '0 auto' }}>
                <div style={{ fontSize: '14px', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '6px' }}>
                  {t('visualizerSettings')}
                </div>
                <div style={{ fontSize: '11px', opacity: 0.62, marginBottom: '20px' }}>
                  {t('visualizerSettingsHint')}
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: '12px',
                  }}
                >
                  <div style={{ padding: '16px', borderRadius: '10px', background: 'rgba(0,0,0,0.22)', border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '10px' }}>
                      <span>{t('visualizerWallBrightness')}</span>
                      <span style={{ color: accentColor }}>{wallBrightness.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="2"
                      step="0.05"
                      value={wallBrightness}
                      onChange={(e) => setWallBrightness(Number(e.target.value))}
                      style={{ width: '100%', accentColor }}
                    />
                    <div style={{ fontSize: '10px', opacity: 0.55, marginTop: '8px' }}>{t('visualizerWallBrightnessHint')}</div>
                  </div>

                  <div style={{ padding: '16px', borderRadius: '10px', background: 'rgba(0,0,0,0.22)', border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '10px' }}>
                      <span>{t('visualizerWallSmoothness')}</span>
                      <span style={{ color: accentColor }}>{wallRoughness.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="0.05"
                      max="1"
                      step="0.05"
                      value={wallRoughness}
                      onChange={(e) => setWallRoughness(Number(e.target.value))}
                      style={{ width: '100%', accentColor }}
                    />
                    <div style={{ fontSize: '10px', opacity: 0.55, marginTop: '8px' }}>{t('visualizerWallSmoothnessHint')}</div>
                  </div>

                  {/* ── Logo OA en el suelo ── */}
                  <div style={{ gridColumn: '1 / -1', padding: '16px', borderRadius: '10px', background: 'rgba(0,0,0,0.22)', border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 24px', fontSize: '11px', fontWeight: 700 }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                        <input type="checkbox" checked={showLogo} onChange={(e) => setShowLogo(e.target.checked)} style={{ accentColor, cursor: 'pointer' }} />
                        {t('visualizerLogo')}
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: showLogo ? 'pointer' : 'default', opacity: showLogo ? 1 : 0.35 }}>
                        <input type="checkbox" checked={logoPulse} disabled={!showLogo} onChange={(e) => setLogoPulse(e.target.checked)} style={{ accentColor }} />
                        {t('visualizerLogoPulse')}
                      </label>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginTop: '14px', opacity: showLogo ? 1 : 0.35 }}>
                      {([
                        ['visualizerLogoSize', logoSize, setLogoSize, 0.5, 1.5],
                        ['visualizerLogoOpacity', logoOpacity, setLogoOpacity, 0.1, 1],
                      ] as const).map(([key, value, setValue, min, max]) => (
                        <label key={key} style={{ display: 'block', fontSize: '11px', fontWeight: 700 }}>
                          <span style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                            <span>{t(key)}</span>
                            <span style={{ color: accentColor }}>{value.toFixed(2)}</span>
                          </span>
                          <input type="range" min={min} max={max} step="0.05" value={value} disabled={!showLogo} onChange={(e) => setValue(Number(e.target.value))} style={{ width: '100%', accentColor }} />
                        </label>
                      ))}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 24px', marginTop: '14px', fontSize: '11px', fontWeight: 700, opacity: showLogo ? 1 : 0.35 }}>
                      {([
                        ['visualizerLogoColor', logoColorEnabled, setLogoColorEnabled, logoColor, setLogoColor],
                        ['visualizerLogoRhythm', logoRhythm, setLogoRhythm, null, null],
                        ['visualizerLogoBeam', logoBeamEnabled, setLogoBeamEnabled, logoBeamColor, setLogoBeamColor],
                      ] as const).map(([key, checked, setChecked, color, setColor]) => (
                        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: showLogo ? 'pointer' : 'default' }}>
                            <input type="checkbox" checked={checked} disabled={!showLogo} onChange={(e) => setChecked(e.target.checked)} style={{ accentColor }} />
                            {t(key)}
                          </label>
                          {color && setColor && (
                            <input
                              type="color"
                              value={color}
                              disabled={!showLogo || !checked}
                              onChange={(e) => setColor(e.target.value)}
                              aria-label={t(key)}
                              style={{ width: '32px', height: '22px', padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', opacity: checked ? 1 : 0.35 }}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                    <label style={{ display: 'block', marginTop: '14px', maxWidth: '360px', fontSize: '11px', fontWeight: 700, opacity: showLogo && logoBeamEnabled ? 1 : 0.35 }}>
                      <span style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                        <span>{t('visualizerLogoBeamSpeed')}</span>
                        <span style={{ color: accentColor }}>{logoBeamSpeed.toFixed(1)}</span>
                      </span>
                      <input type="range" min="0.3" max="3" step="0.1" value={logoBeamSpeed} disabled={!showLogo || !logoBeamEnabled} onChange={(e) => setLogoBeamSpeed(Number(e.target.value))} style={{ width: '100%', accentColor }} />
                    </label>
                  </div>

                  {/* ── Extras de cada diseño: brazo, balanceo y cajas (Vinyl Arena) y vehículos (City) ── */}
                  <div style={{ gridColumn: '1 / -1', padding: '16px', borderRadius: '10px', background: 'rgba(0,0,0,0.22)', border: '1px solid rgba(255,255,255,0.1)' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '11px', fontWeight: 700, marginBottom: '12px' }}>
                      <input type="checkbox" checked={showTonearm} onChange={(e) => setShowTonearm(e.target.checked)} style={{ accentColor, cursor: 'pointer' }} />
                      {t('visualizerTonearm')}
                    </label>
                    <OptionButtons options={ARM_DESIGNS} value={armDesign} onChange={setArmDesign} enabled={showTonearm} accentColor={accentColor} label={(option) => t(ARM_DESIGN_KEYS[option])} />
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '11px', fontWeight: 700 }}>
                      <input type="checkbox" checked={showDeck} onChange={(e) => setShowDeck(e.target.checked)} style={{ accentColor, cursor: 'pointer' }} />
                      {t('visualizerDeck')}
                    </label>
                    <OptionButtons options={DECK_DESIGNS} value={deckDesign} onChange={setDeckDesign} enabled={showDeck} accentColor={accentColor} label={(option) => t(DECK_DESIGN_KEYS[option])} />
                    {deckDesign === 'belt' && (
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', fontWeight: 700, margin: '0 0 16px 21px', opacity: showDeck ? 1 : 0.35 }}>
                        <input
                          type="color"
                          value={beltColor}
                          disabled={!showDeck}
                          onChange={(e) => setBeltColor(e.target.value)}
                          style={{ width: '32px', height: '22px', padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                        />
                        {t('visualizerBeltColor')}
                        <span style={{ opacity: 0.6, fontFamily: 'monospace' }}>{beltColor.toUpperCase()}</span>
                      </label>
                    )}
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: showDeck ? 'pointer' : 'default', fontSize: '11px', fontWeight: 700, margin: '0 0 16px 21px', opacity: showDeck ? 1 : 0.35 }}>
                      <input type="checkbox" checked={showDeckEq} disabled={!showDeck} onChange={(e) => setShowDeckEq(e.target.checked)} style={{ accentColor }} />
                      {t('visualizerDeckEq')}
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', fontWeight: 700, margin: '0 0 16px 42px', opacity: showDeck && showDeckEq ? 1 : 0.35 }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: showDeck && showDeckEq ? 'pointer' : 'default' }}>
                        <input type="checkbox" checked={showDeckEqLeds} disabled={!showDeck || !showDeckEq} onChange={(e) => setShowDeckEqLeds(e.target.checked)} style={{ accentColor }} />
                        {t('visualizerDeckEqLeds')}
                      </label>
                      <input
                        type="color"
                        value={deckEqLedColor}
                        disabled={!showDeck || !showDeckEq || !showDeckEqLeds}
                        onChange={(e) => setDeckEqLedColor(e.target.value)}
                        aria-label={t('visualizerDeckEqLeds')}
                        style={{ width: '32px', height: '22px', padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', flexShrink: 0 }}
                      />
                    </div>
                    <div style={{ fontSize: '11px', fontWeight: 700 }}>{t('visualizerDiscMode')}</div>
                    <OptionButtons options={DISC_MODES} value={discMode} onChange={setDiscMode} enabled accentColor={accentColor} label={(option) => (option === 'fixed' ? t('discFixedLabel') : `${option} rpm`)} />
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 24px', margin: '0 0 16px 21px' }}>
                      {([
                        ['visualizerLabelColor', labelColor, setLabelColor],
                        ['visualizerLabelBorder', labelBorder, setLabelBorder],
                      ] as const).map(([key, value, setValue]) => (
                        <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '11px', fontWeight: 700 }}>
                          <input
                            type="color"
                            value={value}
                            onChange={(e) => setValue(e.target.value)}
                            style={{ width: '32px', height: '22px', padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                          />
                          {t(key)}
                          <span style={{ opacity: 0.6, fontFamily: 'monospace' }}>{value.toUpperCase()}</span>
                        </label>
                      ))}
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '11px', fontWeight: 700 }}>
                      <input type="checkbox" checked={wobbleEnabled} onChange={(e) => setWobbleEnabled(e.target.checked)} style={{ accentColor, cursor: 'pointer' }} />
                      {t('visualizerWobble')}
                    </label>
                    <label style={{ display: 'block', margin: '10px 0 16px 21px', maxWidth: '360px', fontSize: '11px', fontWeight: 700, opacity: wobbleEnabled ? 1 : 0.35 }}>
                      <span style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                        <span>{t('visualizerWobbleAmount')}</span>
                        <span style={{ color: accentColor }}>{wobbleAmount.toFixed(1)}°</span>
                      </span>
                      <input type="range" min={WOBBLE_MIN} max={WOBBLE_MAX} step="0.1" value={wobbleAmount} disabled={!wobbleEnabled} onChange={(e) => setWobbleAmount(Number(e.target.value))} style={{ width: '100%', accentColor }} />
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '11px', fontWeight: 700 }}>
                      <input type="checkbox" checked={showSpeakers} onChange={(e) => setShowSpeakers(e.target.checked)} style={{ accentColor, cursor: 'pointer' }} />
                      {t('visualizerSpeakers')}
                    </label>
                    <div style={{ margin: '10px 0 16px 21px', maxWidth: '360px', opacity: showSpeakers ? 1 : 0.35 }}>
                      {([
                        [SPEAKER_DESIGNS, speakerDesign, setSpeakerDesign, SPEAKER_DESIGN_KEYS],
                        [SPEAKER_FINISHES, speakerFinish, setSpeakerFinish, SPEAKER_FINISH_KEYS],
                      ] as Array<[readonly string[], string, (value: any) => void, Record<string, string>]>).map(([options, selected, select, keys]) => (
                        <div key={options[0]} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', marginBottom: '8px' }}>
                          {options.map((option) => (
                            <button
                              key={option}
                              type="button"
                              disabled={!showSpeakers}
                              aria-pressed={selected === option}
                              onClick={() => select(option)}
                              style={{
                                flex: 1,
                                padding: '7px 4px',
                                borderRadius: '6px',
                                border: selected === option ? `1px solid ${accentColor}` : '1px solid rgba(255,255,255,0.12)',
                                background: selected === option ? 'rgba(255,255,255,0.1)' : 'transparent',
                                color: 'inherit',
                                fontSize: '10px',
                                fontWeight: 700,
                                cursor: showSpeakers ? 'pointer' : 'default',
                              }}
                            >
                              {t(keys[option] as any)}
                            </button>
                          ))}
                        </div>
                      ))}
                      <label style={{ display: 'block', margin: '12px 0 8px', fontSize: '11px', fontWeight: 700 }}>
                        <span style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                          <span>{t('visualizerSpeakerSensitivity')}</span>
                          <span style={{ color: accentColor }}>{speakerSensitivity.toFixed(2)}</span>
                        </span>
                        <input type="range" min="0" max="2" step="0.05" value={speakerSensitivity} disabled={!showSpeakers} onChange={(e) => setSpeakerSensitivity(Number(e.target.value))} style={{ width: '100%', accentColor }} />
                      </label>
                      {speakerFinish === 'custom' && (
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '10px' }}>
                          <input
                            type="color"
                            value={speakerColor}
                            disabled={!showSpeakers}
                            onChange={(e) => setSpeakerColor(e.target.value)}
                            aria-label={t('visualizerBarCustomColor')}
                            style={{ width: '32px', height: '22px', padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                          />
                          <span style={{ opacity: 0.6, fontFamily: 'monospace' }}>{speakerColor.toUpperCase()}</span>
                        </label>
                      )}
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '11px', fontWeight: 700 }}>
                      <input type="checkbox" checked={showTraffic} onChange={(e) => setShowTraffic(e.target.checked)} style={{ accentColor, cursor: 'pointer' }} />
                      {t('visualizerTraffic')}
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '11px', fontWeight: 700, marginTop: '12px' }}>
                      <input type="checkbox" checked={showCover} onChange={(e) => setShowCover(e.target.checked)} style={{ accentColor, cursor: 'pointer' }} />
                      {t('visualizerCover')}
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '11px', fontWeight: 700, marginTop: '12px' }}>
                      <input type="checkbox" checked={showWallText} onChange={(e) => setShowWallText(e.target.checked)} style={{ accentColor, cursor: 'pointer' }} />
                      {t('visualizerWallText')}
                    </label>
                    <div style={{ margin: '10px 0 16px 21px', maxWidth: '460px', opacity: showWallText ? 1 : 0.35 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                        {WALL_FONTS.map((font) => (
                          <button
                            key={font}
                            type="button"
                            disabled={!showWallText}
                            aria-pressed={wallTextFont === font}
                            onClick={() => setWallTextFont(font)}
                            style={{
                              padding: '7px 4px',
                              borderRadius: '6px',
                              border: wallTextFont === font ? `1px solid ${accentColor}` : '1px solid rgba(255,255,255,0.12)',
                              background: wallTextFont === font ? 'rgba(255,255,255,0.1)' : 'transparent',
                              color: 'inherit',
                              fontSize: '12px',
                              fontFamily: WALL_FONT_STYLES[font].family,
                              fontWeight: WALL_FONT_STYLES[font].weight,
                              cursor: showWallText ? 'pointer' : 'default',
                            }}
                          >
                            {t(WALL_FONT_KEYS[font])}
                          </button>
                        ))}
                      </div>
                      <label style={{ display: 'block', marginTop: '12px', fontSize: '11px', fontWeight: 700 }}>
                        <span style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                          <span>{t('visualizerWallTextSize')}</span>
                          <span style={{ color: accentColor }}>{wallTextSize.toFixed(2)}</span>
                        </span>
                        <input type="range" min="0.5" max="2" step="0.05" value={wallTextSize} disabled={!showWallText} onChange={(e) => setWallTextSize(Number(e.target.value))} style={{ width: '100%', accentColor }} />
                      </label>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '11px', fontWeight: 700, marginTop: '12px' }}>
                      <input type="checkbox" checked={showSkirting} onChange={(e) => setShowSkirting(e.target.checked)} style={{ accentColor, cursor: 'pointer' }} />
                      {t('visualizerSkirting')}
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', margin: '10px 0 0 21px', maxWidth: '460px', opacity: showSkirting ? 1 : 0.35 }}>
                      {SKIRTING_DESIGNS.map((design) => (
                        <button
                          key={design}
                          type="button"
                          disabled={!showSkirting}
                          aria-pressed={skirtingDesign === design}
                          onClick={() => setSkirtingDesign(design)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                            padding: '7px 4px',
                            borderRadius: '6px',
                            border: skirtingDesign === design ? `1px solid ${accentColor}` : '1px solid rgba(255,255,255,0.12)',
                            background: skirtingDesign === design ? 'rgba(255,255,255,0.1)' : 'transparent',
                            color: 'inherit',
                            fontSize: '10px',
                            fontWeight: 700,
                            cursor: showSkirting ? 'pointer' : 'default',
                          }}
                        >
                          <span aria-hidden="true" style={{ width: '12px', height: '12px', borderRadius: '3px', flexShrink: 0, background: SKIRTINGS[design].tone, border: '1px solid rgba(255,255,255,0.25)' }} />
                          {t(SKIRTING_KEYS[design])}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* ── Colores de barras (setup independiente de piso/paredes) ── */}
                  <div style={{ gridColumn: '1 / -1', padding: '16px', borderRadius: '10px', background: 'rgba(0,0,0,0.22)', border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700 }}>
                          {t('visualizerBarColors')}
                        </div>
                        <div style={{ fontSize: '10px', opacity: 0.62, marginTop: '4px' }}>
                          {t('visualizerBarStyle')}: {barStyle === 'cylinder' ? t('visualizerBarCylinder') : t('visualizerBarBox')}
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={barStyle === 'cylinder'}
                        aria-label={t('visualizerBarStyle')}
                        onClick={() => setBarStyle((s) => (s === 'cylinder' ? 'box' : 'cylinder'))}
                        style={{
                          position: 'relative',
                          flexShrink: 0,
                          width: '42px',
                          height: '22px',
                          padding: 0,
                          borderRadius: '999px',
                          border: barStyle === 'cylinder' ? `1px solid ${accentColor}` : '1px solid rgba(255,255,255,0.22)',
                          background: barStyle === 'cylinder' ? accentColor : 'rgba(255,255,255,0.14)',
                          cursor: 'pointer',
                          transition: 'background 160ms ease, border-color 160ms ease',
                        }}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            top: '3px',
                            left: barStyle === 'cylinder' ? '21px' : '3px',
                            width: '14px',
                            height: '14px',
                            borderRadius: '50%',
                            background: '#fff',
                            boxShadow: '0 1px 4px rgba(0,0,0,0.35)',
                            transition: 'left 160ms ease',
                          }}
                        />
                      </button>
                    </div>
                    {barStyle === 'cylinder' && (
                      <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '10px' }}>
                          <span>{t('visualizerBarRadius')}</span>
                          <span style={{ color: accentColor }}>{barRadius.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min="0.15"
                          max="0.45"
                          step="0.01"
                          value={barRadius}
                          onChange={(e) => setBarRadius(Number(e.target.value))}
                          style={{ width: '100%', accentColor, marginBottom: '12px' }}
                        />
                      </>
                    )}
                    <div style={{ display: 'flex', gap: '6px', marginBottom: '12px' }}>
                      {(['default', 'single', 'custom'] as const).map((mode) => (
                        <button
                          key={mode}
                          onClick={() => setBarMode(mode)}
                          style={{
                            flex: 1,
                            padding: '7px 4px',
                            borderRadius: '6px',
                            border: barMode === mode ? `1px solid ${accentColor}` : '1px solid rgba(255,255,255,0.12)',
                            background: barMode === mode ? 'rgba(255,255,255,0.1)' : 'transparent',
                            color: 'inherit',
                            fontSize: '10px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {mode === 'default' ? t('visualizerBarDefault') : mode === 'single' ? t('visualizerBarSingle') : t('visualizerBarCustom')}
                        </button>
                      ))}
                    </div>

                    {barMode === 'single' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        {WALL_COLORS.map((c) => {
                          const hex = c.hex.slice(0, 7);
                          const active = barSingle.toLowerCase() === hex.toLowerCase();
                          return (
                            <button
                              key={c.id}
                              onClick={() => setBarSingle(hex)}
                              title={c.label}
                              style={{
                                width: '20px',
                                height: '20px',
                                borderRadius: '50%',
                                background: hex,
                                border: active ? '2px solid #fff' : '1px solid rgba(255,255,255,0.35)',
                                boxShadow: active ? `0 0 8px ${hex}` : 'none',
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            />
                          );
                        })}
                        <label
                          title={t('visualizerBarCustomColor')}
                          style={{
                            width: '20px',
                            height: '20px',
                            borderRadius: '50%',
                            background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)',
                            border: '1px solid rgba(255,255,255,0.35)',
                            cursor: 'pointer',
                            overflow: 'hidden',
                            position: 'relative',
                          }}
                        >
                          <input
                            type="color"
                            value={isHexColor(barSingle) ? barSingle : '#22d3ee'}
                            onChange={(e) => setBarSingle(e.target.value)}
                            style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%' }}
                          />
                        </label>
                        <span style={{ fontSize: '10px', opacity: 0.6, fontFamily: 'monospace' }}>{barSingle.toUpperCase()}</span>
                      </div>
                    )}

                    {barMode === 'custom' && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px' }}>
                        {BANDS.map((band, bandIndex) => (
                          <label
                            key={band.nodeName}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '6px 8px',
                              borderRadius: '6px',
                              background: 'rgba(255,255,255,0.04)',
                              border: '1px solid rgba(255,255,255,0.08)',
                              cursor: 'pointer',
                              fontSize: '10px',
                              fontWeight: 700,
                            }}
                          >
                            <span
                              style={{
                                width: '16px',
                                height: '16px',
                                borderRadius: '50%',
                                background: barCustom[bandIndex] || '#000000',
                                boxShadow: `0 0 6px ${barCustom[bandIndex] || '#000000'}`,
                                flexShrink: 0,
                              }}
                            />
                            <span style={{ opacity: 0.85 }}>{band.hz >= 1000 ? `${band.hz / 1000}k` : band.hz} Hz</span>
                            <input
                              type="color"
                              value={isHexColor(barCustom[bandIndex]) ? barCustom[bandIndex] : '#000000'}
                              onChange={(e) => {
                                const next = [...barCustom];
                                next[bandIndex] = e.target.value;
                                setBarCustom(next);
                              }}
                              style={{ marginLeft: 'auto', width: '28px', height: '20px', padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                            />
                          </label>
                        ))}
                      </div>
                    )}

                    <div style={{ fontSize: '10px', opacity: 0.55, marginTop: '8px' }}>{t('visualizerBarColorsHint')}</div>
                  </div>

                  {/* ── Parpadeo de barras: switch + fuerza + velocidad ── */}
                  <div style={{ gridColumn: '1 / -1', padding: '16px', borderRadius: '10px', background: 'rgba(0,0,0,0.22)', border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, marginBottom: '10px' }}>
                      {t('visualizerLighting')}
                    </div>
                    <button
                      onClick={() => setBlinkEnabled((v) => !v)}
                      style={{
                        width: '100%',
                        padding: '8px',
                        borderRadius: '6px',
                        border: blinkEnabled ? `1px solid ${accentColor}` : '1px solid rgba(255,255,255,0.12)',
                        background: blinkEnabled ? 'rgba(255,255,255,0.1)' : 'transparent',
                        color: 'inherit',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        marginBottom: '12px',
                      }}
                    >
                      {`${t('visualizerBlink')}: ${blinkEnabled ? t('onLabel') : t('offLabel')}`}
                    </button>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '12px', opacity: blinkEnabled ? 1 : 0.35 }}>
                      <span style={{ fontSize: '11px', fontWeight: 700 }}>{t('visualizerBlinkSequence')}</span>
                      <div style={{ display: 'flex', gap: '5px' }}>
                        {(['independent', 'sequential', 'pingpong'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            disabled={!blinkEnabled}
                            onClick={() => setBlinkSequence(mode)}
                            style={{
                              padding: '6px 8px',
                              borderRadius: '6px',
                              border: blinkSequence === mode ? `1px solid ${accentColor}` : '1px solid rgba(255,255,255,0.12)',
                              background: blinkSequence === mode ? 'rgba(255,255,255,0.1)' : 'transparent',
                              color: 'inherit',
                              fontSize: '10px',
                              fontWeight: 700,
                              cursor: blinkEnabled ? 'pointer' : 'default',
                            }}
                          >
                            {t(mode === 'independent'
                              ? 'visualizerBlinkIndependent'
                              : mode === 'sequential'
                                ? 'visualizerBlinkSequential'
                                : 'visualizerBlinkPingPong')}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '10px', opacity: blinkEnabled ? 1 : 0.35 }}>
                      <span>{t('visualizerEmission')}</span>
                      <span style={{ color: accentColor }}>{barEmission.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="5"
                      step="0.05"
                      value={Math.max(1, barEmission)}
                      disabled={!blinkEnabled}
                      onChange={(e) => setBarEmission(Number(e.target.value))}
                      style={{ width: '100%', accentColor, opacity: blinkEnabled ? 1 : 0.35 }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '10px', marginTop: '12px', opacity: blinkEnabled ? 1 : 0.35 }}>
                      <span>{t('visualizerEmissionSensitivity')}</span>
                      <span style={{ color: accentColor }}>{emissionSensitivity.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="0.2"
                      max="1"
                      step="0.01"
                      value={emissionSensitivity}
                      disabled={!blinkEnabled}
                      onChange={(e) => setEmissionSensitivity(Number(e.target.value))}
                      style={{ width: '100%', accentColor, opacity: blinkEnabled ? 1 : 0.35 }}
                    />
                    <div style={{ fontSize: '10px', opacity: 0.55, marginTop: '8px', marginBottom: '4px' }}>{t('visualizerEmissionSensitivityHint')}</div>
                    <div style={{ fontSize: '10px', opacity: 0.55, marginTop: '8px' }}>{t('visualizerLightingHint')}</div>
                  </div>

                  {/* ── Cámara: límite radial de paneo ── */}
                  <div style={{ gridColumn: '1 / -1', padding: '16px', borderRadius: '10px', background: 'rgba(0,0,0,0.22)', border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, marginBottom: '10px' }}>
                      {t('visualizerCamera')}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, marginBottom: '10px' }}>
                      <span>{t('visualizerPanRange')}</span>
                      <span style={{ color: accentColor }}>{panRange.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="10"
                      step="0.1"
                      value={panRange}
                      onChange={(e) => setPanRange(Number(e.target.value))}
                      style={{ width: '100%', accentColor }}
                    />
                    <div style={{ fontSize: '10px', opacity: 0.55, marginTop: '8px' }}>{t('visualizerPanRangeHint')}</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Visualizer tuning controls (no propagan doble-click al viewport) */}
          <div
            onDoubleClick={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              top: '12px',
              right: '14px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '7px 9px',
              borderRadius: '8px',
              background: isLight ? 'rgba(255,255,255,0.78)' : 'rgba(10,10,12,0.72)',
              border: '1px solid rgba(255,255,255,0.12)',
              backdropFilter: 'blur(10px)',
              fontSize: '10px',
              fontWeight: 700,
              pointerEvents: showTuningControls && !showVisualizerSettings ? 'auto' : 'none',
              zIndex: 4,
              opacity: showTuningControls && !showVisualizerSettings ? 1 : 0,
              transition: 'opacity 500ms ease',
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: '5px' }} title={t('visualizerResponse')}>
              <span style={{ opacity: 0.7 }}>{t('visualizerResponse').toUpperCase()}</span>
              <select
                value={responseSpeed}
                onChange={(e) => setResponseSpeed(Number(e.target.value))}
                style={{
                  background: 'rgba(0,0,0,0.28)',
                  color: 'inherit',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '4px',
                  padding: '3px 4px',
                  fontSize: '10px',
                  outline: 'none',
                  cursor: 'pointer',
                }}
              >
                <option value={0.5} style={{ background: '#18181b', color: '#fff' }}>{t('visualizerSlow')}</option>
                <option value={1} style={{ background: '#18181b', color: '#fff' }}>{t('visualizerNormal')}</option>
                <option value={1.5} style={{ background: '#18181b', color: '#fff' }}>{t('visualizerFast')}</option>
                <option value={2} style={{ background: '#18181b', color: '#fff' }}>{t('visualizerVeryFast')}</option>
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '5px' }} title={t('visualizerHeightHint')}>
              <span style={{ opacity: 0.7 }}>{t('visualizerHeight').toUpperCase()}</span>
              <select
                value={heightRange}
                onChange={(e) => setHeightRange(Number(e.target.value))}
                style={{
                  background: 'rgba(0,0,0,0.28)',
                  color: 'inherit',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '4px',
                  padding: '3px 4px',
                  fontSize: '10px',
                  outline: 'none',
                  cursor: 'pointer',
                }}
              >
                <option value={1} style={{ background: '#18181b', color: '#fff' }}>×1</option>
                <option value={1.5} style={{ background: '#18181b', color: '#fff' }}>×1.5</option>
                <option value={2} style={{ background: '#18181b', color: '#fff' }}>×2</option>
                <option value={3} style={{ background: '#18181b', color: '#fff' }}>×3</option>
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '5px' }} title={t('visualizerBandsHint')}>
              <span style={{ opacity: 0.7 }}>{t('visualizerBands').toUpperCase()}</span>
              <select
                value={bandMultiplier}
                onChange={(e) => setBandMultiplier(Number(e.target.value))}
                style={{
                  background: 'rgba(0,0,0,0.28)',
                  color: 'inherit',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '4px',
                  padding: '3px 4px',
                  fontSize: '10px',
                  outline: 'none',
                  cursor: 'pointer',
                }}
              >
                <option value={1} style={{ background: '#18181b', color: '#fff' }}>8</option>
                <option value={2} style={{ background: '#18181b', color: '#fff' }}>16</option>
                <option value={3} style={{ background: '#18181b', color: '#fff' }}>24</option>
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '5px' }} title={t('visualizerRotationSpeed')}>
              <span style={{ opacity: 0.7 }}>{t('visualizerRotationSpeed').toUpperCase()}</span>
              <select
                value={rotationSpeed}
                onChange={(e) => setRotationSpeed(Number(e.target.value))}
                style={{
                  background: 'rgba(0,0,0,0.28)',
                  color: 'inherit',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '4px',
                  padding: '3px 4px',
                  fontSize: '10px',
                  outline: 'none',
                  cursor: 'pointer',
                }}
              >
                <option value={0.2} style={{ background: '#18181b', color: '#fff' }}>×0.20</option>
                <option value={0.3} style={{ background: '#18181b', color: '#fff' }}>×0.30</option>
                <option value={0.5} style={{ background: '#18181b', color: '#fff' }}>×0.5</option>
                <option value={1} style={{ background: '#18181b', color: '#fff' }}>×1</option>
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '5px' }} title={t('visualizerAutoRotate')}>
              <Sparkles size={13} style={{ color: orbitRotationMode === 'off' ? 'inherit' : accentColor }} />
              <select
                value={orbitRotationMode}
                onChange={(e) => setOrbitRotationMode(e.target.value as OrbitRotationMode)}
                style={{
                  background: 'rgba(0,0,0,0.28)',
                  color: 'inherit',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '4px',
                  padding: '3px 4px',
                  fontSize: '10px',
                  outline: 'none',
                  cursor: 'pointer',
                }}
                aria-label={t('visualizerAutoRotate')}
              >
                <option value="off" style={{ background: '#18181b', color: '#fff' }}>{t('visualizerRotationOff')}</option>
                <option value="clockwise" style={{ background: '#18181b', color: '#fff' }}>{t('visualizerClockwise')}</option>
                <option value="counterclockwise" style={{ background: '#18181b', color: '#fff' }}>{t('visualizerCounterclockwise')}</option>
                <option value="random" style={{ background: '#18181b', color: '#fff' }}>{t('visualizerRandomRotation')}</option>
              </select>
            </label>
          </div>

          {/* Interactive hints overlay */}
          <div
            style={{
              position: 'absolute',
              bottom: '12px',
              left: '16px',
              gap: '12px',
              fontSize: '10px',
              opacity: showTuningControls && !showVisualizerSettings ? 0.45 : 0,
              display: 'flex',
              transition: 'opacity 500ms ease',
              fontWeight: 600,
              letterSpacing: '0.04em',
              pointerEvents: 'none',
              fontFamily: "'Courier New', Courier, monospace",
            }}
          >
            <span>{t('visualizerDragRotate')}</span>
            <span>R/MIDDLE-CLICK: PAN</span>
            <span>SCROLL: ZOOM</span>
            <span>DOUBLE CLICK: FULLSCREEN</span>
          </div>
        </div>
      </div>
    </div>
  );
}
