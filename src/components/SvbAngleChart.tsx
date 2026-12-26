import React, { useEffect, useState } from 'react';
import { FlipHorizontal2, X } from 'lucide-react';
import {
  getStageLabelsForDirection,
  SVB_STAGE_META,
  SvbShaftAimInfo,
  SvbStageNumber,
} from '../aiming/aiming';
import { FerruleAimDiagram } from './FerruleAimDiagram';

interface SvbAngleChartProps {
  open: boolean;
  onClose: () => void;
  currentCutAngleDeg: number | null;
  currentCutDirection: 'straight' | 'left' | 'right';
  currentStage: SvbStageNumber | null;
  onSelectStage: (
    stage: SvbStageNumber,
    cutSide: 'left' | 'right',
    sampleDeg: number
  ) => void;
}

interface StageFanSpec {
  stage: SvbStageNumber;
  minDeg: number;
  maxDeg: number;
  sampleDeg: number;
  zone: 'contact' | 'outer-edge' | 'cueball';
  fill: string;
  stroke: string;
  activeFill: string;
  textColor: string;
}

const STAGE_FAN_SPECS: StageFanSpec[] = [
  {
    stage: 1,
    minDeg: 0,
    maxDeg: 4,
    sampleDeg: 1,
    zone: 'contact',
    fill: 'rgba(34, 211, 238, 0.22)',
    activeFill: 'rgba(34, 211, 238, 0.52)',
    stroke: '#22d3ee',
    textColor: '#a5f3fc',
  },
  {
    stage: 2,
    minDeg: 4,
    maxDeg: 15,
    sampleDeg: 10,
    zone: 'contact',
    fill: 'rgba(6, 182, 212, 0.16)',
    activeFill: 'rgba(6, 182, 212, 0.46)',
    stroke: '#22d3ee',
    textColor: '#67e8f9',
  },
  {
    stage: 3,
    minDeg: 15,
    maxDeg: 23,
    sampleDeg: 19,
    zone: 'outer-edge',
    fill: 'rgba(251, 146, 60, 0.18)',
    activeFill: 'rgba(251, 146, 60, 0.50)',
    stroke: '#fb923c',
    textColor: '#fed7aa',
  },
  {
    stage: 4,
    minDeg: 23,
    maxDeg: 31,
    sampleDeg: 27,
    zone: 'outer-edge',
    fill: 'rgba(249, 115, 22, 0.22)',
    activeFill: 'rgba(249, 115, 22, 0.55)',
    stroke: '#fb923c',
    textColor: '#fdba74',
  },
  {
    stage: 5,
    minDeg: 31,
    maxDeg: 39,
    sampleDeg: 35,
    zone: 'outer-edge',
    fill: 'rgba(234, 88, 12, 0.22)',
    activeFill: 'rgba(234, 88, 12, 0.56)',
    stroke: '#fb923c',
    textColor: '#fed7aa',
  },
  {
    stage: 6,
    minDeg: 39,
    maxDeg: 55,
    sampleDeg: 46,
    zone: 'cueball',
    fill: 'rgba(244, 114, 182, 0.20)',
    activeFill: 'rgba(244, 114, 182, 0.52)',
    stroke: '#f472b6',
    textColor: '#fbcfe8',
  },
];

/** Builds a mock SvbShaftAimInfo so we can render the exact same FerruleAimDiagram SVG used in the live HUD. */
function buildPreviewSvbInfo(
  stage: SvbStageNumber,
  cutSide: 'left' | 'right'
): SvbShaftAimInfo {
  const meta = SVB_STAGE_META.find((m) => m.stage === stage) ?? SVB_STAGE_META[0];
  const labels = getStageLabelsForDirection(stage, cutSide);
  const insideSide: 'left' | 'right' = cutSide === 'left' ? 'left' : 'right';
  const outsideSide: 'left' | 'right' = cutSide === 'left' ? 'right' : 'left';
  const ferruleSide =
    meta.cuePosition === 'center'
      ? 'center'
      : meta.cuePosition === 'inside'
        ? insideSide
        : meta.cuePosition === 'outside'
          ? outsideSide
          : 'cueball';

  return {
    stage,
    targetZone: meta.targetZone,
    targetLabel: labels.targetLabel,
    cuePosition: meta.cuePosition,
    ferruleSide,
    cuePositionLabel: labels.ferruleLabel,
    compactCue: labels.compactLabel,
    referenceEdge: 'center',
    referenceOffsetM: 0,
    usesCueBallEdge: stage === 6,
    shortCue: labels.compactLabel,
    detail: labels.compactLabel,
    anchorX: 0,
    anchorZ: 0,
  };
}

/**
 * Interactive SVB 6-Stage Aiming Map Overlay:
 * - Visual 0°–55° angle fan showing the 3 color-coded zones (Contact Point / Outer Edge / Cue Ball)
 * - Live pointer showing where the current shot sits on the angle fan
 * - All 6 Ferrule-vs-Object-Ball mini diagrams side-by-side with Left Cut <-> Right Cut mirroring
 * - Click any sector or stage card to load that exact cut angle on the 3D table immediately
 */
export const SvbAngleChart: React.FC<SvbAngleChartProps> = ({
  open,
  onClose,
  currentCutAngleDeg,
  currentCutDirection,
  currentStage,
  onSelectStage,
}) => {
  const [cutSide, setCutSide] = useState<'left' | 'right'>(
    currentCutDirection === 'right' ? 'right' : 'left'
  );

  // Sync displayed cut side with the active shot whenever the chart opens
  useEffect(() => {
    if (open && (currentCutDirection === 'left' || currentCutDirection === 'right')) {
      setCutSide(currentCutDirection);
    }
  }, [open, currentCutDirection]);

  if (!open) return null;

  // Fan geometry:
  // Pocket is straight UP (12 o'clock). Object Ball sits at (ox, oy).
  // For a LEFT cut, cue ball approaches from the RIGHT-BOTTOM (+angle from 6 o'clock).
  // For a RIGHT cut, cue ball approaches from the LEFT-BOTTOM (-angle from 6 o'clock).
  // Tight, zoomed-in SVG geometry (240 x 238) so wedges & labels render 2x+ larger on mobile!
  const ox = cutSide === 'left' ? 54 : 186;
  const oy = 68;
  const fanR = 144;
  const sideSign = cutSide === 'left' ? 1 : -1; // +1 => fan opens right, -1 => fan opens left

  const polarPoint = (degFromDown: number, r: number): [number, number] => {
    const rad = (degFromDown * Math.PI) / 180;
    return [ox + sideSign * Math.sin(rad) * r, oy + Math.cos(rad) * r];
  };

  const sectorPath = (startDeg: number, endDeg: number, rOuter: number): string => {
    const [x1, y1] = polarPoint(startDeg, rOuter);
    const [x2, y2] = polarPoint(endDeg, rOuter);
    const sweep = sideSign > 0 ? 0 : 1;
    return `M ${ox} ${oy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rOuter} ${rOuter} 0 0 ${sweep} ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
  };

  const liveMatchesSide =
    currentCutAngleDeg !== null &&
    (currentCutDirection === 'straight' || currentCutDirection === cutSide);
  const clampedLiveDeg =
    currentCutAngleDeg !== null ? Math.min(55, Math.max(0, currentCutAngleDeg)) : null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[94dvh] overflow-y-auto rounded-3xl bg-slate-950/95 border border-slate-700/80 shadow-2xl p-3.5 sm:p-5 space-y-3.5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
              Shaft Aiming · 6-Stage Map{' '}
              <span className="text-xs sm:text-sm font-semibold text-slate-400">
                (13.0 mm · 0°–55°)
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Tap any angle wedge or stage card to load that exact cut on the table.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCutSide((s) => (s === 'left' ? 'right' : 'left'))}
              className="h-9 flex items-center gap-1.5 px-3.5 rounded-full bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200 text-xs sm:text-sm font-bold transition"
              title="Mirror Left Cut ↔ Right Cut"
            >
              <FlipHorizontal2 className="w-4 h-4" />
              <span>{cutSide === 'left' ? 'Left Cut' : 'Right Cut'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white transition"
              title="Close Shaft Map (Key M or Esc)"
              aria-label="Close Shaft Map"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Centerpiece: Zoomed-in 0°–55° Cut-Angle Fan + Responsive HTML 2-Zone Rule Card */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center rounded-2xl bg-[#091322] border border-slate-800/90 p-3 sm:p-4">
          <div className="sm:col-span-7 flex justify-center">
            <svg
              viewBox="0 0 240 238"
              className="w-full max-w-[320px] sm:max-w-[340px] h-auto select-none"
              role="img"
              aria-label="Shaft Aiming 0 to 55 degree cut angle fan"
            >
              {/* Pocket at top */}
              <circle cx={ox} cy={20} r={11} fill="#020617" stroke="#334155" strokeWidth="2" />
              <text
                x={ox}
                y={8}
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="8.5"
                fontWeight="800"
              >
                POCKET
              </text>

              {/* Object-Ball-to-Pocket line */}
              <line
                x1={ox}
                y1={oy - 14}
                x2={ox}
                y2={30}
                stroke="#34d399"
                strokeWidth="2"
                strokeDasharray="4 3"
              />
              <polygon
                points={`${ox},26 ${ox - 5},36 ${ox + 5},36`}
                fill="#34d399"
              />

              {/* Straight-in 0° reference axis downward */}
              <line
                x1={ox}
                y1={oy}
                x2={ox}
                y2={oy + fanR + 10}
                stroke="#334155"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />

              {/* 6 Interactive Angle Wedges */}
              {STAGE_FAN_SPECS.map((spec) => {
                const isCurrent = liveMatchesSide && currentStage === spec.stage;
                const midDeg = (spec.minDeg + spec.maxDeg) / 2;
                const labelRadii: Record<SvbStageNumber, number> = {
                  1: fanR * 0.86,
                  2: fanR * 0.66,
                  3: fanR * 0.86,
                  4: fanR * 0.66,
                  5: fanR * 0.86,
                  6: fanR * 0.74,
                };
                const [lx, ly] = polarPoint(midDeg, labelRadii[spec.stage]);
                return (
                  <g
                    key={spec.stage}
                    className="cursor-pointer group"
                    onClick={() => onSelectStage(spec.stage, cutSide, spec.sampleDeg)}
                  >
                    <path
                      d={sectorPath(spec.minDeg, spec.maxDeg, fanR)}
                      fill={isCurrent ? spec.activeFill : spec.fill}
                      stroke={spec.stroke}
                      strokeWidth={isCurrent ? 2.2 : 1.1}
                      opacity={isCurrent ? 1 : 0.94}
                    />
                    <text
                      x={lx}
                      y={ly + 4}
                      textAnchor="middle"
                      fill={isCurrent ? '#ffffff' : spec.textColor}
                      fontSize={spec.stage === 1 ? '10.5' : '12'}
                      fontWeight="800"
                    >
                      S{spec.stage}
                    </text>
                  </g>
                );
              })}

              {/* Degree tick labels along the outer arc */}
              {[0, 4, 15, 23, 31, 39, 55].map((deg) => {
                const [tx, ty] = polarPoint(deg, fanR + 15);
                const isMajor = deg === 15 || deg === 39;
                return (
                  <text
                    key={deg}
                    x={tx}
                    y={ty + 3.5}
                    textAnchor="middle"
                    fill={isMajor ? '#f8fafc' : '#94a3b8'}
                    fontSize={isMajor ? '11.5' : '10'}
                    fontWeight={isMajor ? '800' : '600'}
                  >
                    {deg}°
                  </text>
                );
              })}

              {/* Live Current-Shot Pointer Ray & Cue Ball */}
              {liveMatchesSide && clampedLiveDeg !== null && (() => {
                const [cx, cy] = polarPoint(clampedLiveDeg, fanR - 14);
                const badgeX = cutSide === 'left' ? 136 : 8;
                return (
                  <g>
                    <line
                      x1={ox}
                      y1={oy}
                      x2={cx}
                      y2={cy}
                      stroke="#f8fafc"
                      strokeWidth="2.4"
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={8}
                      fill="#f8fafc"
                      stroke="#0f172a"
                      strokeWidth="1.6"
                    />
                    <circle cx={cx} cy={cy} r={2} fill="#ef4444" />
                    <rect
                      x={badgeX}
                      y={16}
                      width={96}
                      height={24}
                      rx={12}
                      fill="#0f172a"
                      stroke="#38bdf8"
                      strokeWidth="1.3"
                    />
                    <text
                      x={badgeX + 48}
                      y={31.5}
                      textAnchor="middle"
                      fill="#7dd3fc"
                      fontSize="10.5"
                      fontWeight="800"
                    >
                      NOW: {currentCutAngleDeg.toFixed(1)}°
                    </text>
                  </g>
                );
              })()}

              {/* Object Ball at Fan Origin */}
              <circle
                cx={ox}
                cy={oy}
                r={14}
                fill="#facc15"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <circle cx={ox - 4.5} cy={oy - 4.5} r={3.2} fill="rgba(255,255,255,0.45)" />
              <text
                x={ox}
                y={oy + 3.8}
                textAnchor="middle"
                fill="#0f172a"
                fontSize="10"
                fontWeight="900"
              >
                OB
              </text>
            </svg>
          </div>

          {/* Crisp HTML 2-Zone Rule Legend (large & readable on mobile!) */}
          <div className="sm:col-span-5 rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 space-y-2.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              The 2-Zone Rule
            </div>

            <div className="flex items-start gap-2.5">
              <span className="w-3 h-3 rounded-full bg-cyan-400 shrink-0 mt-1" />
              <div className="leading-snug">
                <div className="text-sm font-bold text-cyan-200">
                  0°–15° → Contact Point
                </div>
                <div className="text-xs text-slate-400">
                  S1 Center · S2 {cutSide === 'left' ? 'Left' : 'Right'} Edge
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <span className="w-3 h-3 rounded-full bg-orange-400 shrink-0 mt-1" />
              <div className="leading-snug">
                <div className="text-sm font-bold text-orange-200">
                  15°–39° → {cutSide === 'left' ? 'Right' : 'Left'} Edge
                </div>
                <div className="text-xs text-slate-400">
                  S3 {cutSide === 'left' ? 'Right' : 'Left'} · S4 Center · S5{' '}
                  {cutSide === 'left' ? 'Left' : 'Right'}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <span className="w-3 h-3 rounded-full bg-pink-400 shrink-0 mt-1" />
              <div className="leading-snug">
                <div className="text-sm font-bold text-pink-200">
                  &gt;39° → Cue Ball Edge
                </div>
                <div className="text-xs text-slate-400">
                  S6 Overlap thin cuts
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* All 6 Visual Ferrule-vs-Ball Stage Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {STAGE_FAN_SPECS.map((spec) => {
            const meta =
              SVB_STAGE_META.find((m) => m.stage === spec.stage) ?? SVB_STAGE_META[0];
            const previewSvb = buildPreviewSvbInfo(spec.stage, cutSide);
            const isActive = liveMatchesSide && currentStage === spec.stage;
            const zoneStyles =
              spec.zone === 'contact'
                ? isActive
                  ? 'border-cyan-400 bg-cyan-500/20 shadow-[0_0_16px_rgba(34,211,238,0.28)]'
                  : 'border-cyan-500/35 bg-cyan-500/10 hover:bg-cyan-500/20'
                : spec.zone === 'outer-edge'
                  ? isActive
                    ? 'border-orange-400 bg-orange-500/20 shadow-[0_0_16px_rgba(251,146,60,0.28)]'
                    : 'border-orange-500/35 bg-orange-500/10 hover:bg-orange-500/20'
                  : isActive
                    ? 'border-pink-400 bg-pink-500/20 shadow-[0_0_16px_rgba(244,114,182,0.28)]'
                    : 'border-pink-500/35 bg-pink-500/10 hover:bg-pink-500/20';

            return (
              <button
                key={spec.stage}
                type="button"
                onClick={() => onSelectStage(spec.stage, cutSide, spec.sampleDeg)}
                className={`flex flex-col items-center gap-2 p-2.5 rounded-2xl border text-center transition ${zoneStyles}`}
              >
                <div className="flex items-center justify-between w-full text-xs font-bold">
                  <span className="text-white">Stage {spec.stage}</span>
                  <span className="font-mono text-slate-300">
                    {meta.angleRangeLabel}
                  </span>
                </div>

                <FerruleAimDiagram
                  svb={previewSvb}
                  cutDirection={spec.stage === 1 ? 'straight' : cutSide}
                  cutAngleDeg={spec.sampleDeg}
                  ballColor="#facc15"
                  className="w-[116px] h-[56px] sm:w-[96px] sm:h-[46px] shrink-0 rounded-xl bg-slate-950 border border-slate-700/80"
                />

                <div className="text-xs font-extrabold leading-snug text-slate-100">
                  {previewSvb.compactCue}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
