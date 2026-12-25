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

export interface SvbShaftAimInfo {
  /** Which physical edge on the cue/cue-ball to sight along (switches from shaft edge to cue-ball edge on thin cuts > ~38°!) */
  referenceEdge: SvbReferenceEdge;
  /** Lateral offset (meters) of that reference edge from cue center (+ = right, - = left) */
  referenceOffsetM: number;
  /** Whether we've "run out of room on the shaft" and switched to Edge of Cue Ball (Video 2) */
  usesCueBallEdge: boolean;
  /** Short clear German instruction for the HUD (e.g. "Rechte Ferrule → Linke Kante") */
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
  insideEdge: SvbShaftAimInfo;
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
 * Computes the exact SVB / Edge-of-Shaft & Edge-of-Cue-Ball visual anchor calibrated
 * to the player's actual shaft tip diameter (13.0 mm for McDermott Lucky L10!).
 *
 * Geometry (for a cut to the RIGHT, where cue aims to the LEFT of object-ball center by d = 2R*sin(cut)):
 * - 0°..~38° (while shaft/ferrule edge still overlaps the object ball!):
 *   Uses the INSIDE edge of the ferrule/shaft (right edge for right cut, left edge for left cut)
 *   or shaft center / outside edge aligned to a concrete landmark on the object ball.
 *   Key McDermott L10 (13 mm) landmarks:
 *     -  6.5° -> Inside Ferrule Edge on Object Ball Center
 *     - 22.7° -> Outside Ferrule Edge flush with Object Ball Outer Edge
 *     - 30.0° -> Cue Center directly on Object Ball Outer Edge (Half-Ball)
 *     - 37.9° -> Inside Ferrule Edge flush with Object Ball Outer Edge (classic SVB anchor!)
 * - > 38° ("Run out of room on the shaft" — Edge of Shaft Aiming Visuals):
 *   Automatically switches to the INSIDE EDGE OF THE CUE BALL (±28.575 mm) overlapping the object ball!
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
  // Lateral shift magnitude d = 2R * sin(cut) between cue line and object ball center
  const d = 2 * R * sinCut;

  // Right unit vector perpendicular to idealAimAngle: r = (-sin, cos)
  const rx = -Math.sin(idealAimAngle);
  const rz = Math.cos(idealAimAngle);
  // Front unit vector toward cue ball along -idealAimAngle (to place anchor dot on front visible face of object ball)
  const backX = -Math.cos(idealAimAngle);
  const backZ = -Math.sin(idealAimAngle);

  // Straight shot
  if (cutDirection === 'straight' || cutAngleDeg < 3.0) {
    return {
      referenceEdge: 'center',
      referenceOffsetM: 0,
      usesCueBallEdge: false,
      shortCue: 'Queue-Mitte → Kugel-Mitte',
      detail: 'Gerader Stoß: Mitte deiner 13-mm-Ferrule exakt auf Mitte Objektball.',
      anchorX: objBall.x + backX * R,
      anchorZ: objBall.z + backZ * R,
    };
  }

  // If cutting RIGHT, cue line is to the LEFT of object ball center (sign = -1 along right vector).
  // The "inside" edge (closer to object ball center) is the RIGHT edge (+1) for right cut, LEFT edge (-1) for left cut.
  const cueSideSign = cutDirection === 'right' ? -1 : 1; // Side of object ball where cue aims
  const insideSign = -cueSideSign; // +1 (right edge) for right cut, -1 (left edge) for left cut
  const insideWord = insideSign > 0 ? 'Rechte' : 'Linke';
  const outsideWord = insideSign > 0 ? 'Linke' : 'Rechte';
  const obEdgeWord = cueSideSign < 0 ? 'linke Außenkante' : 'rechte Außenkante';

  // Max angle where the inside ferrule edge still touches the object ball outer edge:
  // d_max_shaft = R + halfTip (~35.075 mm on 13mm L10 => ~37.9°!)
  const maxShaftD = R + halfTip;

  let referenceEdge: SvbReferenceEdge;
  let referenceOffsetM: number;
  let usesCueBallEdge = false;
  let shortCue: string;
  let detail: string;

  if (d <= maxShaftD + 0.002) {
    // Zone A: Ferrule / Shaft Edge Aiming (0° .. ~39°)
    // Distance from object ball center (signed along cueSideSign) where the INSIDE shaft edge lands:
    // insideShaftPosOnOB = cueSideSign * (d - halfTip)
    // Special ultra-clean anchors:
    if (Math.abs(d - R) <= 0.0032) {
      // ~27°..33°: Half-Ball anchor (Queue-Mitte direkt auf Außenkante!)
      referenceEdge = 'center';
      referenceOffsetM = 0;
      shortCue = `SVB Stufe 2: Mitte → ${obEdgeWord}`;
      detail = `SVB Stufe 2/3 (30°-Anker): Queue-Mitte direkt auf die ${obEdgeWord} der Kugel.`;
    } else if (Math.abs(d - (R - halfTip)) <= 0.0032) {
      // ~19.5°..26°: Outside shaft edge flush with object ball outer edge (~22.7° on 13mm!)
      referenceEdge = cueSideSign < 0 ? 'shaft-left' : 'shaft-right';
      referenceOffsetM = cueSideSign * halfTip;
      shortCue = `SVB Stufe 2: ${outsideWord} Ferrule → ${obEdgeWord}`;
      detail = `SVB Stufe 2/3 (23°-Anker): ${outsideWord} Kante deiner 13-mm-Ferrule bündig an die ${obEdgeWord} (Video-Kurzregel: etwas voller als Mitte→Kante).`;
    } else if (d >= R + halfTip * 0.45) {
      // ~33°..39°: Classic SVB Inside-Shaft-Edge on Object Ball Outer Edge (~37.9° on 13mm!)
      referenceEdge = insideSign > 0 ? 'shaft-right' : 'shaft-left';
      referenceOffsetM = insideSign * halfTip;
      shortCue = `SVB Stufe 3: ${insideWord} Ferrule → ${obEdgeWord}`;
      detail = `SVB Stufe 3/3 (38°-Anker): ${insideWord} Kante deiner 13-mm-Ferrule bündig an die ${obEdgeWord} (Queue bleibt mittig auf der Weißen!).`;
    } else {
      // ~3°..20°: Inside shaft edge pointing cleanly onto the front face of the object ball!
      referenceEdge = insideSign > 0 ? 'shaft-right' : 'shaft-left';
      referenceOffsetM = insideSign * halfTip;
      const offsetFromObCenterMm = Math.max(0, (d - halfTip) * 1000);
      if (offsetFromObCenterMm < 2.2) {
        shortCue = `SVB Stufe 1: ${insideWord} Ferrule → Mitte`;
        detail = `SVB Stufe 1/3 (<10°): Video-Kurzregel „Mitte → blauer Kontaktpunkt“ (exakt bei 7°: ${insideWord} Ferrule auf Kugel-Mitte).`;
      } else {
        const fracOfHalf = Math.min(95, Math.round((offsetFromObCenterMm / (R * 1000)) * 100));
        shortCue = `SVB Stufe 1–2: ${insideWord} Ferrule → ${fracOfHalf}% Kante`;
        detail = `Übergang Stufe 1→2: ${insideWord} Ferrule-Kante ca. ${offsetFromObCenterMm.toFixed(0)} mm neben Kugel-Mitte (${fracOfHalf}% zur ${obEdgeWord}).`;
      }
    }
  } else {
    // Zone B: Thin Cuts (> ~39°) — "Run out of room on the shaft" -> Edge of Cue Ball!
    usesCueBallEdge = true;
    referenceEdge = insideSign > 0 ? 'cueball-right' : 'cueball-left';
    referenceOffsetM = insideSign * R;
    const overlapMm = Math.max(0.5, (2 * R - d) * 1000);
    const overlapPct = Math.max(2, Math.round((overlapMm / (2 * R * 1000)) * 100));
    shortCue = `${insideWord} Weiße-Kante → ${overlapPct}% Überlappung`;
    detail = `Über SVB-Grenze (>38°): Wechsel auf Video 2 (${insideWord.toLowerCase()} Kante der Weißen — ${overlapMm.toFixed(1)} mm / ${overlapPct}% Überlappung).`;
  }

  // Compute exact 3D anchor point on the front visible surface of the object ball where that reference line hits!
  // Lateral coordinate on object ball along right vector r:
  const lateralOnObj = cueSideSign * d + referenceOffsetM;
  const clampedLat = Math.max(-R * 0.99, Math.min(R * 0.99, lateralOnObj));
  const frontDepth = Math.sqrt(Math.max(0, R * R - clampedLat * clampedLat));

  const anchorX = objBall.x + rx * clampedLat + backX * frontDepth;
  const anchorZ = objBall.z + rz * clampedLat + backZ * frontDepth;

  return {
    referenceEdge,
    referenceOffsetM,
    usesCueBallEdge,
    shortCue,
    detail,
    anchorX,
    anchorZ,
  };
}

/**
 * Pure Inside-Edge Mode ("Video 2 / Edge of Shaft Aiming Visuals"):
 * Always keeps your sighting on the INSIDE edge of the ferrule/shaft up to ~38°
 * (left edge when cutting LEFT, right edge when cutting RIGHT) — never jumping to the
 * outside edge of the ferrule — and shows the exact millimeter distance outside the blue
 * Contact Point so you see why "inside edge -> contact point" only matches at ~13°!
 * Beyond ~38°, automatically switches to the inside edge of the Cue Ball (pink).
 */
export function computeInsideEdgeAim(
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

  if (cutDirection === 'straight' || cutAngleDeg < 3.0) {
    return {
      referenceEdge: 'center',
      referenceOffsetM: 0,
      usesCueBallEdge: false,
      shortCue: 'Queue-Mitte → Kontaktpunkt',
      detail: 'Gerader Stoß: Queue-Mitte exakt auf den blauen Kontaktpunkt (Kugel-Mitte).',
      anchorX: objBall.x + backX * R,
      anchorZ: objBall.z + backZ * R,
    };
  }

  // Cut LEFT => cue aims RIGHT (+1) => inside edge is LEFT (-1)
  // Cut RIGHT => cue aims LEFT (-1) => inside edge is RIGHT (+1)
  const cueSideSign = cutDirection === 'right' ? -1 : 1;
  const insideSign = -cueSideSign;
  const insideWord = insideSign > 0 ? 'Rechte' : 'Linke';
  const obEdgeWord = cueSideSign < 0 ? 'linke Außenkante' : 'rechte Außenkante';

  const maxShaftD = R + halfTip;
  let referenceEdge: SvbReferenceEdge;
  let referenceOffsetM: number;
  let usesCueBallEdge = false;
  let shortCue: string;
  let detail: string;

  if (d <= maxShaftD + 0.002) {
    // Always use the INSIDE edge of the ferrule/shaft!
    referenceEdge = insideSign > 0 ? 'shaft-right' : 'shaft-left';
    referenceOffsetM = insideSign * halfTip;

    // Exact lateral gap between where the INSIDE ferrule edge points (2R*sin - halfTip)
    // and the true Contact Point (R*sin): gap = R*sin - halfTip
    const diffFromContactMm = (R * sinCut - halfTip) * 1000;

    if (Math.abs(diffFromContactMm) <= 1.1) {
      shortCue = `${insideWord} Kante → direkt auf Kontaktpunkt`;
      detail = `Bei ~13° trifft die ${insideWord.toLowerCase()} Ferrule-Kante exakt den blauen Kontaktpunkt!`;
    } else if (diffFromContactMm < 0) {
      const mm = Math.abs(diffFromContactMm).toFixed(1);
      shortCue = `${insideWord} Kante → ${mm} mm vor Kontaktpunkt`;
      detail = `Sehr leichter Schnitt: ${insideWord} Ferrule-Kante liegt ${mm} mm weiter zur Mitte als der blaue Kontaktpunkt.`;
    } else if (d >= R + halfTip * 0.65) {
      const mm = diffFromContactMm.toFixed(1);
      shortCue = `${insideWord} Kante → ${obEdgeWord}`;
      detail = `${insideWord} Ferrule-Kante bündig an der ${obEdgeWord} (+${mm} mm weiter außen als der blaue Kontaktpunkt).`;
    } else {
      const mm = diffFromContactMm.toFixed(1);
      shortCue = `${insideWord} Kante → +${mm} mm außen vom Kontaktpunkt`;
      detail = `Innenkante (Video 2): ${insideWord} Ferrule-Kante liegt ${mm} mm weiter Richtung ${obEdgeWord} als der blaue Kontaktpunkt.`;
    }
  } else {
    // > ~38°: Switch to INSIDE edge of the Cue Ball (pink)
    usesCueBallEdge = true;
    referenceEdge = insideSign > 0 ? 'cueball-right' : 'cueball-left';
    referenceOffsetM = insideSign * R;
    const overlapMm = Math.max(0.5, (2 * R - d) * 1000);
    const overlapPct = Math.max(2, Math.round((overlapMm / (2 * R * 1000)) * 100));
    shortCue = `${insideWord} Weiße-Kante → ${overlapPct}% Überlappung`;
    detail = `Zu dünn fürs Oberteil (>38°): Wechsel auf die ${insideWord.toLowerCase()} Kante der Weißen — sie überlappt die ${obEdgeWord} um ${overlapMm.toFixed(1)} mm (${overlapPct}%).`;
  }

  const lateralOnObj = cueSideSign * d + referenceOffsetM;
  const clampedLat = Math.max(-R * 0.99, Math.min(R * 0.99, lateralOnObj));
  const frontDepth = Math.sqrt(Math.max(0, R * R - clampedLat * clampedLat));

  return {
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
  const insideEdge = computeInsideEdgeAim(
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
    insideEdge,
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
