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
  const ox = 260;
  const oy = 76;
  const fanR = 136;
  const sideSign = cutSide === 'left' ? 1 : -1; // +1 => fan opens right, -1 => fan opens left

  const polarPoint = (degFromDown: number, r: number): [number, number] => {
    const rad = (degFromDown * Math.PI) / 180;
    return [ox + sideSign * Math.sin(rad) * r, oy + Math.cos(rad) * r];
  };

  const sectorPath = (startDeg: number, endDeg: number, rOuter: number): string => {
    const [x1, y1] = polarPoint(startDeg, rOuter);
    const [x2, y2] = polarPoint(endDeg, rOuter);
    // Sweep flag depends on sideSign so the arc always bows outward cleanly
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
      className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl bg-slate-950/95 border border-slate-700/80 shadow-2xl p-3.5 sm:p-5 space-y-3.5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-white tracking-tight">
              Shaft Aiming · 6-Stage Map{' '}
              <span className="text-xs font-semibold text-slate-400">
                (13.0 mm Ferrule · 0°–55°)
              </span>
            </h2>
            <p className="text-[11px] text-slate-400">
              Click any angle wedge or stage card to load that exact cut on the table.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCutSide((s) => (s === 'left' ? 'right' : 'left'))}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200 text-xs font-bold transition"
              title="Mirror Left Cut ↔ Right Cut"
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              <span>{cutSide === 'left' ? 'Left Cut' : 'Right Cut'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white transition"
              title="Close Shaft Map (Key M or Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Centerpiece: Interactive 0°–55° Cut-Angle Fan SVG */}
        <div className="rounded-2xl bg-[#091322] border border-slate-800/90 p-2 sm:p-3">
          <svg
            viewBox="0 0 520 228"
            className="w-full h-auto max-h-[250px] select-none"
            role="img"
            aria-label="Shaft Aiming 0 to 55 degree cut angle fan"
          >
            {/* Pocket at top center */}
            <circle cx={ox} cy={18} r={11} fill="#020617" stroke="#334155" strokeWidth="2" />
            <text
              x={ox}
              y={10}
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="8.5"
              fontWeight="700"
            >
              POCKET
            </text>

            {/* Object-Ball-to-Pocket line */}
            <line
              x1={ox}
              y1={oy - 14}
              x2={ox}
              y2={28}
              stroke="#34d399"
              strokeWidth="1.8"
              strokeDasharray="4 3"
            />
            {/* Arrowhead toward pocket */}
            <polygon
              points={`${ox},24 ${ox - 4.5},33 ${ox + 4.5},33`}
              fill="#34d399"
            />

            {/* Straight-in 0° reference axis downward */}
            <line
              x1={ox}
              y1={oy}
              x2={ox}
              y2={oy + fanR + 10}
              stroke="#334155"
              strokeWidth="1"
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
                    strokeWidth={isCurrent ? 2 : 1}
                    opacity={isCurrent ? 1 : 0.92}
                  />
                  <text
                    x={lx}
                    y={ly + 3}
                    textAnchor="middle"
                    fill={isCurrent ? '#ffffff' : spec.textColor}
                    fontSize={spec.stage === 1 ? '9.5' : '11'}
                    fontWeight="800"
                  >
                    S{spec.stage}
                  </text>
                </g>
              );
            })}

            {/* Degree tick labels along the outer arc */}
            {[0, 4, 15, 23, 31, 39, 55].map((deg) => {
              const [tx, ty] = polarPoint(deg, fanR + 13);
              const isMajor = deg === 15 || deg === 39;
              return (
                <text
                  key={deg}
                  x={tx}
                  y={ty + 3}
                  textAnchor="middle"
                  fill={isMajor ? '#f8fafc' : '#94a3b8'}
                  fontSize={isMajor ? '10.5' : '9'}
                  fontWeight={isMajor ? '800' : '600'}
                >
                  {deg}°
                </text>
              );
            })}

            {/* Key Mental Zone Callout Labels on the open opposite side */}
            <g>
              <rect
                x={cutSide === 'left' ? 18 : 340}
                y={64}
                width={162}
                height={118}
                rx={12}
                fill="rgba(15, 23, 42, 0.82)"
                stroke="#1e293b"
                strokeWidth="1"
              />
              <text
                x={cutSide === 'left' ? 30 : 352}
                y={84}
                fill="#e2e8f0"
                fontSize="10"
                fontWeight="800"
              >
                THE 2-ZONE RULE
              </text>

              <circle cx={cutSide === 'left' ? 34 : 356} cy={104} r={4} fill="#22d3ee" />
              <text
                x={cutSide === 'left' ? 44 : 366}
                y={107}
                fill="#a5f3fc"
                fontSize="9.5"
                fontWeight="700"
              >
                0°–15° → Contact Point
              </text>
              <text
                x={cutSide === 'left' ? 44 : 366}
                y={119}
                fill="#94a3b8"
                fontSize="8.5"
              >
                S1 Center · S2 {cutSide === 'left' ? 'Left' : 'Right'} Edge
              </text>

              <circle cx={cutSide === 'left' ? 34 : 356} cy={137} r={4} fill="#fb923c" />
              <text
                x={cutSide === 'left' ? 44 : 366}
                y={140}
                fill="#fed7aa"
                fontSize="9.5"
                fontWeight="700"
              >
                15°–39° → {cutSide === 'left' ? 'Right' : 'Left'} Edge
              </text>
              <text
                x={cutSide === 'left' ? 44 : 366}
                y={152}
                fill="#94a3b8"
                fontSize="8.5"
              >
                S3 {cutSide === 'left' ? 'Right' : 'Left'} · S4 Center · S5{' '}
                {cutSide === 'left' ? 'Left' : 'Right'}
              </text>

              <circle cx={cutSide === 'left' ? 34 : 356} cy={169} r={4} fill="#f472b6" />
              <text
                x={cutSide === 'left' ? 44 : 366}
                y={172}
                fill="#fbcfe8"
                fontSize="9.5"
                fontWeight="700"
              >
                &gt;39° → Cue Ball Edge
              </text>
            </g>

            {/* Live Current-Shot Pointer Ray & Cue Ball */}
            {liveMatchesSide && clampedLiveDeg !== null && (() => {
              const [cx, cy] = polarPoint(clampedLiveDeg, fanR - 14);
              const badgeX = cutSide === 'left' ? ox + 150 : ox - 196;
              return (
                <g>
                  <line
                    x1={ox}
                    y1={oy}
                    x2={cx}
                    y2={cy}
                    stroke="#f8fafc"
                    strokeWidth="2.2"
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={7.5}
                    fill="#f8fafc"
                    stroke="#0f172a"
                    strokeWidth="1.5"
                  />
                  <circle cx={cx} cy={cy} r={1.8} fill="#ef4444" />
                  <rect
                    x={badgeX}
                    y={24}
                    width={92}
                    height={22}
                    rx={11}
                    fill="#0f172a"
                    stroke="#38bdf8"
                    strokeWidth="1.2"
                  />
                  <text
                    x={badgeX + 46}
                    y={38}
                    textAnchor="middle"
                    fill="#7dd3fc"
                    fontSize="9.5"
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
              r={13}
              fill="#facc15"
              stroke="#ffffff"
              strokeWidth="1.4"
            />
            <circle cx={ox - 4} cy={oy - 4} r={3} fill="rgba(255,255,255,0.45)" />
            <text
              x={ox}
              y={oy + 3.5}
              textAnchor="middle"
              fill="#0f172a"
              fontSize="9.5"
              fontWeight="900"
            >
              OB
            </text>
          </svg>
        </div>

        {/* All 6 Visual Ferrule-vs-Ball Stage Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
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
                className={`flex flex-col items-center gap-1.5 p-2 rounded-2xl border text-center transition ${zoneStyles}`}
              >
                <div className="flex items-center justify-between w-full text-[10px] font-bold">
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
                />

                <div className="text-[11px] font-extrabold leading-tight text-slate-100">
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
