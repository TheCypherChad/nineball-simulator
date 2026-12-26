import React, { useId } from 'react';
import { SvbShaftAimInfo } from '../aiming/aiming';

interface FerruleAimDiagramProps {
  svb: SvbShaftAimInfo;
  cutDirection: 'straight' | 'left' | 'right';
  cutAngleDeg: number;
  ballColor: string;
  className?: string;
}

/**
 * High-contrast, realistic 3D-shaded sight-picture SVG showing the player's 13 mm McDermott ferrule
 * (and translucent cue ball on >39° thin cuts) aligned against the object ball's contact point
 * or outer edge in true player perspective.
 */
export const FerruleAimDiagram: React.FC<FerruleAimDiagramProps> = ({
  svb,
  cutDirection,
  cutAngleDeg,
  ballColor,
  className,
}) => {
  const uid = useId().replace(/:/g, '');

  // ViewBox: 96 x 46 for generous breathing room & sharp detail at both 74px and 116px+
  const cx = 48;
  const cy = 16.5;
  const R = 12.2;
  const halfFerrule = 3.6; // Crisp ~13 mm ferrule proportion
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
    cueCenterX = cx + cueSideSign * Math.min(2 * R * 0.94, 2 * R * sinCut);
    sightX = cueCenterX - cueSideSign * R;
    accent = '#f472b6';
  }

  // Clamp cueCenterX safely inside viewBox
  const clampedCueX = Math.max(9, Math.min(87, cueCenterX));
  const clampedSightX = Math.max(7, Math.min(89, sightX));
  const activeFerruleX =
    svb.ferruleSide === 'left'
      ? clampedCueX - halfFerrule
      : svb.ferruleSide === 'right'
        ? clampedCueX + halfFerrule
        : clampedCueX;

  const targetY = svb.targetZone === 'contact' ? cy + R * 0.34 : cy;

  const feltId = `felt-${uid}`;
  const ballShadeId = `bshade-${uid}`;
  const ballSpecId = `bspec-${uid}`;
  const shaftGradId = `shaft-${uid}`;
  const ferruleGradId = `ferrule-${uid}`;
  const tipGradId = `tip-${uid}`;
  const cbGradId = `cb-${uid}`;

  return (
    <svg
      viewBox="0 0 96 46"
      className={
        className ??
        'w-[74px] h-[35px] shrink-0 rounded-lg bg-slate-950 border border-slate-700/80'
      }
      aria-label={svb.compactCue}
    >
      <defs>
        {/* Simonis Tournament Blue / Slate Felt Backdrop */}
        <linearGradient id={feltId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#091322" />
          <stop offset="56%" stopColor="#0d2138" />
          <stop offset="100%" stopColor="#0f2c4a" />
        </linearGradient>

        {/* 3D Ball Spherical Shading Overlay (transparent highlight -> deep ambient bottom-right) */}
        <radialGradient id={ballShadeId} cx="34%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
          <stop offset="38%" stopColor="#ffffff" stopOpacity="0.04" />
          <stop offset="76%" stopColor="#020617" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#020617" stopOpacity="0.62" />
        </radialGradient>

        {/* Crisp Specular Gloss Highlight */}
        <radialGradient id={ballSpecId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.82" />
          <stop offset="60%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>

        {/* Cylindrical 3D Hardrock Maple Shaft */}
        <linearGradient id={shaftGradId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#9d7440" />
          <stop offset="30%" stopColor="#e7c68c" />
          <stop offset="55%" stopColor="#f3dab0" />
          <stop offset="82%" stopColor="#cfa466" />
          <stop offset="100%" stopColor="#855e31" />
        </linearGradient>

        {/* Cylindrical 3D Ivory-White Ferrule */}
        <linearGradient id={ferruleGradId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#94a3b8" />
          <stop offset="28%" stopColor="#f1f5f9" />
          <stop offset="52%" stopColor="#ffffff" />
          <stop offset="80%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>

        {/* Layered Leather Tip with Chalked Crown */}
        <linearGradient id={tipGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="32%" stopColor="#7c4a26" />
          <stop offset="100%" stopColor="#45230e" />
        </linearGradient>

        {/* Stage 6 Translucent Cue Ball */}
        <radialGradient id={cbGradId} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="70%" stopColor="#e2e8f0" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#f472b6" stopOpacity="0.22" />
        </radialGradient>
      </defs>

      {/* Simonis Felt Background + Subtle Rail/Cloth Horizon */}
      <rect x="0" y="0" width="96" height="46" rx="7" fill={`url(#${feltId})`} />
      <line
        x1="4"
        y1={cy + R + 0.6}
        x2="92"
        y2={cy + R + 0.6}
        stroke="#1e3a5f"
        strokeWidth="0.7"
        opacity="0.75"
      />

      {/* Soft Contact Shadow beneath Object Ball */}
      <ellipse
        cx={cx + 0.8}
        cy={cy + R + 0.9}
        rx={R * 0.92}
        ry={2.3}
        fill="#020617"
        opacity="0.55"
      />

      {/* 3D Object Ball */}
      <circle cx={cx} cy={cy} r={R} fill={ballColor} />
      <circle
        cx={cx}
        cy={cy}
        r={R}
        fill={`url(#${ballShadeId})`}
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="0.65"
      />
      {/* Glossy Aramith Specular Spot */}
      <ellipse
        cx={cx - 4.1}
        cy={cy - 4.7}
        rx={3.6}
        ry={2.4}
        transform={`rotate(-28 ${cx - 4.1} ${cy - 4.7})`}
        fill={`url(#${ballSpecId})`}
      />

      {/* Outer-Edge Vertical Guide (Stages 3..6) */}
      {svb.stage >= 3 && (
        <line
          x1={edgeX}
          y1={cy - R - 2.2}
          x2={edgeX}
          y2={cy + R + 2.4}
          stroke={svb.stage === 6 ? '#f472b6' : '#fb923c'}
          strokeWidth="0.9"
          strokeDasharray="2.2 1.6"
          opacity="0.75"
        />
      )}

      {/* Cyan Contact Point Indicator on Object Ball */}
      <circle
        cx={cpX}
        cy={cy + R * 0.34}
        r={svb.targetZone === 'contact' ? 2.4 : 1.45}
        fill="#22d3ee"
        stroke="#083344"
        strokeWidth="0.55"
        opacity={svb.targetZone === 'contact' ? 1 : 0.72}
      />

      {/* Stage 6: Translucent Cue Ball Ghost overlapping Object Ball Edge */}
      {svb.stage === 6 && (
        <circle
          cx={clampedCueX}
          cy={cy + 9.5}
          r={R * 0.84}
          fill={`url(#${cbGradId})`}
          stroke="#f472b6"
          strokeWidth="1.15"
        />
      )}

      {/* Glowing Vertical Alignment Sighting Beam (Halo + Sharp Core) */}
      <line
        x1={clampedSightX}
        y1={targetY}
        x2={clampedSightX}
        y2={44}
        stroke={accent}
        strokeWidth="3.8"
        strokeOpacity="0.24"
        strokeLinecap="round"
      />
      <line
        x1={clampedSightX}
        y1={targetY}
        x2={clampedSightX}
        y2={44}
        stroke={accent}
        strokeWidth="1.45"
        strokeLinecap="round"
      />

      {/* Crisp Target Reticle Ring right on the Contact Point or Outer Edge */}
      <circle
        cx={clampedSightX}
        cy={targetY}
        r={3.7}
        fill="none"
        stroke={accent}
        strokeWidth="0.9"
        strokeOpacity="0.75"
      />
      <circle
        cx={clampedSightX}
        cy={targetY}
        r={1.7}
        fill={accent}
        stroke="#020617"
        strokeWidth="0.55"
      />

      {/* 3D McDermott 13 mm Cue Shaft + Ivory Ferrule + Chalked Leather Tip */}
      <g>
        {/* Subtle Cue Drop Shadow */}
        <rect
          x={clampedCueX - halfFerrule + 1.1}
          y={31}
          width={halfFerrule * 2}
          height={15}
          rx="1"
          fill="#020617"
          opacity="0.38"
        />
        {/* Maple Shaft */}
        <rect
          x={clampedCueX - halfFerrule}
          y={37.2}
          width={halfFerrule * 2}
          height={8.8}
          fill={`url(#${shaftGradId})`}
        />
        {/* Ferrule Collar Seam */}
        <line
          x1={clampedCueX - halfFerrule}
          y1={37.2}
          x2={clampedCueX + halfFerrule}
          y2={37.2}
          stroke="#475569"
          strokeWidth="0.5"
        />
        {/* White/Ivory 3D Ferrule */}
        <rect
          x={clampedCueX - halfFerrule}
          y={31.2}
          width={halfFerrule * 2}
          height={6.0}
          fill={`url(#${ferruleGradId})`}
          stroke="#334155"
          strokeWidth="0.35"
        />
        {/* Layered Leather Tip + Blue Chalked Dome */}
        <path
          d={`M ${clampedCueX - halfFerrule} 31.2 Q ${clampedCueX} 27.6 ${clampedCueX + halfFerrule} 31.2 Z`}
          fill={`url(#${tipGradId})`}
        />
        {/* Highlighted Active Ferrule Reference Edge (Left / Center / Right) */}
        {svb.ferruleSide !== 'cueball' && (
          <>
            <line
              x1={activeFerruleX}
              y1={29.2}
              x2={activeFerruleX}
              y2={44.5}
              stroke={accent}
              strokeWidth="2.8"
              strokeOpacity="0.3"
              strokeLinecap="round"
            />
            <line
              x1={activeFerruleX}
              y1={29.2}
              x2={activeFerruleX}
              y2={44.5}
              stroke={accent}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            {/* Tiny alignment tick at the tip/ferrule corner */}
            <circle
              cx={activeFerruleX}
              cy={31.2}
              r={1.35}
              fill="#ffffff"
              stroke={accent}
              strokeWidth="0.85"
            />
          </>
        )}
      </g>
    </svg>
  );
};
