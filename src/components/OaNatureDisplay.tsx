import React from 'react';
import { CloudRain, Wind, Zap } from 'lucide-react';

/** Paletas del display; se cambian con el clic derecho. */
export const NATURE_PALETTES = [
  { top: '#1d0508', mid: '#5a1a16', horizon: '#c4512e', far: '#4a1613', near: '#260a0a', ground: '#120405', rain: '#ffb09a', wind: '#ffd9a0', moon: '#ffd9b8' },
  { top: '#1f0f02', mid: '#6a3a0c', horizon: '#e09a3a', far: '#553008', near: '#2c1804', ground: '#160b02', rain: '#ffd9a0', wind: '#ffe9bd', moon: '#fff0c8' },
  { top: '#02140b', mid: '#0c4a2c', horizon: '#4fae74', far: '#0d3f27', near: '#062415', ground: '#03130a', rain: '#a8ffcb', wind: '#d2ffd9', moon: '#e6ffe0' },
  { top: '#030a20', mid: '#123a70', horizon: '#5a9fd8', far: '#12335c', near: '#091c38', ground: '#040e1f', rain: '#b5deff', wind: '#d2ecff', moon: '#eaf5ff' },
  { top: '#10041f', mid: '#44176a', horizon: '#b060c8', far: '#3b1558', near: '#1f0a33', ground: '#10041c', rain: '#e5baff', wind: '#f0d6ff', moon: '#fbe8ff' },
  { top: '#01161a', mid: '#0a4a50', horizon: '#48b8ac', far: '#0b4044', near: '#052629', ground: '#021416', rain: '#a8fff0', wind: '#ccfff4', moon: '#e4fffb' },
];

interface OaNatureDisplayProps {
  palette: (typeof NATURE_PALETTES)[number];
  enabled: boolean;
  windowClosed: boolean;
  rainVolume: number;
  windVolume: number;
  windIntensity: number;
  thunderVolume: number;
  flashOpacity: number;
  labels: { place: string; rain: string; wind: string; thunder: string };
  onNextPalette: () => void;
}

const CHIP: React.CSSProperties = {
  padding: '4px 8px', borderRadius: '8px', background: 'rgba(5,6,9,0.62)', border: '1px solid rgba(255,255,255,0.1)',
  color: 'rgba(255,255,255,0.9)', fontSize: '8.5px', fontWeight: 800, letterSpacing: '0.06em',
};

const SIZE = 260;
const GROUND_Y = 196;

// Valores fijos repartidos con aspecto irregular.
const spread = (index: number, step: number, range: number) => (index * step) % range;
const STARS = Array.from({ length: 26 }, (_, i) => ({ x: spread(i, 67.3, 260), y: 8 + spread(i, 31.7, 92), r: 0.4 + (i % 3) * 0.3, delay: (i % 7) * 0.5 }));
const FAR_RAIN = Array.from({ length: 34 }, (_, i) => ({ x: spread(i, 53.7, 310) - 40, delay: -spread(i, 0.37, 1.3), length: 7 + (i % 3) * 2 }));
const NEAR_RAIN = Array.from({ length: 26 }, (_, i) => ({ x: spread(i, 71.9, 310) - 40, delay: -spread(i, 0.29, 0.8), length: 16 + (i % 4) * 4 }));
const SPLASHES = Array.from({ length: 12 }, (_, i) => ({ x: 10 + spread(i, 61.3, 240), y: 206 + spread(i, 13.7, 24), delay: -spread(i, 0.31, 1.1) }));
const WIND = Array.from({ length: 6 }, (_, i) => ({ y: 58 + i * 23, width: 46 + (i % 3) * 22, delay: -i * 0.55 }));
const GRASS = Array.from({ length: 46 }, (_, i) => ({ x: spread(i, 17.9, 264), h: 7 + (i % 6) * 2.4, delay: -(i % 10) * 0.18 }));
const PINES = [
  { x: 24, y: 192, s: 1.15 }, { x: 50, y: 188, s: 0.8 }, { x: 206, y: 190, s: 0.95 }, { x: 236, y: 194, s: 1.3 },
];
const GLASS_DROPS = Array.from({ length: 22 }, (_, i) => ({ x: 34 + spread(i, 43.1, 190), y: 34 + spread(i, 59.3, 150), r: 0.9 + (i % 4) * 0.45, runs: i % 4 === 0, delay: -i * 0.7 }));

/** Paisaje animado de OA Nature: responde a la lluvia, el viento y los truenos. */
export function OaNatureDisplay({ palette, enabled, windowClosed, rainVolume, windVolume, windIntensity, thunderVolume, flashOpacity, labels, onNextPalette }: OaNatureDisplayProps) {
  const play = enabled ? 'running' : 'paused';
  const swaySeconds = 3.4 - windIntensity * 2;
  const swayAngle = enabled ? 0.6 + windIntensity * 3 : 0;
  const cloudSeconds = 70 - windIntensity * 45;
  const farCount = Math.round(FAR_RAIN.length * Math.min(1, rainVolume * 1.3));
  const nearCount = Math.round(NEAR_RAIN.length * rainVolume);
  const meters = [
    { key: 'rain', label: labels.rain, value: rainVolume, Icon: CloudRain },
    { key: 'wind', label: labels.wind, value: windVolume, Icon: Wind },
    { key: 'thunder', label: labels.thunder, value: thunderVolume, Icon: Zap },
  ];

  const cloud = (x: number, y: number, scale: number, opacity: number) => (
    <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={opacity}>
      <path d="M8 26 a12 12 0 0 1 4 -23 a18 18 0 0 1 33 -4 a14 14 0 0 1 23 8 a10 10 0 0 1 2 19 z" />
    </g>
  );

  return (
    <div
      onContextMenu={(event) => { event.preventDefault(); onNextPalette(); }}
      style={{ width: '260px', height: '260px', flexShrink: 0, borderRadius: '14px', border: '1px solid rgba(255,255,255,0.12)', boxShadow: `0 0 0 4px rgba(0,0,0,0.55), 0 10px 30px rgba(0,0,0,0.45)${enabled ? `, 0 0 34px ${palette.horizon}33` : ''}`, position: 'relative', overflow: 'hidden', background: palette.top, transition: 'box-shadow 300ms ease' }}
    >
      <svg width={SIZE} height={SIZE} viewBox="0 0 260 260" aria-hidden="true" style={{ position: 'absolute', inset: 0, filter: enabled ? 'none' : 'brightness(0.5) saturate(0.55)', transition: 'filter 300ms ease' }}>
        <defs>
          <linearGradient id="nature-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={palette.top} />
            <stop offset="0.5" stopColor={palette.mid} />
            <stop offset="0.8" stopColor={palette.horizon} />
          </linearGradient>
          <radialGradient id="nature-moon">
            <stop offset="0" stopColor={palette.moon} stopOpacity="0.55" />
            <stop offset="1" stopColor={palette.moon} stopOpacity="0" />
          </radialGradient>
          <radialGradient id="nature-lamp">
            <stop offset="0" stopColor="#ffc46b" stopOpacity="0.6" />
            <stop offset="1" stopColor="#ffc46b" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="nature-wood" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7a5433" />
            <stop offset="1" stopColor="#4a301b" />
          </linearGradient>
          <linearGradient id="nature-curtain" x1="0" y1="0" x2="1" y2="0" spreadMethod="repeat" gradientUnits="userSpaceOnUse" gradientTransform="scale(9 1)">
            <stop offset="0" stopColor="#000" stopOpacity="0.35" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.1" />
            <stop offset="1" stopColor="#000" stopOpacity="0.35" />
          </linearGradient>
        </defs>

        {/* Cielo, estrellas y luna */}
        <rect width={SIZE} height={SIZE} fill="url(#nature-sky)" />
        {STARS.map((star, i) => (
          <circle key={i} cx={star.x} cy={star.y} r={star.r} fill={palette.moon} opacity="0.6" style={{ animation: `oa-nature-star 3.6s ease-in-out ${star.delay}s infinite`, animationPlayState: play }} />
        ))}
        <circle cx="196" cy="52" r="44" fill="url(#nature-moon)" />
        <circle cx="196" cy="52" r="17" fill={palette.moon} />
        <g fill={palette.mid} opacity="0.22"><circle cx="190" cy="47" r="4" /><circle cx="202" cy="57" r="3" /><circle cx="200" cy="44" r="1.8" /></g>

        {/* Nubes: dos copias para que el recorrido no tenga corte */}
        <g fill={palette.top} style={{ animation: `oa-nature-cloud ${cloudSeconds}s linear infinite`, animationPlayState: play }}>
          {[0, -SIZE].map((offset) => (
            <g key={offset} transform={`translate(${offset} 0)`}>
              {cloud(14, 34, 1.15, 0.72)}
              {cloud(120, 22, 0.85, 0.55)}
              {cloud(168, 60, 1, 0.66)}
            </g>
          ))}
        </g>

        {/* Rayo, sólo mientras dura el destello */}
        {flashOpacity > 0 && (
          <path d="M84 44 L70 82 L84 80 L66 122 L78 120 L60 160" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 6px #fff)' }} />
        )}

        {/* Montañas y colinas */}
        <path d="M0 172 L34 132 L62 158 L104 116 L146 162 L184 128 L222 160 L260 136 V260 H0 Z" fill={palette.far} opacity="0.75" />
        <path d="M0 186 Q60 158 130 182 T260 176 V260 H0 Z" fill={palette.near} />

        {/* Pinos */}
        {PINES.map((pine, i) => (
          <g key={i} transform={`translate(${pine.x} ${pine.y}) scale(${pine.s})`}>
            <g fill={palette.ground} style={{ transformOrigin: '0px 0px', animation: `oa-nature-sway ${swaySeconds}s ease-in-out ${-i * 0.6}s infinite`, animationPlayState: play }}>
              <rect x="-2" y="-8" width="4" height="12" />
              <path d="M0 -62 L11 -40 H6 L15 -24 H8 L19 -6 H-19 L-8 -24 H-15 L-6 -40 H-11 Z" />
            </g>
          </g>
        ))}

        {/* Humo de la chimenea */}
        {[0, 1, 2].map((i) => (
          <circle key={i} cx="153" cy="124" r="4" fill={palette.moon} opacity="0" style={{ transformBox: 'fill-box', transformOrigin: 'center', animation: enabled ? `oa-nature-smoke 4.5s ease-out ${-i * 1.5}s infinite` : 'none' }} />
        ))}

        {/* Casa con las luces encendidas */}
        <rect x="147" y="124" width="11" height="24" fill="#1d1310" />
        <rect x="96" y="150" width="70" height="46" fill="#3a271c" />
        <path d="M96 159 H166 M96 168 H166 M96 177 H166 M96 186 H166" stroke="#000" strokeOpacity="0.28" />
        <polygon points="86,152 131,120 176,152" fill="#1d1310" />
        <path d="M86 152 L131 120 L176 152" fill="none" stroke={palette.moon} strokeOpacity="0.35" strokeWidth="1.2" />
        <rect x="123" y="167" width="16" height="29" rx="1.5" fill="#1a100b" />
        <circle cx="135.5" cy="182" r="1.1" fill="#ffcf85" />
        {enabled && <><circle cx="109.5" cy="169" r="26" fill="url(#nature-lamp)" /><circle cx="152.5" cy="169" r="26" fill="url(#nature-lamp)" /></>}
        {[103, 146].map((x) => (
          <g key={x}>
            <rect x={x} y="162" width="13" height="14" rx="1" fill={enabled ? '#ffd27d' : '#3d3026'} stroke="#1a100b" strokeWidth="1.4" />
            <path d={`M${x + 6.5} 162 V176 M${x} 169 H${x + 13}`} stroke="#1a100b" strokeWidth="1.2" />
          </g>
        ))}

        {/* Suelo, camino, salpicaduras y hierba */}
        <path d={`M0 ${GROUND_Y} Q130 188 260 ${GROUND_Y} V260 H0 Z`} fill={palette.ground} />
        <path d="M124 195 H138 L160 260 H92 Z" fill={enabled ? '#ffc46b' : palette.moon} opacity="0.1" />
        {enabled && SPLASHES.slice(0, Math.round(SPLASHES.length * rainVolume)).map((splash, i) => (
          <ellipse key={i} cx={splash.x} cy={splash.y} rx="7" ry="2.2" fill="none" stroke={palette.rain} strokeWidth="0.8" style={{ transformBox: 'fill-box', transformOrigin: 'center', animation: `oa-nature-splash 1.1s ease-out ${splash.delay}s infinite` }} />
        ))}
        {GRASS.map((blade, i) => (
          <path key={i} d={`M${blade.x} 236 q1 ${-blade.h * 0.6} 2.5 ${-blade.h}`} stroke={palette.far} strokeWidth="1.5" strokeLinecap="round" fill="none" style={{ transformOrigin: `${blade.x}px 236px`, animation: `oa-nature-grass ${swaySeconds * 0.7}s ease-in-out ${blade.delay}s infinite`, animationPlayState: play }} />
        ))}

        {/* Lluvia lejana y cercana, y ráfagas */}
        {enabled && (
          <g strokeLinecap="round" fill="none">
            {FAR_RAIN.slice(0, farCount).map((drop, i) => (
              <path key={i} d={`M${drop.x} -20 l2 ${drop.length}`} stroke={palette.rain} strokeWidth="0.7" opacity="0.38" style={{ animation: `oa-nature-rain 1.3s linear ${drop.delay}s infinite` }} />
            ))}
            {NEAR_RAIN.slice(0, nearCount).map((drop, i) => (
              <path key={i} d={`M${drop.x} -40 l${drop.length * 0.2} ${drop.length}`} stroke={palette.rain} strokeWidth="1.3" opacity="0.62" style={{ animation: `oa-nature-rain 0.8s linear ${drop.delay}s infinite` }} />
            ))}
            {WIND.map((gust, i) => (
              <path key={i} d={`M-100 ${gust.y} q${gust.width / 4} -5 ${gust.width / 2} 0 t${gust.width / 2} 0`} stroke={palette.wind} strokeWidth="1.2" opacity={windVolume * 0.7} style={{ animation: `oa-nature-wind ${3.4 - windIntensity * 1.7}s ease-in-out ${gust.delay}s infinite` }} />
            ))}
          </g>
        )}
        <rect width={SIZE} height={SIZE} fill="#fff" opacity={flashOpacity * 0.75} style={{ transition: 'opacity 30ms ease-out' }} />

        {/* Interior: la misma vista desde dentro, con la ventana cerrada */}
        {windowClosed && (
          <g>
            {GLASS_DROPS.slice(0, enabled ? Math.round(GLASS_DROPS.length * rainVolume) : 0).map((drop, i) => (
              <ellipse key={i} cx={drop.x} cy={drop.y} rx={drop.r} ry={drop.r * 1.35} fill="#fff" opacity="0.5" style={drop.runs ? { animation: `oa-nature-glass 7s ease-in ${drop.delay}s infinite` } : undefined} />
            ))}
            <path d="M26 24 H104 L26 128 Z" fill="#fff" opacity="0.06" />
            <path d="M0 0 H260 V260 H0 Z M24 22 V200 H236 V22 Z" fillRule="evenodd" fill="#2b1f1a" />
            <path d="M0 0 H260 V260 H0 Z M24 22 V200 H236 V22 Z" fillRule="evenodd" fill={palette.mid} opacity="0.18" />
            <rect x="24" y="22" width="212" height="178" fill="none" stroke="url(#nature-wood)" strokeWidth="8" />
            <path d="M130 22 V200 M24 104 H236" stroke="#5e4027" strokeWidth="5" />
            {/* Cortinas y barra */}
            <path d="M14 14 H62 Q60 90 30 134 Q34 170 32 204 H14 Z" fill={palette.horizon} />
            <path d="M14 14 H62 Q60 90 30 134 Q34 170 32 204 H14 Z" fill="url(#nature-curtain)" />
            <path d="M246 14 H198 Q200 90 230 134 Q226 170 228 204 H246 Z" fill={palette.horizon} />
            <path d="M246 14 H198 Q200 90 230 134 Q226 170 228 204 H246 Z" fill="url(#nature-curtain)" />
            <path d="M8 13 H252" stroke="#8a6240" strokeWidth="4" strokeLinecap="round" />
            <circle cx="8" cy="13" r="4.5" fill="#a87a50" /><circle cx="252" cy="13" r="4.5" fill="#a87a50" />
            {/* Repisa con una planta y una taza */}
            <rect x="12" y="201" width="236" height="12" rx="2.5" fill="url(#nature-wood)" />
            <path d="M58 184 q-13 -9 -11 -23 q11 6 12 22 q0 -19 9 -26 q6 14 -5 27 z" fill="#3f8f5a" />
            <path d="M48 184 H72 L69 201 H51 Z" fill="#b5623c" />
            <path d="M186 186 h19 v10 q0 5 -5 5 h-9 q-5 0 -5 -5 z" fill="#e9e2d4" />
            <path d="M205 188 q7 0 7 4.5 t-7 4.5" fill="none" stroke="#e9e2d4" strokeWidth="2.2" />
            <path d="M192 181 q-3 -4 0 -7 t0 -7 M199 181 q-3 -4 0 -7 t0 -7" fill="none" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" opacity={enabled ? 0.5 : 0} style={{ animation: 'oa-nature-star 2.8s ease-in-out infinite' }} />
          </g>
        )}
      </svg>

      {/* Reflejo del cristal del display */}
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(160deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0) 32%)', boxShadow: 'inset 0 0 26px rgba(0,0,0,0.45)', borderRadius: 'inherit', pointerEvents: 'none' }} />

      {/* Estado arriba y niveles abajo, sin tapar el paisaje */}
      <div style={{ position: 'absolute', top: '8px', left: '8px', right: '8px', display: 'flex', justifyContent: 'space-between', gap: '8px', pointerEvents: 'none' }}>
        <span style={{ ...CHIP, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{labels.place}</span>
        <span style={{ ...CHIP, display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: enabled ? '#4ade80' : 'rgba(255,255,255,0.25)', boxShadow: enabled ? '0 0 7px #4ade80' : 'none' }} />
          {enabled ? 'ON' : 'OFF'}
        </span>
      </div>
      <div style={{ ...CHIP, position: 'absolute', left: '8px', right: '8px', bottom: '8px', padding: '5px 9px', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '12px' }}>
        {meters.map(({ key, label, value, Icon }) => (
          <div key={key} title={label} style={{ display: 'flex', alignItems: 'center', gap: '6px', opacity: enabled ? 1 : 0.5 }}>
            <Icon size={11} style={{ flexShrink: 0 }} />
            <div style={{ flex: 1, height: '3px', borderRadius: '2px', background: 'rgba(255,255,255,0.18)' }}>
              <div style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, height: '100%', borderRadius: '2px', background: palette.rain }} />
            </div>
          </div>
        ))}
      </div>

      <style>{`
        @keyframes oa-nature-rain { to { transform: translate(66px, 330px); } }
        @keyframes oa-nature-wind { to { transform: translateX(470px); } }
        @keyframes oa-nature-cloud { to { transform: translateX(${SIZE}px); } }
        @keyframes oa-nature-star { 50% { opacity: 0.15; } }
        @keyframes oa-nature-sway { 0%, 100% { transform: rotate(${-swayAngle}deg); } 50% { transform: rotate(${swayAngle}deg); } }
        @keyframes oa-nature-grass { 0%, 100% { transform: rotate(${-swayAngle * 3}deg); } 50% { transform: rotate(${swayAngle * 3}deg); } }
        @keyframes oa-nature-splash { from { transform: scale(0.1); opacity: 0.8; } to { transform: scale(1); opacity: 0; } }
        @keyframes oa-nature-smoke { 0% { transform: translate(0, 0) scale(0.5); opacity: 0; } 25% { opacity: 0.3; } 100% { transform: translate(${10 + windIntensity * 34}px, -44px) scale(2.6); opacity: 0; } }
        @keyframes oa-nature-glass { 0%, 55% { transform: translateY(0); } 100% { transform: translateY(150px); } }
      `}</style>
    </div>
  );
}
