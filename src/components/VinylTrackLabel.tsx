import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import logoUrl from '../assets/OA_logo.png';

interface VinylTrackLabelProps {
  position: THREE.Vector3;
  radius: number;
  title: string;
  artist: string;
  /** Portada de la canción o de la radio; sin ella se ve el logo de OA Player. */
  cover: string | null;
  /** Quieta y de cara a la cámara: las letras compensan el escorzo. */
  fixed: boolean;
}

// Alto extra de las letras cuando la etiqueta no gira y se ve siempre en ángulo.
const FIXED_STRETCH = 1.45;

const SIZE = 1024;
const FONT = "'Segoe UI', 'Ubuntu', 'Noto Sans', sans-serif";

/** Reparte el texto en un máximo de líneas y recorta con "…" lo que no entre. */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);

  const visible = lines.slice(0, maxLines);
  if (lines.length > maxLines) visible[maxLines - 1] += '…';
  return visible.map((item) => {
    if (ctx.measureText(item).width <= maxWidth) return item;
    const chars = Array.from(item.replace(/…$/, ''));
    while (chars.length > 1 && ctx.measureText(`${chars.join('')}…`).width > maxWidth) chars.pop();
    return `${chars.join('').trimEnd()}…`;
  });
}

function drawLabel(canvas: HTMLCanvasElement, picture: HTMLImageElement | null, title: string, artist: string, stretch: number) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const c = SIZE / 2;
  const disc = (radius: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(c, c, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.clearRect(0, 0, SIZE, SIZE);
  disc(c, '#e8590c');
  disc(c - 26, '#1c1008');
  disc(c - 34, '#f6e7cd');

  if (picture) {
    const side = 340;
    const x = c - side / 2;
    const y = 92;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, side, side, side * 0.16);
    ctx.clip();
    // Centrada y recortada a un cuadrado, como en el cuadro de la pared.
    const width = picture.naturalWidth || side;
    const height = picture.naturalHeight || side;
    const scale = side / Math.min(width, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(picture, c - (width * scale) / 2, y + (side - height * scale) / 2, width * scale, height * scale);
    ctx.restore();
  }
  disc(20, '#120b06');

  const write = (lines: string[], y: number, lineHeight: number, color: string) => {
    ctx.fillStyle = color;
    lines.forEach((line, index) => {
      ctx.save();
      ctx.translate(c, y + index * lineHeight);
      ctx.scale(1, stretch);
      ctx.fillText(line, 0, 0);
      ctx.restore();
    });
  };
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Título grande en una línea; si no entra, dos líneas más pequeñas.
  ctx.font = `800 92px ${FONT}`;
  const short = ctx.measureText(title).width <= 860;
  if (!short) ctx.font = `800 70px ${FONT}`;
  write(wrapText(ctx, title, 860, short ? 1 : 2), short ? 640 : 606, 104, '#1c1008');
  ctx.font = `700 62px ${FONT}`;
  write(wrapText(ctx, artist, 660, 1), 812, 0, '#c2410c');
}

/** Etiqueta central del vinilo: portada (o logo de OA Player), título y artista en curso. */
export function VinylTrackLabel({ position, radius, title, artist, cover, fixed }: VinylTrackLabelProps) {
  const maxAnisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());

  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = maxAnisotropy;
    return map;
  }, [maxAnisotropy]);
  useEffect(() => () => texture.dispose(), [texture]);

  useEffect(() => {
    let active = true;
    const paint = (picture: HTMLImageElement | null) => {
      if (!active) return;
      drawLabel(texture.image as HTMLCanvasElement, picture, title, artist, fixed ? FIXED_STRETCH : 1);
      texture.needsUpdate = true;
    };
    // Si la portada no carga, se pasa al logo; y si tampoco, queda solo el texto.
    const load = (src: string, onError: () => void) => {
      const image = new Image();
      if (/^https?:/i.test(src)) image.crossOrigin = 'anonymous';
      image.onload = () => paint(image);
      image.onerror = onError;
      image.src = src;
    };
    const loadLogo = () => load(logoUrl, () => paint(null));
    if (cover) load(cover, loadLogo);
    else loadLogo();
    return () => { active = false; };
  }, [texture, title, artist, cover, fixed]);

  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[radius, 96]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}
