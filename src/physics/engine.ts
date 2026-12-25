import {
  BALL_RADIUS,
  GRAVITY,
  MAX_TIP_OFFSET_RATIO,
  MU_CUSHION,
  MU_ROLL,
  MU_SLIDE,
  MU_SPIN,
  PHYSICS_SUBSTEP,
  RESTITUTION_BALL,
  RESTITUTION_CUSHION,
  SHAFT_SPECS,
  ShaftType,
} from './constants';
import { PocketId, TableGeometry } from './geometry';

export interface BallState {
  id: number; // 0 = cue ball, 1..9 = object balls
  x: number;
  z: number;
  vx: number;
  vz: number;
  wx: number; // rad/s around X (rolling in Z)
  wy: number; // rad/s around Y (sidespin / english)
  wz: number; // rad/s around Z (rolling in X)
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  pocketed: boolean;
  pocketId: PocketId | null;
  dropProgress: number; // 0..1 visual drop into pocket well
}

export interface ShotInput {
  aimAngle: number; // radians in XZ plane (0 = +X, +PI/2 = +Z)
  speed: number; // m/s (typically 0.4 .. 6.2)
  tipX: number; // -1 (max left english) .. +1 (max right english)
  tipY: number; // -1 (max draw/backspin) .. +1 (max follow/topspin)
  elevationDeg: number; // 0 .. 15 degrees cue elevation
  shaftType: ShaftType;
  enableThrow: boolean;
  enableSquirt: boolean;
}

export interface ShotTracePoint {
  x: number;
  z: number;
}

export interface ShotEvents {
  firstHitBallId: number | null;
  firstContactCuePos: ShotTracePoint | null;
  firstContactObjPos: ShotTracePoint | null;
  firstObjDepartureAngle: number | null;
  pocketedIds: number[];
  cueScratched: boolean;
  cuePath: ShotTracePoint[];
  targetPath: ShotTracePoint[];
  jawHits: number;
  railHits: number;
}

export function createBall(id: number, x: number, z: number): BallState {
  return {
    id,
    x,
    z,
    vx: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    pocketed: false,
    pocketId: null,
    dropProgress: 0,
  };
}

export function cloneBalls(balls: BallState[]): BallState[] {
  return balls.map((b) => ({ ...b }));
}

export function createEmptyShotEvents(): ShotEvents {
  return {
    firstHitBallId: null,
    firstContactCuePos: null,
    firstContactObjPos: null,
    firstObjDepartureAngle: null,
    pocketedIds: [],
    cueScratched: false,
    cuePath: [],
    targetPath: [],
    jawHits: 0,
    railHits: 0,
  };
}

/**
 * Computes effective ball-to-ball friction coefficient (Dr. Dave CIT speed curve).
 * Slower impacts have slightly higher friction (~0.075), hard impacts lower (~0.04).
 */
function ballBallFriction(impactNormalSpeed: number): number {
  const clamped = Math.max(0.2, Math.min(5.0, impactNormalSpeed));
  return 0.08 - 0.0085 * clamped;
}

/**
 * Applies a realistic 3D cue strike to the cue ball including:
 * - Rigid sphere follow/draw/sidespin impulse (omega = 5*a*v / (2*R^2))
 * - Shaft-dependent Squirt/Deflection on horizontal tip offset
 * - Swerve spin component when cue is elevated with sidespin
 */
export function strikeCueBall(cueBall: BallState, shot: ShotInput): void {
  const shaft = SHAFT_SPECS[shot.shaftType];
  const elevRad = (Math.max(0, Math.min(20, shot.elevationDeg)) * Math.PI) / 180;

  // Clamp tip offset inside realistic miscue circle (radius <= 1.0 normalized => 0.5 * R)
  let tipX = shot.tipX;
  let tipY = shot.tipY;
  const tipMag = Math.hypot(tipX, tipY);
  if (tipMag > 1) {
    tipX /= tipMag;
    tipY /= tipMag;
  }

  // Right english (tipX > 0) squirts cue ball slightly LEFT (negative angle in XZ)
  const squirtAngle = shot.enableSquirt ? -tipX * shaft.squirtFactor : 0;
  const launchAngle = shot.aimAngle + squirtAngle;

  const dx = Math.cos(launchAngle);
  const dz = Math.sin(launchAngle);
  // Right unit vector in XZ plane: d x y_up = (-dz, 0, dx)
  const rx = -dz;
  const rz = dx;

  const v0 = Math.max(0.15, shot.speed) * Math.cos(elevRad);
  cueBall.vx = dx * v0;
  cueBall.vz = dz * v0;

  const R = BALL_RADIUS;
  const a = tipX * MAX_TIP_OFFSET_RATIO * R; // Horizontal offset (+ = right)
  const b = tipY * MAX_TIP_OFFSET_RATIO * R; // Vertical offset (+ = top/follow)

  // Follow/Draw spin around -r axis: omega_follow = (5 * b * v0 / (2 * R^2)) * (-r)
  const wFollow = (5 * b * v0) / (2 * R * R);
  // Vertical sidespin around +y axis: right english => counter-clockwise (+Y)
  const wSide = ((5 * a * v0) / (2 * R * R)) * Math.cos(elevRad);
  // Elevation swerve spin around +d axis: right english + elevation => curves back right
  const wSwerve = ((5 * a * shot.speed) / (2 * R * R)) * Math.sin(elevRad);

  cueBall.wx = -rx * wFollow + dx * wSwerve;
  cueBall.wy = wSide;
  cueBall.wz = -rz * wFollow + dz * wSwerve;
}

export function areBallsMoving(balls: BallState[]): boolean {
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b.pocketed) {
      if (b.dropProgress < 1) return true;
      continue;
    }
    if (
      Math.hypot(b.vx, b.vz) > 0.004 ||
      Math.hypot(b.wx, b.wy, b.wz) > 0.15
    ) {
      return true;
    }
  }
  return false;
}

function integrateQuaternion(b: BallState, dt: number): void {
  const wMag = Math.hypot(b.wx, b.wy, b.wz);
  if (wMag < 1e-6) return;

  const halfAngle = 0.5 * wMag * dt;
  const s = Math.sin(halfAngle) / wMag;
  const dqW = Math.cos(halfAngle);
  const dqX = b.wx * s;
  const dqY = b.wy * s;
  const dqZ = b.wz * s;

  // q_new = dq * q
  const nx = dqW * b.qx + dqX * b.qw + dqY * b.qz - dqZ * b.qy;
  const ny = dqW * b.qy - dqX * b.qz + dqY * b.qw + dqZ * b.qx;
  const nz = dqW * b.qz + dqX * b.qy - dqY * b.qx + dqZ * b.qw;
  const nw = dqW * b.qw - dqX * b.qx - dqY * b.qy - dqZ * b.qz;

  const norm = Math.hypot(nx, ny, nz, nw) || 1;
  b.qx = nx / norm;
  b.qy = ny / norm;
  b.qz = nz / norm;
  b.qw = nw / norm;
}

function stepSingleBallMotion(b: BallState, dt: number): void {
  const R = BALL_RADIUS;

  if (b.pocketed) {
    if (b.dropProgress < 1) {
      b.dropProgress = Math.min(1, b.dropProgress + dt * 3.8);
    }
    return;
  }

  // Advance position
  b.x += b.vx * dt;
  b.z += b.vz * dt;

  // Cloth contact slip velocity: v_slip = v + omega x (0, -R, 0) = (vx + R*wz, vz - R*wx)
  const slipX = b.vx + R * b.wz;
  const slipZ = b.vz - R * b.wx;
  const slipMag = Math.hypot(slipX, slipZ);

  if (slipMag > 0.008) {
    // Sliding phase: friction opposes slip velocity
    const ux = -slipX / slipMag;
    const uz = -slipZ / slipMag;

    // Total slip reduction rate is 3.5 * mu_s * g
    const maxSlideTime = slipMag / (3.5 * MU_SLIDE * GRAVITY);
    const slideDt = Math.min(dt, maxSlideTime);

    b.vx += MU_SLIDE * GRAVITY * ux * slideDt;
    b.vz += MU_SLIDE * GRAVITY * uz * slideDt;

    // Torque tau = (0,-R,0) x F => alpha = (5 * mu_s * g / (2 * R)) * (-uz, 0, ux)
    const alphaMag = (5 * MU_SLIDE * GRAVITY) / (2 * R);
    b.wx += -uz * alphaMag * slideDt;
    b.wz += ux * alphaMag * slideDt;

    // If slip resolved within this substep, snap to pure roll for remainder
    if (slideDt < dt) {
      b.wx = b.vz / R;
      b.wz = -b.vx / R;
      const remDt = dt - slideDt;
      const spd = Math.hypot(b.vx, b.vz);
      const decel = MU_ROLL * GRAVITY * remDt;
      if (spd <= decel) {
        b.vx = 0;
        b.vz = 0;
        b.wx = 0;
        b.wz = 0;
      } else {
        const scale = (spd - decel) / spd;
        b.vx *= scale;
        b.vz *= scale;
        b.wx = b.vz / R;
        b.wz = -b.vx / R;
      }
    }
  } else {
    // Rolling phase
    const spd = Math.hypot(b.vx, b.vz);
    const decel = MU_ROLL * GRAVITY * dt;
    if (spd <= decel) {
      b.vx = 0;
      b.vz = 0;
      b.wx = 0;
      b.wz = 0;
    } else {
      const scale = (spd - decel) / spd;
      b.vx *= scale;
      b.vz *= scale;
      b.wx = b.vz / R;
      b.wz = -b.vx / R;
    }
  }

  // Vertical sidespin (english) decay
  if (Math.abs(b.wy) > 1e-4) {
    const spinDecel = ((5 * MU_SPIN * GRAVITY) / (2 * R)) * dt;
    if (Math.abs(b.wy) <= spinDecel) {
      b.wy = 0;
    } else {
      b.wy -= Math.sign(b.wy) * spinDecel;
    }
  }

  integrateQuaternion(b, dt);
}

function resolveBallBallCollision(
  a: BallState,
  b: BallState,
  enableThrow: boolean,
  events?: ShotEvents,
  trackedTargetId?: number | null
): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const distSq = dx * dx + dz * dz;
  const minDist = 2 * BALL_RADIUS;

  if (distSq >= minDist * minDist || distSq < 1e-12) return false;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const nz = dz / dist;

  // Separate overlap evenly
  const overlap = minDist - dist;
  a.x -= nx * overlap * 0.5;
  a.z -= nz * overlap * 0.5;
  b.x += nx * overlap * 0.5;
  b.z += nz * overlap * 0.5;

  // Relative velocity along normal (positive means approaching)
  const rvx = a.vx - b.vx;
  const rvz = a.vz - b.vz;
  const vn = rvx * nx + rvz * nz;
  if (vn <= 0) return false;

  // Normal impulse (unit equal mass)
  const jn = ((1 + RESTITUTION_BALL) * vn) / 2;
  a.vx -= jn * nx;
  a.vz -= jn * nz;
  b.vx += jn * nx;
  b.vz += jn * nz;

  // Tangential friction -> Collision-Induced Throw (CIT) & Spin-Induced Throw (SIT)
  if (enableThrow) {
    const R = BALL_RADIUS;
    // Tangent unit vector in XZ plane: t = (-nz, nx)
    const tx = -nz;
    const tz = nx;

    // Relative tangential surface velocity at contact point:
    // At +R*n on A, omega_y x (+R*n) = -R*wy_A * t
    // At -R*n on B, omega_y x (-R*n) = +R*wy_B * t
    // Relative surface vel (A - B) along t: (vA - vB).t - R*(wy_A + wy_B)
    const vtRel = rvx * tx + rvz * tz - R * (a.wy + b.wy);

    const muBB = ballBallFriction(vn);
    // Effective tangential impulse denominator for two identical solid spheres is 7/2
    const maxJt = muBB * jn;
    const jt = Math.max(-maxJt, Math.min(maxJt, (2 * vtRel) / 7));

    a.vx -= jt * tx;
    a.vz -= jt * tz;
    b.vx += jt * tx;
    b.vz += jt * tz;

    // Spin transfer around Y axis (conservation of angular momentum)
    // Torque on A from -jt*t at +R*n gives + (5/(2R)) * jt around +Y
    const dWy = (5 * jt) / (2 * R);
    a.wy += dWy;
    b.wy += dWy;
  }

  // Record first cue-ball contact event
  if (events && events.firstHitBallId === null) {
    const cue = a.id === 0 ? a : b.id === 0 ? b : null;
    const obj = a.id === 0 ? b : b.id === 0 ? a : null;
    if (cue && obj) {
      events.firstHitBallId = obj.id;
      events.firstContactCuePos = { x: cue.x, z: cue.z };
      events.firstContactObjPos = { x: obj.x, z: obj.z };
      if (trackedTargetId === undefined || trackedTargetId === null || obj.id === trackedTargetId) {
        events.firstObjDepartureAngle = Math.atan2(obj.vz, obj.vx);
      }
    }
  }

  return true;
}

function resolveCushionCollisions(
  b: BallState,
  table: TableGeometry,
  events?: ShotEvents
): void {
  const R = BALL_RADIUS;

  for (let i = 0; i < table.segments.length; i++) {
    const seg = table.segments[i];
    const abx = seg.bx - seg.ax;
    const abz = seg.bz - seg.az;
    const abLenSq = abx * abx + abz * abz;
    if (abLenSq < 1e-12) continue;

    let t = ((b.x - seg.ax) * abx + (b.z - seg.az) * abz) / abLenSq;
    t = Math.max(0, Math.min(1, t));

    const px = seg.ax + t * abx;
    const pz = seg.az + t * abz;
    const dx = b.x - px;
    const dz = b.z - pz;
    const distSq = dx * dx + dz * dz;

    if (distSq < R * R && distSq > 1e-12) {
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const nz = dz / dist;

      // Push out of cushion
      b.x = px + nx * R;
      b.z = pz + nz * R;

      // Normal velocity (negative means moving into rail)
      const vn = b.vx * nx + b.vz * nz;
      if (vn < 0) {
        const jn = -(1 + RESTITUTION_CUSHION) * vn;
        b.vx += jn * nx;
        b.vz += jn * nz;

        // Cushion tangential friction & running/reverse english
        const tx = -nz;
        const tz = nx;
        // Contact point on ball is -R*n.
        // Surface velocity from wy at -R*n: (0, wy, 0) x (-R*nx, 0, -R*nz) = (-R*wy*nz, 0, R*wy*nx) = +R*wy*t
        const vtSurface = b.vx * tx + b.vz * tz + R * b.wy;
        const maxJt = MU_CUSHION * jn;
        const jt = Math.max(-maxJt, Math.min(maxJt, (2 * vtSurface) / 7));

        b.vx -= jt * tx;
        b.vz -= jt * tz;
        b.wy -= (5 * jt) / (2 * R);

        // Dampen perpendicular rolling spin slightly on rail bounce
        b.wx *= 0.85;
        b.wz *= 0.85;

        if (events) {
          if (seg.isJaw) events.jawHits += 1;
          else events.railHits += 1;
        }
      }
    }
  }
}

function checkPockets(
  b: BallState,
  table: TableGeometry,
  events?: ShotEvents
): void {
  if (b.pocketed) return;

  for (let i = 0; i < table.pockets.length; i++) {
    const p = table.pockets[i];
    const dx = b.x - p.dropX;
    const dz = b.z - p.dropZ;
    if (dx * dx + dz * dz < p.dropRadius * p.dropRadius) {
      b.pocketed = true;
      b.pocketId = p.id;
      b.dropProgress = 0;
      b.vx = 0;
      b.vz = 0;
      b.wx = 0;
      b.wy = 0;
      b.wz = 0;
      // Pull toward pocket center slightly for clean visual drop
      b.x = b.x * 0.45 + p.dropX * 0.55;
      b.z = b.z * 0.45 + p.dropZ * 0.55;

      if (events) {
        if (b.id === 0) {
          events.cueScratched = true;
        } else {
          events.pocketedIds.push(b.id);
        }
      }
      return;
    }
  }
}

/**
 * Advances simulation by `deltaSec` using fixed 480Hz sub-stepping.
 */
export function stepPhysics(
  balls: BallState[],
  table: TableGeometry,
  deltaSec: number,
  enableThrow: boolean,
  events?: ShotEvents,
  trackedTargetId?: number | null
): void {
  const clampedDelta = Math.min(deltaSec, 0.05);
  const steps = Math.max(1, Math.round(clampedDelta / PHYSICS_SUBSTEP));
  const dt = clampedDelta / steps;

  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < balls.length; i++) {
      stepSingleBallMotion(balls[i], dt);
    }

    // Ball-to-ball collisions (2 solver passes for tight clusters / racks)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < balls.length; i++) {
        if (balls[i].pocketed) continue;
        for (let j = i + 1; j < balls.length; j++) {
          if (balls[j].pocketed) continue;
          resolveBallBallCollision(
            balls[i],
            balls[j],
            enableThrow,
            events,
            trackedTargetId
          );
        }
      }
    }

    // Cushions & pockets
    for (let i = 0; i < balls.length; i++) {
      if (balls[i].pocketed) continue;
      checkPockets(balls[i], table, events);
      if (!balls[i].pocketed) {
        resolveCushionCollisions(balls[i], table, events);
      }
    }
  }

  // Record sparse trace points for post-shot path overlay
  if (events) {
    const cue = balls.find((b) => b.id === 0);
    if (cue && !cue.pocketed) {
      const last = events.cuePath[events.cuePath.length - 1];
      if (!last || Math.hypot(cue.x - last.x, cue.z - last.z) > 0.015) {
        events.cuePath.push({ x: cue.x, z: cue.z });
      }
    }
    if (trackedTargetId !== undefined && trackedTargetId !== null) {
      const tgt = balls.find((b) => b.id === trackedTargetId);
      if (tgt && !tgt.pocketed) {
        const last = events.targetPath[events.targetPath.length - 1];
        if (!last || Math.hypot(tgt.x - last.x, tgt.z - last.z) > 0.015) {
          events.targetPath.push({ x: tgt.x, z: tgt.z });
        }
      }
    }
  }
}

/**
 * Headless fast-forward simulation (used for Throw compensation solver & unit tests).
 */
export function simulateShotHeadless(
  initialBalls: BallState[],
  table: TableGeometry,
  shot: ShotInput,
  trackedTargetId: number | null = null,
  maxSeconds = 8.0
): { balls: BallState[]; events: ShotEvents } {
  const balls = cloneBalls(initialBalls);
  const cue = balls.find((b) => b.id === 0);
  const events = createEmptyShotEvents();
  if (!cue || cue.pocketed) return { balls, events };

  strikeCueBall(cue, shot);

  const frameDt = 1 / 60;
  let elapsed = 0;
  while (elapsed < maxSeconds && areBallsMoving(balls)) {
    stepPhysics(balls, table, frameDt, shot.enableThrow, events, trackedTargetId);
    elapsed += frameDt;
  }

  return { balls, events };
}
