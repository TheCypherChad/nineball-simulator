import React from 'react';
import { SvbShaftAimInfo } from '../aiming/aiming';

interface FerruleAimDiagramProps {
  svb: SvbShaftAimInfo;
  cutDirection: 'straight' | 'left' | 'right';
  cutAngleDeg: number;
  ballColor: string;
  className?: string;
}

/**
 * Crisp, live mini sight-picture SVG showing the player's 13 mm ferrule (and cue ball on >39° thin cuts)
 * aligned directly against the object ball's contact point or outer edge in true player perspective.
 */
export const FerruleAimDiagram: React.FC<FerruleAimDiagramProps> = ({
  svb,
  cutDirection,
  cutAngleDeg,
  ballColor,
  className,
}) => {
  // ViewBox: 84 x 40, Object Ball centered at (42, 15) with R = 11.5
  const cx = 42;
  const cy = 15;
  const R = 11.5;
  const halfFerrule = 3.3; // Cleanly visible ~13 mm ferrule scale
  const cueSideSign = cutDirection === 'right' ? -1 : 1; // +1 = aim right of OB (left cut), -1 = aim left (right cut)
  const sinCut = Math.sin((Math.min(72, cutAngleDeg) * Math.PI) / 180);

  // Contact point on object ball surface (projected horizontally)
  const cpX =
    cutDirection === 'straight' ? cx : cx + cueSideSign * R * sinCut;

  // Outer edge of object ball on the aiming side
  const edgeX = cx + cueSideSign * R;

  // Compute exact visual cue-center X and sighting-line X for each of the 6 stages
  let cueCenterX = cx;
  let sightX = cx;
  let accent = '#22d3ee'; // Cyan = Contact Point

  if (svb.stage === 1) {
    cueCenterX = cpX;
    sightX = cpX;
    accent = '#22d3ee';
  } else if (svb.stage === 2) {
    // Inside ferrule edge aligns onto Contact Point
    cueCenterX = cpX + cueSideSign * halfFerrule;
    sightX = cpX;
    accent = '#22d3ee';
  } else if (svb.stage === 3) {
    // Outside ferrule edge aligns flush with Outer Edge
    cueCenterX = edgeX - cueSideSign * halfFerrule;
    sightX = edgeX;
    accent = '#fb923c';
  } else if (svb.stage === 4) {
    // Center of ferrule aligns directly on Outer Edge
    cueCenterX = edgeX;
    sightX = edgeX;
    accent = '#fb923c';
  } else if (svb.stage === 5) {
    // Inside ferrule edge aligns flush with Outer Edge
    cueCenterX = edgeX + cueSideSign * halfFerrule;
    sightX = edgeX;
    accent = '#fb923c';
  } else {
    // Stage 6 (>39°): Inside edge of Cue Ball overlaps Outer Edge
    cueCenterX = cx + cueSideSign * Math.min(2 * R * 0.96, 2 * R * sinCut);
    sightX = cueCenterX - cueSideSign * R;
    accent = '#f472b6';
  }

  // Clamp cueCenterX safely inside viewBox
  const clampedCueX = Math.max(8, Math.min(76, cueCenterX));
  const clampedSightX = Math.max(6, Math.min(78, sightX));

  return (
    <svg
      viewBox="0 0 84 40"
      className={
        className ??
        'w-[74px] h-[35px] shrink-0 rounded-lg bg-slate-900/95 border border-slate-700/80'
      }
      aria-label={svb.compactCue}
    >
      {/* Subtle table cloth horizon */}
      <rect x="0" y="0" width="84" height="40" rx="6" fill="#0b1524" />
      <line
        x1="4"
        y1={cy + R}
        x2="80"
        y2={cy + R}
        stroke="#1e293b"
        strokeWidth="0.7"
      />

      {/* Object Ball */}
      <circle
        cx={cx}
        cy={cy}
        r={R}
        fill={ballColor}
        stroke="rgba(255,255,255,0.4)"
        strokeWidth="0.9"
      />
      {/* Subtle specular highlight on Object Ball */}
      <circle cx={cx - 3.6} cy={cy - 4.2} r={2.4} fill="rgba(255,255,255,0.35)" />

      {/* Outer-edge guide tick (Stages 3..6) */}
      {svb.stage >= 3 && (
        <line
          x1={edgeX}
          y1={cy - R - 2}
          x2={edgeX}
          y2={cy + R + 2}
          stroke={svb.stage === 6 ? '#f472b6' : '#fb923c'}
          strokeWidth="0.9"
          strokeDasharray="2 1.5"
          opacity="0.7"
        />
      )}

      {/* Cyan Contact Point dot on Object Ball */}
      <circle
        cx={cpX}
        cy={cy + R * 0.35}
        r={svb.targetZone === 'contact' ? 2.3 : 1.5}
        fill="#22d3ee"
        stroke="#083344"
        strokeWidth="0.6"
        opacity={svb.targetZone === 'contact' ? 1 : 0.75}
      />

      {/* Stage 6: Translucent Cue Ball ghost overlapping object ball edge */}
      {svb.stage === 6 && (
        <circle
          cx={clampedCueX}
          cy={cy + 9}
          r={R * 0.85}
          fill="rgba(248,250,252,0.18)"
          stroke="#f472b6"
          strokeWidth="1.1"
        />
      )}

      {/* Glowing vertical alignment sighting line (Ferrule / Cue-Ball Edge -> Ball) */}
      <line
        x1={clampedSightX}
        y1={cy - 1}
        x2={clampedSightX}
        y2={38}
        stroke={accent}
        strokeWidth="1.5"
      />
      {/* Target anchor dot right on the alignment point */}
      <circle
        cx={clampedSightX}
        cy={svb.targetZone === 'contact' ? cy + R * 0.35 : cy}
        r={2.1}
        fill={accent}
        stroke="#0f172a"
        strokeWidth="0.6"
      />

      {/* McDermott 13 mm Cue Shaft + White Ferrule + Leather Tip (foreground) */}
      <g>
        {/* Maple shaft base */}
        <rect
          x={clampedCueX - halfFerrule}
          y={33}
          width={halfFerrule * 2}
          height={7}
          fill="#d9b77c"
        />
        {/* White ferrule */}
        <rect
          x={clampedCueX - halfFerrule}
          y={27.5}
          width={halfFerrule * 2}
          height={5.8}
          fill="#f8fafc"
          stroke="#334155"
          strokeWidth="0.45"
        />
        {/* Medium leather tip */}
        <path
          d={`M ${clampedCueX - halfFerrule} 27.5 Q ${clampedCueX} 24.4 ${clampedCueX + halfFerrule} 27.5 Z`}
          fill="#7c4a26"
        />
        {/* Highlight active ferrule edge (Left / Center / Right) */}
        {svb.ferruleSide !== 'cueball' && (
          <line
            x1={
              svb.ferruleSide === 'left'
                ? clampedCueX - halfFerrule
                : svb.ferruleSide === 'right'
                  ? clampedCueX + halfFerrule
                  : clampedCueX
            }
            y1={25.5}
            x2={
              svb.ferruleSide === 'left'
                ? clampedCueX - halfFerrule
                : svb.ferruleSide === 'right'
                  ? clampedCueX + halfFerrule
                  : clampedCueX
            }
            y2={38.5}
            stroke={accent}
            strokeWidth="1.6"
          />
        )}
      </g>
    </svg>
  );
};
