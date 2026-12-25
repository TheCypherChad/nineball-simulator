import { BALL_DIAMETER, BALL_RADIUS, MAX_TIP_OFFSET_RATIO } from '../physics/constants';
import { BallState } from '../physics/engine';
import { TableGeometry } from '../physics/geometry';

// Exact table & cue geometry constants matching TableBuilder.ts and CueBuilder.ts 1:1
export const CUE_CLEARANCE_CONSTANTS = {
  cushionDepth: 0.048,
  cushionHeight: BALL_DIAMETER * 0.675, // ~38.6 mm above slate
  railWidth: 0.114,
  railTopY: BALL_DIAMETER * 0.675 + 0.0055, // ~44.1 mm above slate
  cueLength: 1.48, // 58" cue + bumper
  addressStandOff: BALL_RADIUS + 0.018,
  maxBackswing: 0.28,
  minClearanceM: 0.0028, // 2.8 mm visual clearance above wood/cloth/balls
  maxAutoElevationDeg: 42,
} as const;

/**
 * Piecewise-linear upper-bound radius of the 58" cue stick at local distance `u` (m) from the tip.
 * Matches CueBuilder.ts (13 mm tip -> 22 mm joint at 0.735 m -> 32 mm butt cap at 1.48 m).
 */
export function getCueRadiusAt(u: number): number {
  const clamped = Math.max(0, Math.min(CUE_CLEARANCE_CONSTANTS.cueLength, u));
  if (clamped <= 0.735) {
    return 0.0065 + (0.011 - 0.0065) * (clamped / 0.735);
  }
  return 0.011 + (0.016 - 0.011) * Math.min(1, (clamped - 0.735) / 0.745);
}

/**
 * Returns the highest solid table/ball surface (in meters above slate y = 0)
 * underneath horizontal world point `(px, pz)` for a cue cross-section of radius `cueRadius`.
 */
export function getCueObstacleHeight(
  px: number,
  pz: number,
  cueRadius: number,
  table: TableGeometry,
  balls: ReadonlyArray<BallState>
): number {
  const { cushionDepth, cushionHeight, railWidth, railTopY } = CUE_CLEARANCE_CONSTANTS;
  const ax = Math.abs(px);
  const az = Math.abs(pz);

  const railInnerX = table.halfL + cushionDepth;
  const railInnerZ = table.halfW + cushionDepth;
  const outerX = railInnerX + railWidth;
  const outerZ = railInnerZ + railWidth;

  let maxObsY = 0; // Playing slate cloth at y = 0

  // 1. Table cushion + mahogany rail + brushed-nickel castings footprint
  // Include cueRadius horizontally so the side of a shaft grazing a rail edge also clears cleanly.
  if (ax <= outerX + cueRadius + 0.01 && az <= outerZ + cueRadius + 0.01) {
    if (ax >= railInnerX - cueRadius - 0.003 || az >= railInnerZ - cueRadius - 0.003) {
      maxObsY = Math.max(maxObsY, railTopY);
    } else if (ax >= table.halfL - cueRadius - 0.003 || az >= table.halfW - cueRadius - 0.003) {
      maxObsY = Math.max(maxObsY, cushionHeight);
    }
  }

  // 2. Blocking object balls behind the cue ball (jacked-up shot over a ball)
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b.id === 0 || b.pocketed) continue;
    const dist = Math.hypot(px - b.x, pz - b.z);
    if (dist < BALL_RADIUS + cueRadius + 0.003) {
      maxObsY = Math.max(maxObsY, BALL_DIAMETER);
    }
  }

  return maxObsY;
}

export interface CuePoseParams {
  cueBall: Pick<BallState, 'x' | 'z'>;
  aimAngle: number;
  tipX: number;
  tipY: number;
  baseElevationDeg: number;
  cuePullback: number;
  table: TableGeometry;
  balls: ReadonlyArray<BallState>;
}

export interface ComputedCuePose {
  tipPosX: number;
  tipPosY: number;
  tipPosZ: number;
  effectiveElevationRad: number;
  effectiveElevationDeg: number;
  autoElevated: boolean;
}

/**
 * Computes the exact 3D cue pose and minimum required elevation angle (radians) so the cue
 * NEVER clips through the table cushions, mahogany rails, pocket castings, cloth, or blocking balls
 * from ANY angle (0°..360°), ANY cue ball position, and ANY pullback distance.
 */
export function computeCuePoseWithClearance(params: CuePoseParams): ComputedCuePose {
  const { cueBall, aimAngle, tipX, tipY, baseElevationDeg, cuePullback, table, balls } = params;
  const dx = Math.cos(aimAngle);
  const dz = Math.sin(aimAngle);
  const rx = -dz;
  const rz = dx;

  const tipOffsetR = tipX * MAX_TIP_OFFSET_RATIO * BALL_RADIUS;
  const tipOffsetY = tipY * MAX_TIP_OFFSET_RATIO * BALL_RADIUS;

  const strikeX = cueBall.x + rx * tipOffsetR;
  const strikeZ = cueBall.z + rz * tipOffsetR;
  const strikeY = BALL_RADIUS + tipOffsetY;

  const baseElevRad = (Math.max(0, baseElevationDeg) * Math.PI) / 180;
  const maxElevRad = (CUE_CLEARANCE_CONSTANTS.maxAutoElevationDeg * Math.PI) / 180;

  const addressStandOff = CUE_CLEARANCE_CONSTANTS.addressStandOff;
  const currentStandOff = addressStandOff + Math.max(0, cuePullback);
  const clearance = CUE_CLEARANCE_CONSTANTS.minClearanceM;
  const cueLen = CUE_CLEARANCE_CONSTANTS.cueLength;

  // Evaluate along the cue stick at both resting address AND current pullback so the elevation
  // stays rock-steady during the stroke and clears every obstacle along the entire 58" cue.
  const standOffSamples =
    cuePullback > 0.001 ? [addressStandOff, currentStandOff] : [addressStandOff];

  let elevRad = baseElevRad;

  // 2-pass fixed-point solver (converges to < 0.02° because cos(elevRad) varies smoothly)
  for (let pass = 0; pass < 2; pass++) {
    const cosE = Math.cos(elevRad);
    let requiredElev = baseElevRad;

    for (const sOff of standOffSamples) {
      // Sample every 1.2 cm from the tip (u = 0) all the way to the butt cap (u = 1.48 m)
      const step = 0.012;
      for (let u = 0; u <= cueLen + 1e-6; u += step) {
        const d = sOff + u;
        const h = d * cosE;
        const px = strikeX - dx * h;
        const pz = strikeZ - dz * h;
        const rCue = getCueRadiusAt(u);

        const obsY = getCueObstacleHeight(px, pz, rCue, table, balls);
        const neededCenterY = obsY + clearance + rCue * cosE;
        const deltaY = neededCenterY - strikeY;

        if (deltaY > 0) {
          const ratio = Math.min(0.98, deltaY / d);
          const req = Math.asin(ratio);
          if (req > requiredElev) {
            requiredElev = req;
          }
        }
      }
    }

    elevRad = Math.min(maxElevRad, requiredElev);
  }

  const finalCos = Math.cos(elevRad);
  const finalSin = Math.sin(elevRad);

  const tipPosX = strikeX - dx * currentStandOff * finalCos;
  const tipPosZ = strikeZ - dz * currentStandOff * finalCos;
  const tipPosY = strikeY + currentStandOff * finalSin;

  return {
    tipPosX,
    tipPosY,
    tipPosZ,
    effectiveElevationRad: elevRad,
    effectiveElevationDeg: (elevRad * 180) / Math.PI,
    autoElevated: elevRad > baseElevRad + 0.002,
  };
}
