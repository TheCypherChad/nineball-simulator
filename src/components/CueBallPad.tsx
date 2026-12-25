import React, { useRef } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { SHAFT_SPECS, ShaftType } from '../physics/constants';

interface CueBallPadProps {
  tipX: number; // -1 .. +1
  tipY: number; // -1 .. +1
  elevationDeg: number;
  shaftType: ShaftType;
  enableSquirt: boolean;
  onChangeTip: (x: number, y: number) => void;
  onChangeElevation: (deg: number) => void;
  onClose: () => void;
}

export const CueBallPad: React.FC<CueBallPadProps> = ({
  tipX,
  tipY,
  elevationDeg,
  shaftType,
  enableSquirt,
  onChangeTip,
  onChangeElevation,
  onClose,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updateFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36; // Visual miscue ring radius

    let nx = (e.clientX - cx) / maxR;
    let ny = -(e.clientY - cy) / maxR; // Up = +tipY (Follow)
    const mag = Math.hypot(nx, ny);
    if (mag > 1) {
      nx /= mag;
      ny /= mag;
    }
    onChangeTip(Math.round(nx * 20) / 20, Math.round(ny * 20) / 20);
  };

  const shaft = SHAFT_SPECS[shaftType];
  const squirtDeg = enableSquirt
    ? ((-tipX * shaft.squirtFactor * 180) / Math.PI).toFixed(1)
    : '0.0';

  const verticalLabel =
    tipY > 0.25 ? 'Nachlauf (Topspin)' : tipY < -0.25 ? 'Rücklauf (Draw)' : 'Mitte (Stun)';
  const sideLabel =
    tipX > 0.15 ? 'Rechtseffet' : tipX < -0.15 ? 'Linkseffet' : 'Kein Seiteneffet';

  return (
    <div
      className="w-64 rounded-2xl bg-slate-950/92 border border-slate-700/80 backdrop-blur-xl p-3.5 shadow-2xl text-slate-100"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between mb-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
            Treffpunkt &amp; Effet
          </h3>
          <p className="text-[11px] text-slate-400">
            {verticalLabel} · {sideLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Interactive Cue Ball Circle */}
      <div className="flex justify-center my-2">
        <div
          ref={padRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            draggingRef.current = true;
            updateFromEvent(e);
          }}
          onPointerMove={(e) => {
            if (draggingRef.current) updateFromEvent(e);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          className="relative w-40 h-40 rounded-full bg-gradient-to-br from-[#fcfbf7] via-[#ebe5d5] to-[#cbc2ae] shadow-[inset_-6px_-8px_18px_rgba(15,23,42,0.35),0_6px_20px_rgba(0,0,0,0.6)] cursor-crosshair touch-none"
        >
          {/* Crosshair */}
          <div className="absolute left-1/2 top-3 bottom-3 w-[1px] -translate-x-1/2 bg-slate-500/35 pointer-events-none" />
          <div className="absolute top-1/2 left-3 right-3 h-[1px] -translate-y-1/2 bg-slate-500/35 pointer-events-none" />

          {/* Safe miscue limit circle (0.5 R) */}
          <div className="absolute left-1/2 top-1/2 w-[72%] h-[72%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-rose-500/50 pointer-events-none" />

          {/* Tip contact dot */}
          <div
            className="absolute w-5 h-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-600 border-2 border-white shadow-md pointer-events-none"
            style={{
              left: `${50 + tipX * 36}%`,
              top: `${50 - tipY * 36}%`,
            }}
          />
        </div>
      </div>

      {/* Quick Presets */}
      <div className="grid grid-cols-3 gap-1.5 mb-3">
        <button
          type="button"
          onClick={() => onChangeTip(0, 0.75)}
          className="text-[11px] py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
        >
          Nachlauf
        </button>
        <button
          type="button"
          onClick={() => onChangeTip(0, 0)}
          className="text-[11px] py-1 rounded-lg bg-sky-600/30 hover:bg-sky-600/45 border border-sky-500/40 text-sky-200 flex items-center justify-center gap-1"
        >
          <RotateCcw className="w-3 h-3" /> Mitte
        </button>
        <button
          type="button"
          onClick={() => onChangeTip(0, -0.75)}
          className="text-[11px] py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
        >
          Rücklauf
        </button>
      </div>

      {/* Cue Elevation */}
      <div className="space-y-1">
        <div className="flex justify-between text-[11px] text-slate-300">
          <span>Queue-Neigung (Elevation)</span>
          <span className="font-mono text-sky-300">{elevationDeg}°</span>
        </div>
        <input
          type="range"
          min={0}
          max={15}
          step={1}
          value={elevationDeg}
          onChange={(e) => onChangeElevation(Number(e.target.value))}
          className="w-full"
        />
      </div>

      {/* Live Squirt feedback for Wood vs Low-Deflection */}
      {Math.abs(tipX) > 0.05 && (
        <div className="mt-2.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/30 text-[11px] text-amber-200">
          {shaft.shortLabel}: Squirt-Versatz ca.{' '}
          <span className="font-mono font-semibold">{squirtDeg}°</span>
        </div>
      )}
    </div>
  );
};
