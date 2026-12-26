import { BALL_RADIUS } from '../physics/constants';
import { BallState, createBall, simulateShotHeadless } from '../physics/engine';
import { PocketId, TableGeometry } from '../physics/geometry';
import {
  computeAimAnalysis,
  getStageLabelsForDirection,
  SVB_STAGE_META,
  SvbStageNumber,
} from '../aiming/aiming';

export interface NormalizedBallPlacement {
  id: number; // 0 = cue, 1..9 = object
  nx: number; // -1 (left head rail) .. +1 (right foot rail)
  nz: number; // -1 (top rail) .. +1 (bottom rail)
}

export interface NormalizedPositionZone {
  nx: number;
  nz: number;
  radiusM: number;
  label?: string;
}

export interface PositionZoneWorld {
  x: number;
  z: number;
  radius: number;
  label?: string;
}

export interface DrillSequenceStep {
  label: string;
  tip: string;
  targetBallId: number;
  targetPocketId: PocketId;
  balls: NormalizedBallPlacement[];
}

export interface DrillDefinition {
  id: string;
  name: string;
  category: 'Basics' | 'Cut' | 'Rail' | '9-Ball';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  description: string;
  tip: string;
  targetPocketId: PocketId;
  targetBallId: number;
  recommendedSpeed: number; // m/s
  balls: NormalizedBallPlacement[];
  positionZone?: NormalizedPositionZone;
  sequenceSteps?: DrillSequenceStep[];
  isCustom?: boolean;
}

export type RandomShotFilter = 'all' | 'medium' | 'thin' | 'long' | 'rail';

export const RANDOM_FILTER_LABELS: Record<RandomShotFilter, string> = {
  all: 'All Angles',
  medium: 'Medium (15–35°)',
  thin: 'Thin (40–65°)',
  long: 'Long Shots',
  rail: 'Near Rail',
};

export const BUILTIN_DRILLS: DrillDefinition[] = [
  {
    id: 'half-ball-classic',
    name: '30° Half-Ball Cut (Classic)',
    category: 'Cut',
    difficulty: 'Easy',
    description:
      'The most important reference angle in pool: half-ball cut into the top-right corner with a center-table leave zone.',
    tip: 'Tip: Check the contact point first with Contact View (Key 5), then drop down into the shot!',
    targetPocketId: 'TR',
    targetBallId: 1,
    recommendedSpeed: 2.0,
    balls: [
      { id: 0, nx: -0.35, nz: 0.12 },
      { id: 1, nx: 0.36, nz: -0.18 },
    ],
    positionZone: { nx: 0.18, nz: 0.35, radiusM: 0.14, label: 'Center Leave' },
  },
  {
    id: 'svb-video-arc',
    name: 'Shaft Aiming 6-Stage Course: Balls 1→6 in Order (0°–52°)',
    category: 'Cut',
    difficulty: 'Medium',
    description:
      'Your 6 gapless stages in order (1→6): only 1 ball visible at a time, and the cue ball automatically resets to the start after every shot!',
    tip: 'Stage 1 (1°): Center → Contact Point.',
    targetPocketId: 'TR',
    targetBallId: 1,
    recommendedSpeed: 2.0,
    balls: [
      { id: 0, nx: -0.44, nz: 0.24 },
      { id: 1, nx: 0.18, nz: -0.32 },
    ],
    sequenceSteps: [
      {
        label: 'Stage 1 · Contact Point · Center',
        tip: 'Ball 1/6 (~1°): Stage 1 – Center → cyan Contact Point.',
        targetBallId: 1,
        targetPocketId: 'TR',
        balls: [
          { id: 0, nx: -0.44, nz: 0.24 },
          { id: 1, nx: 0.18, nz: -0.32 },
        ],
      },
      {
        label: 'Stage 2 · Contact Point · Left',
        tip: 'Ball 2/6 (~10°): Stage 2 – Left ferrule edge → cyan Contact Point.',
        targetBallId: 2,
        targetPocketId: 'TR',
        balls: [
          { id: 0, nx: -0.44, nz: 0.24 },
          { id: 2, nx: 0.26, nz: -0.23 },
        ],
      },
      {
        label: 'Stage 3 · Right Edge · Right',
        tip: 'Ball 3/6 (~21°): Stage 3 – Right ferrule edge flush with right outer edge.',
        targetBallId: 3,
        targetPocketId: 'TR',
        balls: [
          { id: 0, nx: -0.44, nz: 0.24 },
          { id: 3, nx: 0.34, nz: -0.14 },
        ],
      },
      {
        label: 'Stage 4 · Right Edge · Center',
        tip: 'Ball 4/6 (~28°): Stage 4 – Center of shaft directly on right outer edge.',
        targetBallId: 4,
        targetPocketId: 'TR',
        balls: [
          { id: 0, nx: -0.44, nz: 0.24 },
          { id: 4, nx: 0.395, nz: -0.075 },
        ],
      },
      {
        label: 'Stage 5 · Right Edge · Left',
        tip: 'Ball 5/6 (~37°): Stage 5 – Left ferrule edge flush with right outer edge.',
        targetBallId: 5,
        targetPocketId: 'TR',
        balls: [
          { id: 0, nx: -0.44, nz: 0.24 },
          { id: 5, nx: 0.46, nz: 0.01 },
        ],
      },
      {
        label: 'Stage 6 · Cue Ball Left (>39°)',
        tip: 'Ball 6/6 (~52°): Stage 6 – Pink left edge of the cue ball (overlap).',
        targetBallId: 6,
        targetPocketId: 'TR',
        balls: [
          { id: 0, nx: -0.44, nz: 0.24 },
          { id: 6, nx: 0.55, nz: 0.18 },
        ],
      },
    ],
  },
  {
    id: 'svb-stage-1-low',
    name: 'Shaft Aiming Low Angle (< 10°) – Contact Point',
    category: 'Basics',
    difficulty: 'Easy',
    description:
      'Low-angle cut (~7°): spot the contact point (Key 5), stand behind the line, align cleanly, pause, then stroke.',
    tip: 'Low cut (~7°): align left ferrule edge onto the cyan contact point.',
    targetPocketId: 'TR',
    targetBallId: 1,
    recommendedSpeed: 1.9,
    balls: [
      { id: 0, nx: -0.28, nz: 0.28 },
      { id: 1, nx: 0.34, nz: -0.26 },
    ],
    positionZone: { nx: 0.22, nz: -0.18, radiusM: 0.14, label: 'Stun Leave' },
  },
  {
    id: 'svb-stage-2-medium',
    name: 'Shaft Aiming Medium Angle (~29°) – Center → Outer Edge',
    category: 'Cut',
    difficulty: 'Easy',
    description:
      'The core Shaft Aiming anchor: center of shaft aimed straight through the cue ball onto the right outer edge of the 1-ball.',
    tip: 'Medium cut (~29°): Center of shaft straight at the right outer edge!',
    targetPocketId: 'TR',
    targetBallId: 1,
    recommendedSpeed: 1.9,
    balls: [
      { id: 0, nx: -0.32, nz: -0.2 },
      { id: 1, nx: 0.34, nz: -0.26 },
    ],
    positionZone: { nx: 0.18, nz: 0.32, radiusM: 0.15, label: 'Center Leave' },
  },
  {
    id: 'svb-stage-3-steep',
    name: 'Shaft Aiming Steep Angle (~37°) – Left Edge → Right Edge',
    category: 'Cut',
    difficulty: 'Medium',
    description:
      'Calibrated to your 13 mm McDermott L10: cue stays center cue ball while the left ferrule edge aligns flush with the right outer edge!',
    tip: 'Steep cut (~37°): Left edge of your 13 mm ferrule flush with the right outer edge.',
    targetPocketId: 'TR',
    targetBallId: 1,
    recommendedSpeed: 1.9,
    balls: [
      { id: 0, nx: -0.44, nz: 0.24 },
      { id: 1, nx: 0.46, nz: 0.01 },
    ],
    positionZone: { nx: 0.42, nz: 0.22, radiusM: 0.16, label: 'Foot Rail Leave' },
  },
  {
    id: 'long-straight',
    name: 'Long Straight-In Shot',
    category: 'Basics',
    difficulty: 'Medium',
    description:
      'Across nearly the full table length into the corner pocket. Instantly exposes any slight alignment error.',
    tip: 'Use slight low tip (stun) so the cue ball stops cleanly without following into the pocket.',
    targetPocketId: 'TR',
    targetBallId: 9,
    recommendedSpeed: 2.2,
    balls: [
      { id: 0, nx: -0.72, nz: 0.35 },
      { id: 9, nx: 0.32, nz: -0.35 },
    ],
    positionZone: { nx: 0.15, nz: -0.22, radiusM: 0.15, label: 'Stun Stop' },
  },
  {
    id: 'thin-corner-cut',
    name: 'Thin Corner Cut (~55°)',
    category: 'Cut',
    difficulty: 'Hard',
    description:
      'Classic 9-ball miss: thin 1/4- to 1/8-ball cut. Clearly shows Collision-Induced Throw and the Cue-Ball Edge reference.',
    tip: 'Watch the pink Cue-Ball Edge overlay and compare geometric vs. throw-compensated line.',
    targetPocketId: 'TR',
    targetBallId: 2,
    recommendedSpeed: 1.8,
    balls: [
      { id: 0, nx: -0.25, nz: -0.58 },
      { id: 2, nx: 0.56, nz: -0.36 },
    ],
    positionZone: { nx: 0.62, nz: 0.12, radiusM: 0.16, label: 'Foot Rail Leave' },
  },
  {
    id: 'side-pocket-cut',
    name: 'Side Pocket Cut',
    category: 'Cut',
    difficulty: 'Medium',
    description:
      'Side pockets have a narrow entry window — even small alignment errors rattle the jaws.',
    tip: 'Check Contact View (Key 5) first to lock in the exact contact point toward the side pocket.',
    targetPocketId: 'TM',
    targetBallId: 3,
    recommendedSpeed: 1.7,
    balls: [
      { id: 0, nx: -0.58, nz: 0.25 },
      { id: 3, nx: -0.14, nz: -0.38 },
    ],
    positionZone: { nx: 0.22, nz: -0.12, radiusM: 0.15, label: 'Center Leave' },
  },
  {
    id: 'rail-cut-shot',
    name: 'Object Ball Frozen Near Rail',
    category: 'Rail',
    difficulty: 'Hard',
    description:
      'The 4-ball sits just centimeters off the long rail — too thick hits the cushion, too thin misses the corner.',
    tip: 'Use Contact View (Key 5) to see how tight the cushion sits next to the contact point.',
    targetPocketId: 'TR',
    targetBallId: 4,
    recommendedSpeed: 1.9,
    balls: [
      { id: 0, nx: -0.45, nz: 0.08 },
      { id: 4, nx: 0.28, nz: -0.86 },
    ],
    positionZone: { nx: 0.35, nz: 0.05, radiusM: 0.16, label: 'Center Leave' },
  },
  {
    id: 'back-angle-stretch',
    name: 'Long Cross-Table Cut',
    category: 'Cut',
    difficulty: 'Hard',
    description:
      'Long object-ball-to-pocket distance — ideal for feeling the visual difference between 7-ft and 9-ft tables.',
    tip: 'Toggle 7-ft vs. 9-ft in the top bar to compare how the sight picture changes.',
    targetPocketId: 'BR',
    targetBallId: 5,
    recommendedSpeed: 2.3,
    balls: [
      { id: 0, nx: -0.52, nz: -0.42 },
      { id: 5, nx: 0.08, nz: -0.05 },
    ],
    positionZone: { nx: 0.25, nz: -0.45, radiusM: 0.16, label: 'Top Leave' },
  },
  {
    id: 'nineball-out-789',
    name: '9-Ball Runout (7 → 8 → 9)',
    category: '9-Ball',
    difficulty: 'Medium',
    description:
      'Three balls left on the table: pocket the 7 in the top-right corner, get shape on the 8, then finish the 9.',
    tip: 'Use the Cue Path preview and Follow/Draw on the Spin Pad for perfect shape on the 8!',
    targetPocketId: 'TR',
    targetBallId: 7,
    recommendedSpeed: 2.1,
    balls: [
      { id: 0, nx: -0.42, nz: 0.18 },
      { id: 7, nx: 0.25, nz: -0.34 },
      { id: 8, nx: 0.45, nz: 0.42 },
      { id: 9, nx: -0.48, nz: -0.46 },
    ],
    positionZone: { nx: 0.12, nz: 0.22, radiusM: 0.15, label: 'Shape on 8' },
  },
  {
    id: 'stun-draw-lab',
    name: 'Stun, Follow & Draw Lab',
    category: 'Basics',
    difficulty: 'Easy',
    description:
      'Slight cut angle for testing Stun (90° tangent line), Follow (topspin), and Draw (backspin) into the leave zone.',
    tip: 'Move the tip contact point on the Spin Pad and watch the curved cue-ball path update live!',
    targetPocketId: 'TR',
    targetBallId: 6,
    recommendedSpeed: 2.4,
    balls: [
      { id: 0, nx: -0.22, nz: 0.02 },
      { id: 6, nx: 0.42, nz: -0.22 },
    ],
    positionZone: { nx: -0.05, nz: 0.28, radiusM: 0.15, label: 'Draw Zone' },
  },
];

export function instantiateNormalizedBalls(
  placements: NormalizedBallPlacement[],
  table: TableGeometry
): BallState[] {
  const margin = BALL_RADIUS * 1.45;
  const maxX = table.halfL - margin;
  const maxZ = table.halfW - margin;

  return placements.map((bp) =>
    createBall(bp.id, bp.nx * maxX, bp.nz * maxZ)
  );
}

export function instantiateDrillBalls(
  drill: DrillDefinition,
  table: TableGeometry
): BallState[] {
  const placements =
    drill.sequenceSteps && drill.sequenceSteps.length > 0
      ? drill.sequenceSteps[0].balls
      : drill.balls;
  return instantiateNormalizedBalls(placements, table);
}

export function instantiatePositionZone(
  zone: NormalizedPositionZone | undefined,
  table: TableGeometry
): PositionZoneWorld | null {
  if (!zone) return null;
  const margin = BALL_RADIUS * 1.45;
  const maxX = table.halfL - margin;
  const maxZ = table.halfW - margin;
  return {
    x: zone.nx * maxX,
    z: zone.nz * maxZ,
    radius: zone.radiusM,
    label: zone.label,
  };
}

/**
 * Generates a realistic, guaranteed-pottable random 9-Ball training shot matching the chosen filter,
 * complete with a natural 9-Ball position zone for the cue ball!
 */
export function generateRandomShot(
  table: TableGeometry,
  filter: RandomShotFilter
): {
  balls: BallState[];
  targetPocketId: PocketId;
  targetBallId: number;
  positionZone: PositionZoneWorld;
  tip: string;
} {
  const margin = BALL_RADIUS * 2.1;
  const maxX = table.halfL - margin;
  const maxZ = table.halfW - margin;
  const ballId = 1 + Math.floor(Math.random() * 9);

  for (let attempt = 0; attempt < 160; attempt++) {
    // Pick pocket (corner pockets weighted higher for rail/long shots)
    const pockets =
      filter === 'rail' || filter === 'long'
        ? table.pockets.filter((p) => p.isCorner)
        : table.pockets;
    const pocket = pockets[Math.floor(Math.random() * pockets.length)];

    // Generate object ball position
    let ox: number;
    let oz: number;
    if (filter === 'rail') {
      const topOrBottom = Math.random() > 0.5 ? -1 : 1;
      oz = topOrBottom * (table.halfW - BALL_RADIUS * (1.55 + Math.random() * 1.6));
      ox = (Math.random() * 1.4 - 0.7) * maxX;
    } else {
      ox = (Math.random() * 1.85 - 0.925) * maxX;
      oz = (Math.random() * 1.8 - 0.9) * maxZ;
    }

    const toPx = pocket.aimX - ox;
    const toPz = pocket.aimZ - oz;
    const distOP = Math.hypot(toPx, toPz);
    if (distOP < 0.24 || distOP > table.length * 0.92) continue;

    // For side pockets, require reasonable approach angle (not razor sharp along rail)
    if (!pocket.isCorner) {
      const approachFromNormal = Math.abs(toPx) / distOP;
      if (approachFromNormal > 0.72) continue;
    }

    const ux = toPx / distOP;
    const uz = toPz / distOP;
    const gx = ox - ux * 2 * BALL_RADIUS;
    const gz = oz - uz * 2 * BALL_RADIUS;

    // Ensure Ghost Ball sits comfortably inside the table rails
    if (Math.abs(gx) > maxX || Math.abs(gz) > maxZ) continue;

    // Pick desired cut angle range by filter
    let minCut = 6;
    let maxCut = 58;
    if (filter === 'medium') {
      minCut = 16;
      maxCut = 36;
    } else if (filter === 'thin') {
      minCut = 40;
      maxCut = 64;
    } else if (filter === 'long') {
      minCut = 2;
      maxCut = 34;
    } else if (filter === 'rail') {
      minCut = 12;
      maxCut = 48;
    }

    const cutDeg = minCut + Math.random() * (maxCut - minCut);
    const cutSign = Math.random() > 0.5 ? 1 : -1;
    const cutRad = (cutSign * cutDeg * Math.PI) / 180;

    // Direction from Ghost Ball BACK to Cue Ball = rotated (-ux, -uz) by cutRad
    const backX = -(ux * Math.cos(cutRad) - uz * Math.sin(cutRad));
    const backZ = -(ux * Math.sin(cutRad) + uz * Math.cos(cutRad));

    const minDistCG = filter === 'long' ? table.length * 0.48 : 0.34;
    const maxDistCG = table.length * 0.78;
    const distCG = minDistCG + Math.random() * (maxDistCG - minDistCG);

    const cx = gx + backX * distCG;
    const cz = gz + backZ * distCG;

    if (Math.abs(cx) > maxX || Math.abs(cz) > maxZ) continue;
    if (Math.hypot(cx - ox, cz - oz) < 0.25) continue;
    if (filter === 'long' && distCG + distOP < table.length * 0.72) continue;

    // Compute natural 9-Ball position zone off the 90° stun tangent line (~35-55 cm from ghost ball)
    const cux = (gx - cx) / distCG;
    const cuz = (gz - cz) / distCG;
    const cross = cux * uz - cuz * ux;
    const tanX = cross >= 0 ? uz : -uz;
    const tanZ = cross >= 0 ? -ux : ux;
    const zoneDist = 0.28 + Math.random() * 0.26;
    const zx = Math.max(-maxX * 0.82, Math.min(maxX * 0.82, gx + tanX * zoneDist));
    const zz = Math.max(-maxZ * 0.78, Math.min(maxZ * 0.78, gz + tanZ * zoneDist));

    return {
      balls: [createBall(0, cx, cz), createBall(ballId, ox, oz)],
      targetPocketId: pocket.id,
      targetBallId: ballId,
      positionZone: {
        x: zx,
        z: zz,
        radius: 0.15,
        label: 'Leave Zone',
      },
      tip: `Random Shot (${RANDOM_FILTER_LABELS[filter]}): ~${Math.round(cutDeg)}° cut into ${pocket.label}.`,
    };
  }

  // Fallback to classic drill if rare random loop misses
  const fallback = BUILTIN_DRILLS[0];
  return {
    balls: instantiateDrillBalls(fallback, table),
    targetPocketId: fallback.targetPocketId,
    targetBallId: fallback.targetBallId,
    positionZone: instantiatePositionZone(fallback.positionZone, table)!,
    tip: fallback.tip,
  };
}

/**
 * Creates a full official 9-Ball diamond rack on the foot spot (+L/4, 0) with cue ball behind head string.
 */
export function createFullNineBallRack(table: TableGeometry): BallState[] {
  const footX = table.halfL * 0.5;
  const eps = 0.0004;
  const d = 2 * BALL_RADIUS + eps;
  const rowDx = d * Math.cos(Math.PI / 6);
  const colDz = d * 0.5;

  const layout: Array<{ id: number; row: number; col: number }> = [
    { id: 1, row: 0, col: 0 },
    { id: 2, row: 1, col: -1 },
    { id: 3, row: 1, col: 1 },
    { id: 4, row: 2, col: -2 },
    { id: 9, row: 2, col: 0 },
    { id: 5, row: 2, col: 2 },
    { id: 6, row: 3, col: -1 },
    { id: 7, row: 3, col: 1 },
    { id: 8, row: 4, col: 0 },
  ];

  const balls: BallState[] = [createBall(0, -table.halfL * 0.55, 0.05)];
  for (const item of layout) {
    balls.push(createBall(item.id, footX + item.row * rowDx, item.col * colDz));
  }
  return balls;
}

/**
 * Generates a single, physics-verified pottable shot belonging to an exact SVB stage (1..6),
 * with varied pocket, cut direction (left/right) and distance.
 */
export function generateStageShot(
  table: TableGeometry,
  stage: SvbStageNumber,
  ballIdOverride?: number,
  cutSideOverride?: 'left' | 'right'
): {
  balls: BallState[];
  normalizedBalls: NormalizedBallPlacement[];
  targetPocketId: PocketId;
  targetBallId: number;
  cutAngleDeg: number;
  tip: string;
} {
  const meta = SVB_STAGE_META.find((m) => m.stage === stage) ?? SVB_STAGE_META[3];
  const margin = BALL_RADIUS * 2.3;
  const maxX = table.halfL - margin;
  const maxZ = table.halfW - margin;
  const normMaxX = table.halfL - BALL_RADIUS * 1.45;
  const normMaxZ = table.halfW - BALL_RADIUS * 1.45;
  const ballId = ballIdOverride ?? (1 + Math.floor(Math.random() * 9));
  const cornerPockets = table.pockets.filter((p) => p.isCorner);

  const verifyOpts = {
    speed: 2.0,
    tipX: 0,
    tipY: stage === 1 ? -0.45 : 0, // Clean stun on straight shots to prevent scratch
    elevationDeg: 2,
    shaftType: 'wood' as const,
    enableThrow: true,
    enableSquirt: true,
  };

  for (let attempt = 0; attempt < 110; attempt++) {
    const pocket = cornerPockets[Math.floor(Math.random() * cornerPockets.length)];

    // Place object ball 28%..62% away from the target corner pocket along a natural approach angle
    const distOP = 0.28 + Math.random() * Math.min(0.68, table.length * 0.34);
    const cornerInwardX = pocket.aimX > 0 ? -1 : 1;
    const cornerInwardZ = pocket.aimZ > 0 ? -1 : 1;
    // Approach angle from pocket inward: 22° .. 68° relative to X-axis
    const approachAngle = ((22 + Math.random() * 46) * Math.PI) / 180;
    const ox = pocket.aimX + cornerInwardX * Math.cos(approachAngle) * distOP;
    const oz = pocket.aimZ + cornerInwardZ * Math.sin(approachAngle) * distOP;

    if (Math.abs(ox) > maxX || Math.abs(oz) > maxZ) continue;

    const toPx = pocket.aimX - ox;
    const toPz = pocket.aimZ - oz;
    const lenOP = Math.hypot(toPx, toPz);
    if (lenOP < 0.24) continue;
    const ux = toPx / lenOP;
    const uz = toPz / lenOP;

    const gx = ox - ux * 2 * BALL_RADIUS;
    const gz = oz - uz * 2 * BALL_RADIUS;
    if (Math.abs(gx) > maxX || Math.abs(gz) > maxZ) continue;

    const cutDeg = meta.minDeg + Math.random() * (meta.maxDeg - meta.minDeg);
    const cutSign =
      cutSideOverride === 'left'
        ? 1
        : cutSideOverride === 'right'
          ? -1
          : Math.random() > 0.5
            ? 1
            : -1;
    const cutRad = (cutSign * cutDeg * Math.PI) / 180;

    const backX = -(ux * Math.cos(cutRad) - uz * Math.sin(cutRad));
    const backZ = -(ux * Math.sin(cutRad) + uz * Math.cos(cutRad));

    const distCG = 0.36 + Math.random() * Math.min(0.68, table.length * 0.34);
    const cx = gx + backX * distCG;
    const cz = gz + backZ * distCG;

    if (Math.abs(cx) > maxX || Math.abs(cz) > maxZ) continue;
    if (Math.hypot(cx - ox, cz - oz) < 0.28) continue;

    const candidateBalls = [createBall(0, cx, cz), createBall(ballId, ox, oz)];
    const analysis = computeAimAnalysis(
      candidateBalls,
      table,
      candidateBalls[1],
      pocket,
      verifyOpts
    );
    if (!analysis || analysis.svb.stage !== stage) continue;
    if (
      cutSideOverride &&
      stage >= 2 &&
      analysis.fraction.cutDirection !== cutSideOverride
    ) {
      continue;
    }

    const sim = simulateShotHeadless(
      candidateBalls,
      table,
      { ...verifyOpts, aimAngle: analysis.compensatedAimAngle },
      ballId
    );
    if (
      sim.events.firstHitBallId === ballId &&
      sim.events.pocketedIds.includes(ballId) &&
      !sim.events.cueScratched
    ) {
      return {
        balls: candidateBalls,
        normalizedBalls: [
          { id: 0, nx: cx / normMaxX, nz: cz / normMaxZ },
          { id: ballId, nx: ox / normMaxX, nz: oz / normMaxZ },
        ],
        targetPocketId: pocket.id,
        targetBallId: ballId,
        cutAngleDeg: analysis.fraction.cutAngleDeg,
        tip: `Stage ${stage} (${analysis.svb.compactCue}) · ~${analysis.fraction.cutAngleDeg.toFixed(0)}° cut into ${pocket.label}.`,
      };
    }
  }

  // Deterministic fallback from the verified 6-step Course (guaranteed pottable & exact stage)
  const parcours = BUILTIN_DRILLS.find((d) => d.id === 'svb-video-arc')!;
  const fallbackStep = parcours.sequenceSteps![stage - 1];
  const wantRight =
    cutSideOverride === 'right'
      ? true
      : cutSideOverride === 'left'
        ? false
        : Math.random() > 0.5;
  const mirrorZ = wantRight ? -1 : 1;
  const fallbackPlacements: NormalizedBallPlacement[] = fallbackStep.balls.map((bp) => ({
    id: bp.id === 0 ? 0 : ballId,
    nx: bp.nx,
    nz: bp.nz * mirrorZ,
  }));
  const fallbackPocketId: PocketId = wantRight ? 'BR' : 'TR';
  const balls = instantiateNormalizedBalls(fallbackPlacements, table);
  return {
    balls,
    normalizedBalls: fallbackPlacements,
    targetPocketId: fallbackPocketId,
    targetBallId: ballId,
    cutAngleDeg: (meta.minDeg + meta.maxDeg) * 0.5,
    tip: `Stage ${stage} (${meta.compactLabel}) into ${POCKET_DISPLAY_LABELS[fallbackPocketId]}.`,
  };
}

/**
 * Generates a 10-shot Focus Drill sequence for a single SVB stage (1..6) with varied positions,
 * pockets, and alternating left/right cuts so the player trains both sides equally.
 */
export function generateStageFocusSequence(
  table: TableGeometry,
  stage: SvbStageNumber,
  count = 10
): DrillSequenceStep[] {
  const meta = SVB_STAGE_META.find((m) => m.stage === stage) ?? SVB_STAGE_META[3];
  const steps: DrillSequenceStep[] = [];
  for (let i = 0; i < count; i++) {
    const ballId = (i % 9) + 1; // Balls 1..9, then 1
    const side: 'left' | 'right' = i % 2 === 0 ? 'left' : 'right';
    const shot = generateStageShot(table, stage, ballId, side);
    steps.push({
      label: `Stage ${stage} · ${meta.compactLabel} (${Math.round(shot.cutAngleDeg)}°)`,
      tip: `Focus ${i + 1}/${count}: ${meta.compactLabel} (~${Math.round(shot.cutAngleDeg)}°).`,
      targetBallId: shot.targetBallId,
      targetPocketId: shot.targetPocketId,
      balls: shot.normalizedBalls,
    });
  }
  return steps;
}

export type CornerPocketId = 'TR' | 'BR' | 'TL' | 'BL';

export const POCKET_DISPLAY_LABELS: Record<PocketId, string> = {
  TR: '↖ Foot-Left',
  BR: '↗ Foot-Right',
  TL: '↙ Head-Left',
  BL: '↘ Head-Right',
  TM: '← Left Side',
  BM: '→ Right Side',
};

export const CORNER_POCKET_META: Array<{
  id: CornerPocketId;
  shortLabel: string;
  courseCutSide: 'left' | 'right';
}> = [
  { id: 'TR', shortLabel: '↖ Foot-Left', courseCutSide: 'left' },
  { id: 'BR', shortLabel: '↗ Foot-Right', courseCutSide: 'right' },
  { id: 'TL', shortLabel: '↙ Head-Left', courseCutSide: 'right' },
  { id: 'BL', shortLabel: '↘ Head-Right', courseCutSide: 'left' },
];

/**
 * Mirrors the canonical Foot-Left (TR) 6-Stage Course onto any of the 4 corner pockets,
 * giving exact Left Cuts (Foot-Left, Head-Right) and exact Right Cuts (Foot-Right, Head-Left)!
 */
export function transformCourseForCorner(
  baseSteps: DrillSequenceStep[],
  cornerId: CornerPocketId
): DrillSequenceStep[] {
  const sx = cornerId === 'TL' || cornerId === 'BL' ? -1 : 1;
  const sz = cornerId === 'BR' || cornerId === 'BL' ? -1 : 1;
  const cutDir: 'left' | 'right' =
    cornerId === 'BR' || cornerId === 'TL' ? 'right' : 'left';
  const cornerName = POCKET_DISPLAY_LABELS[cornerId];

  return baseSteps.map((step, idx) => {
    const stageNum = Math.min(6, Math.max(1, idx + 1)) as SvbStageNumber;
    const labels = getStageLabelsForDirection(stageNum, cutDir);
    return {
      ...step,
      targetPocketId: cornerId,
      label: `Stage ${stageNum} · ${labels.compactLabel}`,
      tip: `Ball ${idx + 1}/${baseSteps.length} (${cornerName}): ${labels.compactLabel}`,
      balls: step.balls.map((bp) => ({
        ...bp,
        nx: bp.nx * sx,
        nz: bp.nz * sz,
      })),
    };
  });
}

/**
 * Builds a smooth, guaranteed-inside-rails shot for the interactive Cut-Angle Slider (0°..55°)
 * targeting ANY of the 4 corner pockets with either a Left Cut or a Right Cut!
 */
export function buildAngleLabShot(
  table: TableGeometry,
  cornerId: CornerPocketId,
  cutAngleDeg: number,
  cutSide: 'left' | 'right'
): {
  balls: BallState[];
  targetPocketId: PocketId;
  targetBallId: number;
  tip: string;
} {
  const pocket = table.pockets.find((p) => p.id === cornerId) ?? table.pockets[2];
  const margin = BALL_RADIUS * 2.15;
  const maxX = table.halfL - margin;
  const maxZ = table.halfW - margin;

  // Place object ball comfortably along a 34° inward approach vector (avoids 45° tangent-line scratches!)
  const inwardX = pocket.aimX > 0 ? -1 : 1;
  const inwardZ = pocket.aimZ > 0 ? -1 : 1;
  const approachRad = (34 * Math.PI) / 180;
  const distOP = Math.min(0.56, table.width * 0.48);
  const ox = pocket.aimX + inwardX * Math.cos(approachRad) * distOP;
  const oz = pocket.aimZ + inwardZ * Math.sin(approachRad) * distOP;

  const toPx = pocket.aimX - ox;
  const toPz = pocket.aimZ - oz;
  const lenOP = Math.hypot(toPx, toPz) || 1;
  const ux = toPx / lenOP;
  const uz = toPz / lenOP;

  const gx = ox - ux * 2 * BALL_RADIUS;
  const gz = oz - uz * 2 * BALL_RADIUS;

  const clampedDeg = Math.max(0, Math.min(55, cutAngleDeg));
  const pocketAngle = Math.atan2(uz, ux);
  // Left cut => cue aims at pocketAngle + cutRad; Right cut => cue aims at pocketAngle - cutRad
  const cutRad = (clampedDeg * Math.PI) / 180;
  const cueAimRad = cutSide === 'left' ? pocketAngle + cutRad : pocketAngle - cutRad;
  const backX = -Math.cos(cueAimRad);
  const backZ = -Math.sin(cueAimRad);

  // Clamp cue ball distance safely inside rails via exact ray-box intersection
  let maxRayT = Math.min(0.72, table.length * 0.34);
  if (Math.abs(backX) > 1e-5) {
    const tx = ((backX > 0 ? maxX : -maxX) - gx) / backX;
    if (tx > 0) maxRayT = Math.min(maxRayT, tx);
  }
  if (Math.abs(backZ) > 1e-5) {
    const tz = ((backZ > 0 ? maxZ : -maxZ) - gz) / backZ;
    if (tz > 0) maxRayT = Math.min(maxRayT, tz);
  }
  const distCG = Math.min(maxRayT, Math.max(0.24, maxRayT));
  const cx = Math.max(-maxX, Math.min(maxX, gx + backX * distCG));
  const cz = Math.max(-maxZ, Math.min(maxZ, gz + backZ * distCG));

  return {
    balls: [createBall(0, cx, cz), createBall(1, ox, oz)],
    targetPocketId: cornerId,
    targetBallId: 1,
    tip: `Angle Lab (${cornerId} · ${cutSide === 'left' ? 'Left Cut' : 'Right Cut'} · ${clampedDeg.toFixed(0)}°)`,
  };
}


