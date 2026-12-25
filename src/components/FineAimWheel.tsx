import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface FineAimWheelProps {
  onAimDelta: (deltaRad: number) => void;
  disabled?: boolean;
}

/**
 * Tactile horizontal micrometer wheel for ultra-precise aiming (0.05° steps)
 * on both Smartphone touchscreens and MacBook trackpads/mice.
 */
export const FineAimWheel: React.FC<FineAimWheelProps> = ({
  onAimDelta,
  disabled = false,
}) => {
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const [tickOffset, setTickOffset] = useState(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    lastXRef.current = e.clientX;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || disabled) return;
    e.stopPropagation();
    const dx = e.clientX - lastXRef.current;
    lastXRef.current = e.clientX;

    // 1 px = ~0.045 degrees (ultra fine precision)
    const radPerPx = (0.045 * Math.PI) / 180;
    onAimDelta(dx * radPerPx);
    setTickOffset((prev) => (prev + dx) % 20);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    draggingRef.current = false;
  };

  const nudgeDeg = (deg: number) => {
    if (disabled) return;
    onAimDelta((deg * Math.PI) / 180);
    setTickOffset((prev) => (prev + deg * 10) % 20);
  };

  return (
    <div
      className={`flex items-center gap-1.5 rounded-full bg-slate-950/80 border border-slate-700/70 backdrop-blur-md px-1.5 py-1 shadow-lg ${
        disabled ? 'opacity-40 pointer-events-none' : ''
      }`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => nudgeDeg(-0.25)}
        title="0,25° nach links (Pfeil links)"
        className="w-7 h-7 flex items-center justify-center rounded-full bg-slate-800/80 hover:bg-slate-700 active:scale-95 text-slate-200 transition"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative w-36 sm:w-48 h-7 rounded-full bg-slate-900/90 border border-slate-700/60 overflow-hidden cursor-ew-resize flex items-center justify-center touch-none"
        title="Feinzielen: Wischen oder Ziehen"
      >
        {/* Sliding micrometer ticks */}
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
          style={{ transform: `translateX(${tickOffset}px)` }}
        >
          <div className="flex items-center gap-[9px]">
            {Array.from({ length: 27 }).map((_, i) => (
              <div
                key={i}
                className={`w-[1.5px] rounded-full ${
                  i % 5 === 0 ? 'h-4 bg-sky-400/70' : 'h-2.5 bg-slate-500/60'
                }`}
              />
            ))}
          </div>
        </div>
        {/* Center hairline */}
        <div className="relative z-10 w-[2px] h-5 bg-sky-400 rounded-full shadow-[0_0_6px_rgba(56,189,248,0.8)] pointer-events-none" />
        <span className="absolute bottom-0.5 right-2 text-[9px] uppercase tracking-wider text-slate-400/80 font-medium pointer-events-none">
          Fein
        </span>
      </div>

      <button
        type="button"
        onClick={() => nudgeDeg(0.25)}
        title="0,25° nach rechts (Pfeil rechts)"
        className="w-7 h-7 flex items-center justify-center rounded-full bg-slate-800/80 hover:bg-slate-700 active:scale-95 text-slate-200 transition"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
};
