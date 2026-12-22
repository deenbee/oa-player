import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { wrapText } from './VinylTrackLabel';

export const WALL_FONTS = ['modern', 'classic', 'poster', 'script', 'typewriter', 'handwritten'] as const;
export type WallFont = typeof WALL_FONTS[number];

/** Fuentes del sistema: primero las de Windows y luego sus equivalentes en Linux. */
export const WALL_FONT_STYLES: Record<WallFont, { family: string; weight: number }> = {
  modern: { family: "'Segoe UI', 'Ubuntu', 'Noto Sans', sans-serif", weight: 800 },
  classic: { family: "Georgia, 'DejaVu Serif', 'Noto Serif', serif", weight: 700 },
  poster: { family: "Impact, 'Anton', 'Oswald', 'DejaVu Sans Condensed', sans-serif", weight: 400 },
  script: { family: "'Segoe Script', 'Z003', 'URW Chancery L', cursive", weight: 700 },
  typewriter: { family: "'Courier New', 'Liberation Mono', 'DejaVu Sans Mono', monospace", weight: 700 },
  handwritten: { family: "'Segoe Print', 'Comic Neue', 'Comic Sans MS', cursive", weight: 700 },
};

interface WallTrackTextProps {
  title: string;
  artist: string;
  font: WallFont;
  /** Multiplicador del tamaño de letra. */
  scale: number;
  /** Esquina inferior izquierda del texto en la pared, que mira hacia +Z. */
  position: [number, number, number];
  /** Ancho disponible en unidades de mundo; lo que no entra se recorta con "…". */
  maxWidth: number;
}

const PIXELS_PER_UNIT = 64;
const TITLE_PX = 145;
const ARTIST_PX = 100;
const PADDING = 24;
const MAX_CANVAS = 4096;

/** Título y artista en curso escritos en la pared, a la derecha del cuadro. */
export function WallTrackText({ title, artist, font, scale, position, maxWidth }: WallTrackTextProps) {
  const maxAnisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());

  const label = useMemo(() => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const { family, weight } = WALL_FONT_STYLES[font];
    const limit = Math.min(MAX_CANVAS, (maxWidth / scale) * PIXELS_PER_UNIT) - PADDING * 2;
    const rows = [
      { text: title, px: TITLE_PX, color: '#ffffff' },
      { text: artist, px: ARTIST_PX, color: '#ffb067' },
    ].filter((row) => row.text.trim()).map((row) => {
      ctx.font = `${weight} ${row.px}px ${family}`;
      const [text] = wrapText(ctx, row.text, limit, 1);
      return { ...row, text, width: ctx.measureText(text).width };
    });
    if (!rows.length) return null;

    canvas.width = Math.ceil(Math.max(...rows.map((row) => row.width)) + PADDING * 2);
    canvas.height = Math.ceil(rows.reduce((sum, row) => sum + row.px * 1.35, 0) + PADDING * 2);
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    // Contorno oscuro para que se lea también sobre paredes claras.
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 12;
    let y = PADDING;
    for (const row of rows) {
      ctx.font = `${weight} ${row.px}px ${family}`;
      ctx.fillStyle = row.color;
      const middle = y + row.px * 0.675;
      ctx.strokeText(row.text, PADDING, middle);
      ctx.fillText(row.text, PADDING, middle);
      y += row.px * 1.35;
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = maxAnisotropy;
    return { map, width: canvas.width / PIXELS_PER_UNIT, height: canvas.height / PIXELS_PER_UNIT };
  }, [title, artist, font, scale, maxWidth, maxAnisotropy]);
  useEffect(() => () => label?.map.dispose(), [label]);

  if (!label) return null;
  const width = label.width * scale;
  const height = label.height * scale;
  return (
    <mesh position={[position[0] + width / 2, position[1] + height / 2, position[2]]} scale={[width, height, 1]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={label.map} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
