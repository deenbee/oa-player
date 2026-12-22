import { useEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

interface CoverFrameProps {
  /** Portada de la canción o logo de la radio. */
  src: string;
  /** Centro del cuadro en la pared, que mira hacia +Z. */
  position: [number, number, number];
  /** Lado de la imagen en unidades de mundo. */
  size: number;
}

const PIXELS = 1024;

/** Dibuja la portada centrada y recortada a un cuadrado. */
function toTexture(image: HTMLImageElement, anisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = PIXELS;
  canvas.height = PIXELS;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  // Fondo claro para los logos de radio con transparencia.
  ctx.fillStyle = '#f4efe6';
  ctx.fillRect(0, 0, PIXELS, PIXELS);
  const width = image.naturalWidth || PIXELS;
  const height = image.naturalHeight || PIXELS;
  const scale = PIXELS / Math.min(width, height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, (PIXELS - width * scale) / 2, (PIXELS - height * scale) / 2, width * scale, height * scale);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  return map;
}

/** Cuadro enmarcado con la portada; no aparece hasta que la imagen carga bien. */
export function CoverFrame({ src, position, size }: CoverFrameProps) {
  const maxAnisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());
  const [map, setMap] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let active = true;
    const image = new Image();
    // Sin esto, una imagen de internet no se puede usar como textura.
    if (/^https?:/i.test(src)) image.crossOrigin = 'anonymous';
    image.onload = () => { if (active) setMap(toTexture(image, maxAnisotropy)); };
    image.onerror = () => { if (active) setMap(null); };
    image.src = src;
    return () => { active = false; };
  }, [src, maxAnisotropy]);
  useEffect(() => () => map?.dispose(), [map]);

  const geometry = useMemo(() => {
    const border = size * 0.05;
    const matte = size * 0.06;
    const outer = size + (border + matte) * 2;
    const side = (w: number, h: number, x: number, y: number) =>
      new THREE.BoxGeometry(w, h, size * 0.06).translate(x, y, size * 0.03);
    const edge = (outer - border) / 2;
    const bars = [side(outer, border, 0, edge), side(outer, border, 0, -edge), side(border, outer, edge, 0), side(border, outer, -edge, 0)];
    const frame = mergeGeometries(bars);
    bars.forEach((item) => item.dispose());
    return {
      frame,
      matte: new THREE.PlaneGeometry(outer - border, outer - border).translate(0, 0, size * 0.012),
      picture: new THREE.PlaneGeometry(size, size).translate(0, 0, size * 0.02),
    };
  }, [size]);
  useEffect(() => () => Object.values(geometry).forEach((item) => item.dispose()), [geometry]);

  if (!map) return null;
  return (
    <group position={position}>
      <mesh geometry={geometry.frame}>
        <meshStandardMaterial color="#5a3a1e" emissive="#5a3a1e" emissiveIntensity={0.45} roughness={0.5} />
      </mesh>
      <mesh geometry={geometry.matte}>
        <meshBasicMaterial color="#e9e2d4" toneMapped={false} />
      </mesh>
      <mesh geometry={geometry.picture}>
        <meshBasicMaterial map={map} toneMapped={false} />
      </mesh>
    </group>
  );
}
