import { BALL_RADIUS, SHAFT_SPECS } from '../physics/constants';
import {
  BallState,
  ShotInput,
  simulateShotHeadless,
} from '../physics/engine';
import { PocketGeometry, PocketId, TableGeometry } from '../physics/geometry';

export interface FractionalAimInfo {
  label: string; // e.g., "Voll", "3/4 Ball", "1/2 Ball", "1/4 Ball", "1/8 Ball", "Dünn"
  overlapPercent: number; // 0 .. 100
  cutAngleDeg: number; // 0 .. 90
  cutDirection: 'straight' | 'left' | 'right'; // Direction object ball cuts relative to cue line
}

export type SvbReferenceEdge =
  | 'center'
  | 'shaft-left'
  | 'shaft-right'
  | 'cueball-left'
  | 'cueball-right';

export type SvbStageNumber = 1 | 2 | 3 | 4 | 5 | 6;
export type SvbTargetZone = 'contact' | 'outer-edge' | 'cueball';
export type SvbCuePosition = 'outside' | 'center' | 'inside' | 'cueball';
export type SvbFerruleSide = 'left' | 'center' | 'right' | 'cueball';

export interface SvbStageMeta {
  stage: SvbStageNumber;
  targetZone: SvbTargetZone;
  targetLabel: string;
  cuePosition: SvbCuePosition;
  cuePositionLabel: string;
  compactLabel: string;
  angleRangeLabel: string;
  minDeg: number;
  maxDeg: number;
}

export const SVB_STAGE_META: SvbStageMeta[] = [
  {
    stage: 1,
    targetZone: 'contact',
    targetLabel: 'Contact Point',
    cuePosition: 'center',
    cuePositionLabel: 'Center',
    compactLabel: 'Contact Point · Center',
    angleRangeLabel: '< 4°',
    minDeg: 0.5,
    maxDeg: 3.3,
  },
  {
    stage: 2,
    targetZone: 'contact',
    targetLabel: 'Contact Point',
    cuePosition: 'inside',
    cuePositionLabel: 'Inside',
    compactLabel: 'Contact Point · Inside',
    angleRangeLabel: '4–15°',
    minDeg: 5.5,
    maxDeg: 13.5,
  },
  {
    stage: 3,
    targetZone: 'outer-edge',
    targetLabel: 'Outer Edge',
    cuePosition: 'outside',
    cuePositionLabel: 'Outside',
    compactLabel: 'Outer Edge · Outside',
    angleRangeLabel: '15–23°',
    minDeg: 16.5,
    maxDeg: 21.8,
  },
  {
    stage: 4,
    targetZone: 'outer-edge',
    targetLabel: 'Outer Edge',
    cuePosition: 'center',
    cuePositionLabel: 'Center',
    compactLabel: 'Outer Edge · Center',
    angleRangeLabel: '23–31°',
    minDeg: 24.2,
    maxDeg: 29.8,
  },
  {
    stage: 5,
    targetZone: 'outer-edge',
    targetLabel: 'Outer Edge',
    cuePosition: 'inside',
    cuePositionLabel: 'Inside',
    compactLabel: 'Outer Edge · Inside',
    angleRangeLabel: '31–39°',
    minDeg: 32.2,
    maxDeg: 37.8,
  },
  {
    stage: 6,
    targetZone: 'cueball',
    targetLabel: 'Cue Ball Edge',
    cuePosition: 'cueball',
    cuePositionLabel: 'Thin',
    compactLabel: 'Cue Ball Edge',
    angleRangeLabel: '> 39°',
    minDeg: 41.5,
    maxDeg: 56.0,
  },
];

/**
 * Returns intuitive player-perspective labels ("Left | Center | Right" + "Right/Left Edge")
 * for a given SVB stage and cut direction.
 */
export function getStageLabelsForDirection(
  stage: SvbStageNumber,
  cutDirection: 'straight' | 'left' | 'right'
): {
  targetLabel: string;
  ferruleLabel: string;
  compactLabel: string;
} {
  // For straight shots, default side-cut options to left-cut perspective so all 6 quiz buttons stay concrete
  const isRightCut = cutDirection === 'right';
  const insideSide = isRightCut ? 'Right' : 'Left';
  const outsideSide = isRightCut ? 'Left' : 'Right';
  const edgeLabel = isRightCut ? 'Left Edge' : 'Right Edge';

  switch (stage) {
    case 1:
      return {
        targetLabel: 'Contact Point',
        ferruleLabel: 'Center',
        compactLabel: 'Center → Contact Point',
      };
    case 2:
      return {
        targetLabel: 'Contact Point',
        ferruleLabel: insideSide,
        compactLabel: `${insideSide} → Contact Point`,
      };
    case 3:
      return {
        targetLabel: edgeLabel,
        ferruleLabel: outsideSide,
        compactLabel: `${outsideSide} → ${edgeLabel}`,
      };
    case 4:
      return {
        targetLabel: edgeLabel,
        ferruleLabel: 'Center',
        compactLabel: `Center → ${edgeLabel}`,
      };
    case 5:
      return {
        targetLabel: edgeLabel,
        ferruleLabel: insideSide,
        compactLabel: `${insideSide} → ${edgeLabel}`,
      };
    case 6:
      return {
        targetLabel: `Cue Ball ${insideSide}`,
        ferruleLabel: 'Thin',
        compactLabel: `Cue Ball ${insideSide}`,
      };
  }
}

export interface SvbShaftAimInfo {
  /** 1..6 SVB stage index */
  stage: SvbStageNumber;
  /** 2-Ziele target zone on object ball (or cueball edge for thin cuts) */
  targetZone: SvbTargetZone;
  /** Short German target zone name ("Kontaktpunkt", "Rechte Kante", "Linke Kante", "Weiße Links/Rechts") */
  targetLabel: string;
  /** Queue reference position ("outside" | "center" | "inside" | "cueball") */
  cuePosition: SvbCuePosition;
  /** Player-perspective ferrule side as seen down the cue ("left" | "center" | "right" | "cueball") */
  ferruleSide: SvbFerruleSide;
  /** Short German ferrule label ("Links", "Mitte", "Rechts", or overlap %) */
  cuePositionLabel: string;
  /** Ultra-compact 2-part HUD badge in player perspective (e.g. "Rechte Kante · Links") */
  compactCue: string;
  /** Which physical edge on the cue/cue-ball to sight along (switches from shaft edge to cue-ball edge on thin cuts > ~38°!) */
  referenceEdge: SvbReferenceEdge;
  /** Lateral offset (meters) of that reference edge from cue center (+ = right, - = left) */
  referenceOffsetM: number;
  /** Whether we've "run out of room on the shaft" and switched to Edge of Cue Ball (Video 2) */
  usesCueBallEdge: boolean;
  /** Short clear German instruction for the HUD (e.g. "Stufe 4: Center → rechte Außenkante") */
  shortCue: string;
  /** Detailed explanation of the exact physical alignment on the object ball */
  detail: string;
  /** Exact 3D anchor point on the object ball where the reference edge aligns */
  anchorX: number;
  anchorZ: number;
}

export interface AimAnalysis {
  targetBall: BallState;
  targetPocket: PocketGeometry;
  ghostX: number;
  ghostZ: number;
  contactX: number; // Exact contact point on object ball surface
  contactZ: number;
  geometricAimAngle: number; // Pure geometric cue-to-ghost angle
  compensatedAimAngle: number; // Angle adjusted for Squirt & CIT/SIT Throw
  throwShiftDeg: number; // Difference between compensated and geometric angle
  tangentAngle: number; // 90-degree stun line for cue ball departure
  fraction: FractionalAimInfo;
  svb: SvbShaftAimInfo;
  isPossible: boolean; // False if cut angle > 85° (back-cut / blocked)
  distanceCueToGhostM: number;
  distanceObjToPocketM: number;
}

export interface BlindEvaluation {
  aimedAngle: number;
  idealAngle: number; // Compensated if throw/squirt enabled, else geometric
  geometricAngle: number;
  angleErrorDeg: number; // Signed: positive = too thin, negative = too thick (or left/right on straight)
  absAngleErrorDeg: number;
  lateralOffsetMm: number; // Lateral miss at object ball distance in mm
  diagnosis: string; // Clear German diagnosis ("Perfekt!", "1,2° zu dünn", "0,9° zu dick")
  wouldPocket: boolean;
  grade: 'perfect' | 'good' | 'close' | 'miss';
}

export function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

/**
 * Computes exact Fractional Aiming label from cut angle using:
 * overlap = 1 - sin(cutAngle)
 */
export function computeFractionInfo(
  cutAngleRad: number,
  cutCrossSign: number
): FractionalAimInfo {
  const absDeg = Math.min(90, (Math.abs(cutAngleRad) * 180) / Math.PI);
  const overlap = Math.max(0, Math.min(1, 1 - Math.sin((absDeg * Math.PI) / 180)));
  const overlapPercent = Math.round(overlap * 100);

  let label: string;
  if (absDeg < 4.5) label = 'Full (Straight)';
  else if (overlap >= 0.82) label = '7/8 Ball';
  else if (overlap >= 0.68) label = '3/4 Ball';
  else if (overlap >= 0.56) label = '5/8 Ball';
  else if (overlap >= 0.43) label = '1/2 Ball';
  else if (overlap >= 0.31) label = '3/8 Ball';
  else if (overlap >= 0.19) label = '1/4 Ball';
  else if (overlap >= 0.09) label = '1/8 Ball';
  else label = 'Very Thin';

  const cutDirection: 'straight' | 'left' | 'right' =
    absDeg < 1.5 ? 'straight' : cutCrossSign > 0 ? 'right' : 'left';

  return {
    label,
    overlapPercent,
    cutAngleDeg: absDeg,
    cutDirection,
  };
}

/**
 * Computes the clean, gapless 6-Stage SVB / Edge-of-Shaft & Cue-Ball-Edge aiming cue
 * calibrated to the player's actual shaft tip diameter (13.0 mm for McDermott Lucky L10).
 *
 * Uses ONLY 2 landmarks on the object ball (Contact Point or Outer Edge) and 3 cue lines:
 *   Stage 1 ( 0°– 4°): Center         → Contact Point
 *   Stage 2 ( 4°–15°): Inside Edge    → Contact Point
 *   Stage 3 (15°–23°): Outside Edge   → Outer Edge
 *   Stage 4 (23°–31°): Center         → Outer Edge
 *   Stage 5 (31°–39°): Inside Edge    → Outer Edge
 *   Stage 6 ( > 39°):  Cue-Ball Edge  → Overlap % (pink, Video 2)
 */
export function computeSvbShaftAim(
  objBall: BallState,
  idealAimAngle: number,
  cutAngleDeg: number,
  cutDirection: 'straight' | 'left' | 'right',
  tipDiameterM: number
): SvbShaftAimInfo {
  const halfTip = tipDiameterM * 0.5;
  const R = BALL_RADIUS;
  const sinCut = Math.sin((Math.min(89, cutAngleDeg) * Math.PI) / 180);
  const d = 2 * R * sinCut;

  const rx = -Math.sin(idealAimAngle);
  const rz = Math.cos(idealAimAngle);
  const backX = -Math.cos(idealAimAngle);
  const backZ = -Math.sin(idealAimAngle);

  // Stage 1: Straight / nearly straight (0° .. 4°) -> Center to Contact Point
  if (cutDirection === 'straight' || cutAngleDeg < 4.0) {
    return {
      stage: 1,
      targetZone: 'contact',
      targetLabel: 'Contact Point',
      cuePosition: 'center',
      ferruleSide: 'center',
      cuePositionLabel: 'Center',
      compactCue: 'Center → Contact Point',
      referenceEdge: 'center',
      referenceOffsetM: 0,
      usesCueBallEdge: false,
      shortCue: 'Stage 1: Center → Contact Point',
      detail: 'Stage 1 (0–4°): Aim center of shaft directly at the cyan contact point.',
      anchorX: objBall.x + backX * R,
      anchorZ: objBall.z + backZ * R,
    };
  }

  // Cut LEFT => cue aims RIGHT (+1) => inside edge is LEFT (-1), outside edge is RIGHT (+1), OB edge is right outer edge
  // Cut RIGHT => cue aims LEFT (-1) => inside edge is RIGHT (+1), outside edge is LEFT (-1), OB edge is left outer edge
  const cueSideSign = cutDirection === 'right' ? -1 : 1;
  const insideSign = -cueSideSign;
  const insideWord = insideSign > 0 ? 'Right' : 'Left';
  const outsideWord = insideSign > 0 ? 'Left' : 'Right';
  const insideSideLabel = insideSign > 0 ? 'Right' : 'Left';
  const outsideSideLabel = insideSign > 0 ? 'Left' : 'Right';
  const obEdgeShort = cueSideSign < 0 ? 'Left Edge' : 'Right Edge';
  const obEdgeWord = cueSideSign < 0 ? 'left outer edge' : 'right outer edge';

  let stage: SvbStageNumber;
  let targetZone: SvbTargetZone;
  let targetLabel: string;
  let cuePosition: SvbCuePosition;
  let ferruleSide: SvbFerruleSide;
  let cuePositionLabel: string;
  let compactCue: string;
  let referenceEdge: SvbReferenceEdge;
  let referenceOffsetM: number;
  let usesCueBallEdge = false;
  let shortCue: string;
  let detail: string;

  if (cutAngleDeg < 15.0) {
    // Stage 2 (4°–15°): Inside Edge -> Contact Point
    stage = 2;
    targetZone = 'contact';
    targetLabel = 'Contact Point';
    cuePosition = 'inside';
    ferruleSide = insideSign > 0 ? 'right' : 'left';
    cuePositionLabel = insideSideLabel;
    compactCue = `${insideSideLabel} → Contact Point`;
    referenceEdge = insideSign > 0 ? 'shaft-right' : 'shaft-left';
    referenceOffsetM = insideSign * halfTip;
    shortCue = `Stage 2: ${insideWord} Edge → Contact Point`;
    detail = `Stage 2 (4–15°): Align the ${insideWord.toLowerCase()} edge of your ferrule directly onto the cyan contact point.`;
  } else if (cutAngleDeg < 23.0) {
    // Stage 3 (15°–23°): Outside Edge -> Outer Edge (flush!)
    stage = 3;
    targetZone = 'outer-edge';
    targetLabel = obEdgeShort;
    cuePosition = 'outside';
    ferruleSide = cueSideSign < 0 ? 'left' : 'right';
    cuePositionLabel = outsideSideLabel;
    compactCue = `${outsideSideLabel} → ${obEdgeShort}`;
    referenceEdge = cueSideSign < 0 ? 'shaft-left' : 'shaft-right';
    referenceOffsetM = cueSideSign * halfTip;
    shortCue = `Stage 3: ${outsideWord} Edge → ${obEdgeShort}`;
    detail = `Stage 3 (15–23°): Align the ${outsideWord.toLowerCase()} edge of your ferrule flush with the ${obEdgeWord}.`;
  } else if (cutAngleDeg < 31.0) {
    // Stage 4 (23°–31°): Center -> Outer Edge (Half Ball)
    stage = 4;
    targetZone = 'outer-edge';
    targetLabel = obEdgeShort;
    cuePosition = 'center';
    ferruleSide = 'center';
    cuePositionLabel = 'Center';
    compactCue = `Center → ${obEdgeShort}`;
    referenceEdge = 'center';
    referenceOffsetM = 0;
    shortCue = `Stage 4: Center → ${obEdgeShort}`;
    detail = `Stage 4 (23–31°): Aim center of shaft directly at the ${obEdgeWord} of the object ball.`;
  } else if (cutAngleDeg <= 39.0) {
    // Stage 5 (31°–39°): Inside Edge -> Outer Edge (classic SVB steep cut)
    stage = 5;
    targetZone = 'outer-edge';
    targetLabel = obEdgeShort;
    cuePosition = 'inside';
    ferruleSide = insideSign > 0 ? 'right' : 'left';
    cuePositionLabel = insideSideLabel;
    compactCue = `${insideSideLabel} → ${obEdgeShort}`;
    referenceEdge = insideSign > 0 ? 'shaft-right' : 'shaft-left';
    referenceOffsetM = insideSign * halfTip;
    shortCue = `Stage 5: ${insideWord} Edge → ${obEdgeShort}`;
    detail = `Stage 5 (31–39°): Align the ${insideWord.toLowerCase()} edge of your ferrule flush with the ${obEdgeWord} (cue stays center cue ball!).`;
  } else {
    // Stage 6 (>39°): Inside Edge of Cue Ball (pink, Video 2)
    stage = 6;
    targetZone = 'cueball';
    targetLabel = `Cue Ball ${insideSideLabel}`;
    cuePosition = 'cueball';
    ferruleSide = 'cueball';
    usesCueBallEdge = true;
    referenceEdge = insideSign > 0 ? 'cueball-right' : 'cueball-left';
    referenceOffsetM = insideSign * R;
    const overlapMm = Math.max(0.5, (2 * R - d) * 1000);
    const overlapPct = Math.max(2, Math.round((overlapMm / (2 * R * 1000)) * 100));
    cuePositionLabel = `${overlapPct}%`;
    compactCue = `Cue Ball ${insideSideLabel} · ${overlapPct}%`;
    shortCue = `Stage 6: ${insideWord} Cue Ball Edge (${overlapPct}%)`;
    detail = `Stage 6 (>39°): ${insideWord} edge of the cue ball overlaps the ${obEdgeWord} by ${overlapMm.toFixed(1)} mm (${overlapPct}%).`;
  }

  // Exact 3D anchor dot on the visible front surface of the object ball where that reference line lands
  const lateralOnObj = cueSideSign * d + referenceOffsetM;
  const clampedLat = Math.max(-R * 0.99, Math.min(R * 0.99, lateralOnObj));
  const frontDepth = Math.sqrt(Math.max(0, R * R - clampedLat * clampedLat));

  return {
    stage,
    targetZone,
    targetLabel,
    cuePosition,
    ferruleSide,
    cuePositionLabel,
    compactCue,
    referenceEdge,
    referenceOffsetM,
    usesCueBallEdge,
    shortCue,
    detail,
    anchorX: objBall.x + rx * clampedLat + backX * frontDepth,
    anchorZ: objBall.z + rz * clampedLat + backZ * frontDepth,
  };
}

/**
 * Selects the most natural target object ball (lowest numbered ball in 9-ball,
 * or explicitly chosen ball) and the most aligned pocket if no pocket is locked.
 */
export function selectTargetBallAndPocket(
  balls: BallState[],
  table: TableGeometry,
  aimAngle: number,
  preferredBallId: number | null,
  lockedPocketId: PocketId | null
): { targetBall: BallState | null; targetPocket: PocketGeometry | null } {
  const cue = balls.find((b) => b.id === 0 && !b.pocketed);
  const activeObjs = balls
    .filter((b) => b.id > 0 && !b.pocketed)
    .sort((a, b) => a.id - b.id);

  if (!cue || activeObjs.length === 0) {
    return { targetBall: null, targetPocket: null };
  }

  let targetBall =
    (preferredBallId !== null
      ? activeObjs.find((b) => b.id === preferredBallId)
      : null) ?? activeObjs[0];

  if (lockedPocketId) {
    const locked = table.pockets.find((p) => p.id === lockedPocketId);
    if (locked) return { targetBall, targetPocket: locked };
  }

  // Pick pocket whose geometric Ghost Ball angle is closest to current aimAngle (and legal cut < 82 deg)
  let bestPocket = table.pockets[0];
  let bestScore = Infinity;

  for (const pocket of table.pockets) {
    const toPx = pocket.aimX - targetBall.x;
    const toPz = pocket.aimZ - targetBall.z;
    const dP = Math.hypot(toPx, toPz);
    if (dP < 1e-4) continue;
    const ux = toPx / dP;
    const uz = toPz / dP;

    const gx = targetBall.x - ux * 2 * BALL_RADIUS;
    const gz = targetBall.z - uz * 2 * BALL_RADIUS;
    const cueToGx = gx - cue.x;
    const cueToGz = gz - cue.z;
    const dG = Math.hypot(cueToGx, cueToGz);
    if (dG < 1e-4) continue;

    const dot = (cueToGx / dG) * ux + (cueToGz / dG) * uz;
    const cutAngle = Math.acos(Math.max(-1, Math.min(1, dot)));
    const gAngle = Math.atan2(cueToGz, cueToGx);
    const angleDiff = Math.abs(normalizeAngle(gAngle - aimAngle));

    // Heavily penalize impossible back-cuts (>82 deg)
    const cutPenalty = cutAngle > (82 * Math.PI) / 180 ? 10 : cutAngle * 0.15;
    const score = angleDiff + cutPenalty;

    if (score < bestScore) {
      bestScore = score;
      bestPocket = pocket;
    }
  }

  return { targetBall, targetPocket: bestPocket };
}

/**
 * Full Ghost-Ball, Contact Point, Fractional Aim, and Physics-Compensated Aim analysis.
 */
export function computeAimAnalysis(
  balls: BallState[],
  table: TableGeometry,
  targetBall: BallState,
  targetPocket: PocketGeometry,
  shotPreview: Omit<ShotInput, 'aimAngle'>
): AimAnalysis | null {
  const cue = balls.find((b) => b.id === 0 && !b.pocketed);
  if (!cue || targetBall.pocketed) return null;

  const toPx = targetPocket.aimX - targetBall.x;
  const toPz = targetPocket.aimZ - targetBall.z;
  const distObjToPocketM = Math.hypot(toPx, toPz);
  if (distObjToPocketM < 1e-4) return null;

  const ux = toPx / distObjToPocketM;
  const uz = toPz / distObjToPocketM;

  // Exact Ghost Ball center and contact point on object ball surface
  const ghostX = targetBall.x - ux * 2 * BALL_RADIUS;
  const ghostZ = targetBall.z - uz * 2 * BALL_RADIUS;
  const contactX = targetBall.x - ux * BALL_RADIUS;
  const contactZ = targetBall.z - uz * BALL_RADIUS;

  const cgx = ghostX - cue.x;
  const cgz = ghostZ - cue.z;
  const distanceCueToGhostM = Math.hypot(cgx, cgz);
  if (distanceCueToGhostM < 1e-4) return null;

  const geometricAimAngle = Math.atan2(cgz, cgx);
  const cux = cgx / distanceCueToGhostM;
  const cuz = cgz / distanceCueToGhostM;

  const dot = Math.max(-1, Math.min(1, cux * ux + cuz * uz));
  const cutAngleRad = Math.acos(dot);
  // 2D cross product in XZ: positive => object ball cuts RIGHT of cue line
  const cross = cux * uz - cuz * ux;
  const isPossible = cutAngleRad < (84 * Math.PI) / 180;

  const fraction = computeFractionInfo(cutAngleRad, cross);

  // 90-degree tangent line direction (cue ball departure on stun shot)
  const tangentSign = cross >= 0 ? -1 : 1;
  const tangentAngle = Math.atan2(
    uz * Math.cos(0) + tangentSign * ux,
    ux * Math.cos(0) - tangentSign * uz
  );
  // Proper 90 deg perpendicular to object ball path (ux, uz):
  // If object cuts right (cross > 0), cue ball deflects left: (uz, -ux)
  const tanX = cross >= 0 ? uz : -uz;
  const tanZ = cross >= 0 ? -ux : ux;
  const exactTangentAngle = Math.atan2(tanZ, tanX);
  void tangentAngle;

  // Compute Throw + Squirt compensated angle via fast Newton-Raphson physics check
  let compensatedAimAngle = geometricAimAngle;
  if (isPossible && (shotPreview.enableThrow || shotPreview.enableSquirt)) {
    const desiredObjAngle = Math.atan2(uz, ux);
    const pairBalls = [cue, targetBall];
    let candidate = geometricAimAngle;
    const leverRatio = Math.max(
      1.0,
      distanceCueToGhostM / (2 * BALL_RADIUS * Math.max(0.15, Math.cos(cutAngleRad)))
    );

    // Exact Newton step using geometric Jacobian |dObjAngle / dAimAngle| = D / (2R * cos(cut))
    for (let iter = 0; iter < 5; iter++) {
      const sim = simulateShotHeadless(
        pairBalls,
        table,
        { ...shotPreview, aimAngle: candidate },
        targetBall.id,
        1.6
      );
      if (sim.events.firstObjDepartureAngle === null) break;
      const err = normalizeAngle(sim.events.firstObjDepartureAngle - desiredObjAngle);
      if (Math.abs(err) < 0.0004) break;
      // Moving cue aim right (+dAim) shifts contact right -> pushes object ball left (-dObj),
      // so positive err (object went too right) requires increasing candidate (+err / leverRatio).
      const step = Math.max(-0.04, Math.min(0.04, (err * 0.85) / leverRatio));
      candidate = normalizeAngle(candidate + step);
    }
    compensatedAimAngle = candidate;
  }

  const throwShiftDeg =
    (normalizeAngle(compensatedAimAngle - geometricAimAngle) * 180) / Math.PI;

  const tipDia = SHAFT_SPECS[shotPreview.shaftType].tipDiameter;
  const svb = computeSvbShaftAim(
    targetBall,
    geometricAimAngle,
    fraction.cutAngleDeg,
    fraction.cutDirection,
    tipDia
  );

  return {
    targetBall,
    targetPocket,
    ghostX,
    ghostZ,
    contactX,
    contactZ,
    geometricAimAngle,
    compensatedAimAngle,
    throwShiftDeg,
    tangentAngle: exactTangentAngle,
    fraction,
    svb,
    isPossible,
    distanceCueToGhostM,
    distanceObjToPocketM: distObjToPocketM,
  };
}

/**
 * Evaluates a user's blind aim against the ideal target and checks whether the shot drops.
 */
export function evaluateBlindAim(
  balls: BallState[],
  table: TableGeometry,
  analysis: AimAnalysis,
  userAimAngle: number,
  shotPreview: Omit<ShotInput, 'aimAngle'>
): BlindEvaluation {
  const idealAngle =
    shotPreview.enableThrow || shotPreview.enableSquirt
      ? analysis.compensatedAimAngle
      : analysis.geometricAimAngle;

  const rawDiffRad = normalizeAngle(userAimAngle - idealAngle);
  const rawDiffDeg = (rawDiffRad * 180) / Math.PI;

  // Determine whether the user aimed too thin or too thick relative to the cut direction:
  // If object ball cuts RIGHT (cross > 0), ghost ball is to the LEFT of object ball center.
  // Aiming further LEFT (rawDiffDeg < 0) hits THINNER; aiming further RIGHT (rawDiffDeg > 0) hits THICKER!
  let thinSignDeg = rawDiffDeg;
  let diagnosis = 'Dead center!';

  const absDeg = Math.abs(rawDiffDeg);
  const lateralOffsetMm =
    Math.abs(Math.sin(rawDiffRad) * analysis.distanceCueToGhostM) * 1000;

  if (analysis.fraction.cutDirection === 'straight') {
    if (absDeg < 0.25) {
      diagnosis = 'Dead straight!';
    } else {
      diagnosis = `${absDeg.toFixed(1)}° too far ${rawDiffDeg > 0 ? 'right' : 'left'}`;
    }
  } else {
    // Object cuts right => negative rawDiff is thinner; Object cuts left => positive rawDiff is thinner
    const isTooThin =
      analysis.fraction.cutDirection === 'right' ? rawDiffDeg < 0 : rawDiffDeg > 0;
    thinSignDeg = isTooThin ? absDeg : -absDeg;

    if (absDeg < 0.25) {
      diagnosis = 'Dead-on Ghost Ball!';
    } else {
      diagnosis = `${absDeg.toFixed(1)}° too ${isTooThin ? 'thin' : 'thick'} (${lateralOffsetMm.toFixed(1)} mm)`;
    }
  }

  // Test with actual physics engine whether the shot pockets cleanly
  const sim = simulateShotHeadless(
    balls,
    table,
    { ...shotPreview, aimAngle: userAimAngle },
    analysis.targetBall.id,
    6.0
  );
  const wouldPocket =
    sim.events.pocketedIds.includes(analysis.targetBall.id) &&
    !sim.events.cueScratched;

  let grade: BlindEvaluation['grade'];
  if (absDeg < 0.35 && wouldPocket) grade = 'perfect';
  else if (wouldPocket) grade = 'good';
  else if (absDeg < 1.8) grade = 'close';
  else grade = 'miss';

  return {
    aimedAngle: userAimAngle,
    idealAngle,
    geometricAngle: analysis.geometricAimAngle,
    angleErrorDeg: thinSignDeg,
    absAngleErrorDeg: absDeg,
    lateralOffsetMm,
    diagnosis,
    wouldPocket,
    grade,
  };
}
