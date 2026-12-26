export type TableSize = '7ft' | '9ft';
export type PocketDifficulty = 'standard' | 'brunswick' | 'tight';
export type ShaftType = 'wood' | 'low-deflection';
export type CameraMode = 'queue' | 'standing' | 'contact' | 'topdown' | 'pocket';
export type TrainingMode = 'learn' | 'guided' | 'blind' | 'quiz' | 'free';
export type AimingSystem = 'svb' | 'ghost' | 'both';
export type StancePreset = 'low' | 'medium' | 'upright' | 'custom';

// Exact WPA / Aramith Pool Specifications (SI meters & kilograms)
export const BALL_DIAMETER = 0.05715; // 2.25 inches = 57.15 mm
export const BALL_RADIUS = BALL_DIAMETER / 2; // 0.028575 m
export const BALL_MASS = 0.17; // 6 oz = 170 g
export const TABLE_HEIGHT = 0.79; // 31.1 inches standard slate height

// Realistic pool physics constants (Simonis 860 worsted cloth + Aramith balls)
export const GRAVITY = 9.81;
export const MU_SLIDE = 0.2; // Sliding friction on cloth
export const MU_ROLL = 0.012; // Rolling resistance on cloth
export const MU_SPIN = 0.022; // Vertical sidespin decay factor
export const RESTITUTION_BALL = 0.93; // Ball-to-ball restitution
export const RESTITUTION_CUSHION = 0.8; // Cushion rail restitution
export const MU_CUSHION = 0.16; // Cushion tangential friction (english response)
export const MAX_TIP_OFFSET_RATIO = 0.5; // Miscue limit at 0.5 * R

export const PHYSICS_SUBSTEP = 1 / 480; // 480 Hz deterministic simulation

export interface TableSpec {
  id: TableSize;
  label: string;
  shortLabel: string;
  length: number; // Playing surface length along X (m)
  width: number; // Playing surface width along Z (m)
}

export const TABLE_SPECS: Record<TableSize, TableSpec> = {
  '7ft': {
    id: '7ft',
    label: '7-ft Barbox (198 × 99 cm)',
    shortLabel: '7-ft',
    length: 1.9812, // 78 inches
    width: 0.9906, // 39 inches
  },
  '9ft': {
    id: '9ft',
    label: '9-ft Tournament (254 × 127 cm)',
    shortLabel: '9-ft',
    length: 2.54, // 100 inches
    width: 1.27, // 50 inches
  },
};

export interface PocketSpec {
  id: PocketDifficulty;
  label: string;
  cornerMouth: number; // m
  sideMouth: number; // m
}

export const POCKET_SPECS: Record<PocketDifficulty, PocketSpec> = {
  standard: {
    id: 'standard',
    label: 'League / Generous (4.75″)',
    cornerMouth: 0.12065, // 4.75 in (12.1 cm)
    sideMouth: 0.13018, // 5.125 in (13.0 cm)
  },
  brunswick: {
    id: 'brunswick',
    label: 'Brunswick / WPA (4.5″)',
    cornerMouth: 0.1143, // 4.50 in (11.4 cm = exact 2.0 balls)
    sideMouth: 0.12383, // 4.875 in (12.4 cm)
  },
  tight: {
    id: 'tight',
    label: 'Pro-Cut / Tight (4.25″)',
    cornerMouth: 0.10795, // 4.25 in (10.8 cm = 1.89 balls)
    sideMouth: 0.11748, // 4.625 in (11.7 cm)
  },
};

export interface ShaftSpec {
  id: ShaftType;
  label: string;
  shortLabel: string;
  tipDiameter: number; // m
  buttDiameter: number; // m
  squirtFactor: number; // radians at max horizontal tip offset (tipX = ±1)
  colorHex: string;
}

export const SHAFT_SPECS: Record<ShaftType, ShaftSpec> = {
  wood: {
    id: 'wood',
    label: 'McDermott Lucky L10 (13 mm Hardrock Maple)',
    shortLabel: 'McDermott L10',
    tipDiameter: 0.013, // Exact 13.0 mm medium leather tip
    buttDiameter: 0.032, // Exact 32 mm lower butt collar
    squirtFactor: 0.044, // ~2.5° max deflection (traditional solid Hardrock Maple + 26 mm ferrule)
    colorHex: '#e6cb9c',
  },
  'low-deflection': {
    id: 'low-deflection',
    label: 'Low-Deflection / Carbon (12.0 mm)',
    shortLabel: 'Carbon LD',
    tipDiameter: 0.012,
    buttDiameter: 0.0315,
    squirtFactor: 0.015, // ~0.86° max deflection
    colorHex: '#1b1f27',
  },
};

export interface PlayerProfile {
  heightCm: number; // Default 185 cm
  stancePreset: StancePreset;
  eyeHeightAboveCueCm: number; // Vertical height of eye above cue line (cm)
  eyeDistanceBehindCueBallCm: number; // Horizontal distance behind cue ball (cm)
  eyeLateralOffsetMm: number; // Dominant eye offset (-20..+20 mm)
  fovDeg: number; // Vertical camera FOV (32..55 deg)
  shaftType: ShaftType;
  enableThrow: boolean;
  enableSquirt: boolean;
  showMeaslesDots: boolean;
  showShaftGuides: boolean; // 13mm McDermott shaft-edge comparison vs Ghost Ball
  aimingSystem: AimingSystem; // 'svb' (Edge of Shaft / Cue Ball), 'ghost', or 'both'
  showCuePathPreview: boolean; // Full cue-ball deflection/spin path preview
  showPositionZone: boolean; // Green 9-Ball target leave zone on cloth
  showShotTraces: boolean; // Post-shot cue & object ball path traces on cloth
  soundEnabled: boolean; // Realistic Web Audio billiard acoustics
}

export const DEFAULT_PLAYER_PROFILE: PlayerProfile = {
  heightCm: 185,
  stancePreset: 'medium',
  eyeHeightAboveCueCm: 16,
  eyeDistanceBehindCueBallCm: 64,
  eyeLateralOffsetMm: 0,
  fovDeg: 40,
  shaftType: 'wood',
  enableThrow: true,
  enableSquirt: true,
  showMeaslesDots: true,
  showShaftGuides: false,
  aimingSystem: 'svb',
  showCuePathPreview: true,
  showPositionZone: false,
  showShotTraces: false,
  soundEnabled: true,
};

export const STANCE_PRESETS: Record<
  Exclude<StancePreset, 'custom'>,
  { label: string; eyeHeightCm: number; eyeDistCm: number; desc: string }
> = {
  low: {
    label: 'Low (Chin on Cue)',
    eyeHeightCm: 10,
    eyeDistCm: 58,
    desc: 'Snooker / modern pool stance, very low sightline',
  },
  medium: {
    label: 'Medium (Standard)',
    eyeHeightCm: 16,
    eyeDistCm: 64,
    desc: 'Balanced pool stance for 185 cm player height',
  },
  upright: {
    label: 'Upright',
    eyeHeightCm: 26,
    eyeDistCm: 72,
    desc: 'More table overview, steeper viewing angle',
  },
};

// Official 9-Ball colors (1-8 solid, 9 yellow stripe)
export const BALL_COLORS: Record<number, { color: string; stripe: boolean; name: string }> = {
  0: { color: '#f8f5ec', stripe: false, name: 'Cue Ball' },
  1: { color: '#facc15', stripe: false, name: '1 (Yellow)' },
  2: { color: '#2563eb', stripe: false, name: '2 (Blue)' },
  3: { color: '#dc2626', stripe: false, name: '3 (Red)' },
  4: { color: '#7c3aed', stripe: false, name: '4 (Purple)' },
  5: { color: '#ea580c', stripe: false, name: '5 (Orange)' },
  6: { color: '#15803d', stripe: false, name: '6 (Green)' },
  7: { color: '#7f1d1d', stripe: false, name: '7 (Maroon)' },
  8: { color: '#111827', stripe: false, name: '8 (Black)' },
  9: { color: '#eab308', stripe: true, name: '9 (Yellow Stripe)' },
};

export function standingEyeHeightAboveSlate(heightCm: number): number {
  // Human eye height is ~11 cm below crown of head; subtract slate height (0.79 m)
  const eyeFromFloorM = Math.max(1.3, heightCm / 100 - 0.11);
  return Math.max(0.45, eyeFromFloorM - TABLE_HEIGHT);
}
