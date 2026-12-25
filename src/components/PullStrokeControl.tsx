import React, { useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';

interface PullStrokeControlProps {
  disabled?: boolean;
  onPullChange: (pullRatio: number) => void; // 0 .. 1 live 3D cue stick pullback
  onReleaseShoot: (speedMs: number) => void;
}

/**
 * Tactile vertical Pull-Back-to-Shoot control for Smartphone & MacBook:
 * Drag downward -> McDermott L10 cue pulls back live in 3D.
 * Release -> fires smoothly at that exact pulled speed.
 * Slide back to top (< 7%) -> cancels safely without shooting!
 */
export const PullStrokeControl: React.FC<PullStrokeControlProps> = ({
  disabled = false,
  onPullChange,
  onReleaseShoot,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const startYRef = useRef(0);
  const ratioRef = useRef(0);
  const [pullRatio, setPullRatio] = useState(0);

  const ratioToSpeed = (r: number) =>
    Math.round((0.5 + r * 5.0) * 10) / 10; // 0.5 .. 5.5 m/s

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    startYRef.current = e.clientY;
    ratioRef.current = 0;
    setPullRatio(0);
    onPullChange(0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || disabled) return;
    e.stopPropagation();
    const maxPx = 128;
    const dy = Math.max(0, e.clientY - startYRef.current);
    const ratio = Math.max(0, Math.min(1, dy / maxPx));
    ratioRef.current = ratio;
    setPullRatio(ratio);
    onPullChange(ratio);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    draggingRef.current = false;
    const finalRatio = ratioRef.current;
    ratioRef.current = 0;
    setPullRatio(0);
    onPullChange(0);

    if (finalRatio >= 0.07) {
      onReleaseShoot(ratioToSpeed(finalRatio));
    }
  };

  const speed = ratioToSpeed(pullRatio);
  const activeColor =
    pullRatio < 0.25
      ? 'from-sky-400 to-emerald-400'
      : pullRatio < 0.65
        ? 'from-emerald-400 to-amber-400'
        : 'from-amber-400 to-rose-500';

  return (
    <div
      ref={trackRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      title="Zug-Stoß: Nach unten ziehen & loslassen (hochziehen = abbrechen)"
      className={`relative w-12 h-36 sm:h-40 rounded-full bg-slate-950/82 border border-slate-700/80 backdrop-blur-md shadow-2xl flex flex-col items-center justify-between py-2 px-1.5 select-none touch-none cursor-ns-resize transition ${
        disabled ? 'opacity-35 pointer-events-none' : ''
      }`}
    >
      {/* Top Label / Live Speed */}
      <div className="text-[9px] font-mono font-bold text-center leading-tight text-slate-300 pointer-events-none">
        {pullRatio >= 0.07 ? (
          <span className="text-emerald-300">{speed.toFixed(1)}</span>
        ) : (
          <span className="text-slate-400 uppercase">Zug</span>
        )}
      </div>

      {/* Inner Track Fill */}
      <div className="relative w-3 flex-1 my-1 rounded-full bg-slate-900 overflow-hidden border border-slate-800 pointer-events-none">
        <div
          className={`absolute top-0 left-0 right-0 rounded-full bg-gradient-to-b ${activeColor}`}
          style={{ height: `${Math.max(8, pullRatio * 100)}%` }}
        />
      </div>

      {/* Moving Knob Cue Indicator */}
      <div
        className="absolute left-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-slate-100 border-2 border-sky-400 shadow-lg flex items-center justify-center pointer-events-none transition-transform duration-75"
        style={{ top: `${18 + pullRatio * 64}%` }}
      >
        <ArrowDown className="w-4 h-4 text-slate-950" />
      </div>

      <div className="text-[8px] uppercase tracking-wider text-slate-500 font-semibold pointer-events-none">
        Stoß
      </div>
    </div>
  );
};
