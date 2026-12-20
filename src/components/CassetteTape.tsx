import React, { useEffect, useRef } from 'react';
import { translations } from '../translations';
import classicImg from '../assets/cassette/UI_tape_covers/classic.jpeg';
import rastaImg from '../assets/cassette/UI_tape_covers/rasta.jpeg';
import synthwaveImg from '../assets/cassette/UI_tape_covers/synthwave.jpeg';
import metalImg from '../assets/cassette/UI_tape_covers/metal.jpeg';
import natureImg from '../assets/cassette/UI_tape_covers/nature.jpeg';
import chiptuneImg from '../assets/cassette/UI_tape_covers/chiptune.jpeg';
import raveImg from '../assets/cassette/UI_tape_covers/90s_rave.jpeg';
import indieImg from '../assets/cassette/UI_tape_covers/indie.jpg';
import urbanImg from '../assets/cassette/UI_tape_covers/urban.jpeg';

export type CassetteDesign = 'classic' | 'rasta' | 'synthwave' | 'metal' | 'nature' | 'chiptune' | '90s_rave' | 'indie' | 'urban';

const TAPE_COVER_IMAGES: Record<CassetteDesign, string> = {
  classic: classicImg,
  rasta: rastaImg,
  synthwave: synthwaveImg,
  metal: metalImg,
  nature: natureImg,
  chiptune: chiptuneImg,
  '90s_rave': raveImg,
  indie: indieImg,
  urban: urbanImg,
};

interface CassetteTapeProps {
  isPlaying: boolean;
  cassetteControls: any;
  design: CassetteDesign;
  onCycleDesign: () => void;
  progress: number;
}

export const CassetteTape: React.FC<CassetteTapeProps> = ({
  isPlaying,
  cassetteControls,
  design,
  onCycleDesign,
  progress = 0,
}) => {
  const [language] = React.useState(() => {
    const saved = localStorage.getItem('language');
    return saved || window.navigator.language.split('-')[0] || 'en';
  });
  const t = (key: string) => (translations as any)[language]?.[key] || (translations as any)['en']?.[key] || key;
  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onCycleDesign();
  };

  /* 📏 GROSOR DE LA CINTA */
  const MIN_TAPE = 2;
  const MAX_TAPE = 28;
  const REEL_RADIUS = 14;
  const R0 = REEL_RADIUS + MIN_TAPE; // 16
  const R1 = REEL_RADIUS + MAX_TAPE; // 42
  const leftTapeOfs = MIN_TAPE + (MAX_TAPE - MIN_TAPE) * progress;
  const rightTapeOfs = MAX_TAPE - (MAX_TAPE - MIN_TAPE) * progress;
  const leftRadius = R0 + (R1 - R0) * progress;
  const rightRadius = R1 - (R1 - R0) * progress;

  /* 🔄 ROTACIÓN CONTINUA POR RAF (independiente de la duración de la pista) */
  const leftAngleRef = useRef(0);
  const rightAngleRef = useRef(0);
  const leftReelRef = useRef<HTMLDivElement>(null);
  const rightReelRef = useRef<HTMLDivElement>(null);
  const leftRadiusRef = useRef(leftRadius);
  const rightRadiusRef = useRef(rightRadius);
  leftRadiusRef.current = leftRadius;
  rightRadiusRef.current = rightRadius;

  useEffect(() => {
    if (progress < 0.001) {
      leftAngleRef.current = 0;
      rightAngleRef.current = 0;
    }
  }, [progress]);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId: number;
    let lastTime = performance.now();
    const TAPE_SPEED = 100; // px/s de velocidad lineal de cinta (constante)
    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      const lr = leftRadiusRef.current;
      const rr = rightRadiusRef.current;
      leftAngleRef.current += (TAPE_SPEED / lr) * dt * (180 / Math.PI);
      rightAngleRef.current += (TAPE_SPEED / rr) * dt * (180 / Math.PI);
      if (leftReelRef.current)
        leftReelRef.current.style.transform = `rotate(${leftAngleRef.current}deg)`;
      if (rightReelRef.current)
        rightReelRef.current.style.transform = `rotate(${rightAngleRef.current}deg)`;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  return (
    <div className="cassette-player" onContextMenu={handleContextMenu} title={t('cassetteRightClickHint')}>
      <div className="cassette-body">
        {/* Screws */}
        <div className="cassette-screw" style={{ top: '6px', left: '6px' }}>+</div>
        <div className="cassette-screw" style={{ top: '6px', right: '6px' }}>+</div>
        <div className="cassette-screw" style={{ bottom: '30px', left: '6px' }}>+</div>
        <div className="cassette-screw" style={{ bottom: '30px', right: '6px' }}>+</div>

        {/* Dynamic Cassette Label */}
        <div className="cassette-label" style={{ backgroundImage: `url(${TAPE_COVER_IMAGES[design]})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
          <div className="cassette-window">
            <div className="cassette-reels">

              {/* 🔄 REEL IZQUIERDO */}
              <div
                ref={leftReelRef}
                className="reel"
                style={{ '--tape-ofs': `${leftTapeOfs}px` } as React.CSSProperties}
              >
                <div className="reel-clip" />
                <div className="reel-center" />
              </div>

              {/* 🔄 REEL DERECHO */}
              <div
                ref={rightReelRef}
                className="reel"
                style={{ '--tape-ofs': `${rightTapeOfs}px` } as React.CSSProperties}
              >
                <div className="reel-clip" />
                <div className="reel-center" />
              </div>

            </div>
          </div>
        </div>

        {/* Bottom Section */}
        <div className="cassette-bottom">
          <div className="cassette-hole" />
          <div style={{ width: '40px', height: '12px', background: 'rgba(0,0,0,0.3)', borderRadius: '2px' }} />
          <div className="cassette-hole" />
        </div>
      </div>
    </div>
  );
};