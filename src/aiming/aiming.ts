import { BALL_RADIUS } from '../physics/constants';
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
  if (absDeg < 4.5) label = 'Voll (Gerade)';
  else if (overlap >= 0.82) label = '7/8 Ball';
  else if (overlap >= 0.68) label = '3/4 Ball';
  else if (overlap >= 0.56) label = '5/8 Ball';
  else if (overlap >= 0.43) label = '1/2 Ball';
  else if (overlap >= 0.31) label = '3/8 Ball';
  else if (overlap >= 0.19) label = '1/4 Ball';
  else if (overlap >= 0.09) label = '1/8 Ball';
  else label = 'Sehr dünn';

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
  let diagnosis = 'Perfekt getroffen!';

  const absDeg = Math.abs(rawDiffDeg);
  const lateralOffsetMm =
    Math.abs(Math.sin(rawDiffRad) * analysis.distanceCueToGhostM) * 1000;

  if (analysis.fraction.cutDirection === 'straight') {
    if (absDeg < 0.25) {
      diagnosis = 'Perfekt gerade!';
    } else {
      diagnosis = `${absDeg.toFixed(1)}° zu weit ${rawDiffDeg > 0 ? 'rechts' : 'links'}`;
    }
  } else {
    // Object cuts right => negative rawDiff is thinner; Object cuts left => positive rawDiff is thinner
    const isTooThin =
      analysis.fraction.cutDirection === 'right' ? rawDiffDeg < 0 : rawDiffDeg > 0;
    thinSignDeg = isTooThin ? absDeg : -absDeg;

    if (absDeg < 0.25) {
      diagnosis = 'Punktlandung auf dem Ghost Ball!';
    } else {
      diagnosis = `${absDeg.toFixed(1)}° zu ${isTooThin ? 'dünn' : 'dick'} (${lateralOffsetMm.toFixed(1)} mm)`;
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
