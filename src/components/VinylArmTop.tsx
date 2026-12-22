import { CARTRIDGES } from './CartridgeSelector';

interface VinylArmTopProps {
  /** Id de la cápsula elegida. */
  cartridge: string;
  /** Emulación de vinilo encendida; apagada, la cápsula se ve dorada. */
  vinylActive: boolean;
  isPlaying: boolean;
  /** Avance de la pista, de 0 a 1: la aguja va del borde hacia la etiqueta.
   *  En radios online es siempre 0. */
  progress: number;
  /** Brazo a la vista; oculto, solo queda la base para volver a mostrarlo. */
  visible: boolean;
  /** Clic en la base redonda. */
  onToggle: () => void;
  label: string;
}

// Medidas sobre un lienzo de 240 × 240 con el disco (radio 108) en el centro.
const PIVOT = { x: 222, y: 30 };
const LENGTH = 125;
const OUTER_RADIUS = 98;
const INNER_RADIUS = 50;
// En pausa el brazo descansa fuera de los surcos.
const REST_ANGLE = 84;
const INACTIVE_COLOR = '#d9a520';

const DEGREES = 180 / Math.PI;
const toCenter = { x: 120 - PIVOT.x, y: 120 - PIVOT.y };
const centerDistance = Math.hypot(toCenter.x, toCenter.y);
const centerAngle = Math.atan2(toCenter.y, toCenter.x) * DEGREES;

/** Giro del brazo que deja la aguja sobre el surco de ese radio. */
function armAngle(radius: number) {
  const cos = (centerDistance ** 2 + LENGTH ** 2 - radius ** 2) / (2 * centerDistance * LENGTH);
  return centerAngle - Math.acos(cos) * DEGREES;
}

/** Brazo del tocadiscos visto desde arriba, sobre el vinilo de la app principal. */
export function VinylArmTop({ cartridge, vinylActive, isPlaying, progress, visible, onToggle, label }: VinylArmTopProps) {
  const selected = CARTRIDGES.find((item) => item.id === cartridge) ?? CARTRIDGES[0];
  const isATStyle = ['retro', 'green', 'silver'].includes(selected.id);
  const done = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const angle = isPlaying ? armAngle(OUTER_RADIUS + (INNER_RADIUS - OUTER_RADIUS) * done) : REST_ANGLE;
  const color = vinylActive ? selected.color : INACTIVE_COLOR;
  const edge = vinylActive ? selected.border ?? 'rgba(0,0,0,0.55)' : '#6b4a08';

  return (
    <svg
      viewBox="0 0 240 240"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none', zIndex: 5 }}
    >
      <defs>
        <linearGradient id="vinyl-arm-metal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4f6f8" />
          <stop offset="0.5" stopColor="#aeb5be" />
          <stop offset="1" stopColor="#6d747d" />
        </linearGradient>
      </defs>
      <g transform={`translate(${PIVOT.x} ${PIVOT.y})`}>
        <g
          className={`vinyl-arm-base${visible ? '' : ' arm-hidden'}`}
          role="switch"
          aria-checked={visible}
          aria-label={label}
          tabIndex={0}
          // El resto del disco cambia de vista al hacer clic; la base no.
          onClick={(e) => { e.stopPropagation(); onToggle(); }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            e.stopPropagation();
            if (!e.repeat) onToggle();
          }}
        >
          <title>{label}</title>
          <circle r="17" fill="#1b1c20" stroke="#3a3c43" strokeWidth="1.5" />
          <circle className="vinyl-arm-ring" r="13" fill="none" stroke="var(--accent)" strokeWidth="1" />
          <circle r="7.5" fill="#d4d9df" stroke="#6d747d" strokeWidth="1" />
          <circle r="2.5" fill="#5b616a" />
        </g>
        <g aria-hidden="true" style={{ opacity: visible ? 1 : 0, transform: `rotate(${angle}deg)`, transition: 'transform 0.9s ease, opacity 0.25s ease', filter: 'drop-shadow(0 3px 3px rgba(0,0,0,0.6))' }}>
          {/* Contrapeso y tubo */}
          <rect x="-29" y="-7" width="15" height="14" rx="2.5" fill="#2a2b31" stroke="#50535c" strokeWidth="0.8" />
          <path d={`M-14 0 H20 C50 0 60 -4 ${LENGTH - 24} 0`} fill="none" stroke="url(#vinyl-arm-metal)" strokeWidth="4" strokeLinecap="round" />
          <path d={`M-14 -1 H20 C50 -1 60 -5 ${LENGTH - 24} -1`} fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="0.9" strokeLinecap="round" />
          <circle r="7.5" fill="#d4d9df" stroke="#6d747d" strokeWidth="1" />
          <circle r="2.5" fill="#5b616a" />
          {/* Cápsula: rectangular (tipo AT95) o tallada en punta (tipo 2M) */}
          <path
            d={isATStyle
              ? `M${LENGTH - 20} -8.5 H${LENGTH + 1} L${LENGTH + 5} -6 V6 L${LENGTH + 1} 8.5 H${LENGTH - 20} Z`
              : `M${LENGTH - 20} -8.5 H${LENGTH - 3} L${LENGTH + 7} 0 L${LENGTH - 3} 8.5 H${LENGTH - 20} Z`}
            fill={color}
            stroke={edge}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          {/* Portacápsulas con sus tornillos y la uña */}
          <rect x={LENGTH - 28} y="-4.5" width="22" height="9" rx="2" fill="url(#vinyl-arm-metal)" stroke="#5b616a" strokeWidth="0.6" />
          <circle cx={LENGTH - 17} cy="0" r="1.2" fill="#3a3c43" />
          <circle cx={LENGTH - 11} cy="0" r="1.2" fill="#3a3c43" />
          <path d={`M${LENGTH - 14} -4.5 V-13`} stroke="#c9ced6" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
}
