import {
  POCKET_SPECS,
  PocketDifficulty,
  TABLE_SPECS,
  TableSize,
} from './constants';

export type PocketId = 'TL' | 'TM' | 'TR' | 'BL' | 'BM' | 'BR';

export interface CushionSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  isJaw: boolean;
}

export interface PocketGeometry {
  id: PocketId;
  label: string;
  isCorner: boolean;
  aimX: number; // Ideal Ghost-Ball aim target point in pocket throat
  aimZ: number;
  dropX: number; // Pocket well drop center
  dropZ: number;
  dropRadius: number;
  mouthCenterX: number;
  mouthCenterZ: number;
}

export interface TableGeometry {
  size: TableSize;
  difficulty: PocketDifficulty;
  length: number;
  width: number;
  halfL: number;
  halfW: number;
  cornerMouth: number;
  sideMouth: number;
  pockets: PocketGeometry[];
  segments: CushionSegment[];
}

export function buildTableGeometry(
  size: TableSize,
  difficulty: PocketDifficulty
): TableGeometry {
  const spec = TABLE_SPECS[size];
  const pSpec = POCKET_SPECS[difficulty];
  const halfL = spec.length / 2;
  const halfW = spec.width / 2;

  const cornerMouth = pSpec.cornerMouth;
  const sideMouth = pSpec.sideMouth;

  // Distance along each rail from exact corner intersection to the pocket knuckle
  const dC = cornerMouth / Math.SQRT2;
  const halfS = sideMouth / 2;

  // Jaw facing length extending into pocket throat
  const jawLen = 0.082;
  // Standard WPA corner jaw angle = 142 deg from rail => 38 deg outward off rail line
  const cRad = (38 * Math.PI) / 180;
  // Standard WPA side jaw angle = 104 deg from rail => 76 deg outward off rail line
  const sRad = (76 * Math.PI) / 180;

  const segments: CushionSegment[] = [];

  // 1. Top long rail (-Z): two straight rail sections split by top middle pocket
  segments.push(
    { ax: -halfL + dC, az: -halfW, bx: -halfS, bz: -halfW, isJaw: false },
    { ax: halfS, az: -halfW, bx: halfL - dC, bz: -halfW, isJaw: false }
  );

  // 2. Bottom long rail (+Z)
  segments.push(
    { ax: -halfL + dC, az: halfW, bx: -halfS, bz: halfW, isJaw: false },
    { ax: halfS, az: halfW, bx: halfL - dC, bz: halfW, isJaw: false }
  );

  // 3. Left short rail (Head rail, -X)
  segments.push({
    ax: -halfL,
    az: -halfW + dC,
    bx: -halfL,
    bz: halfW - dC,
    isJaw: false,
  });

  // 4. Right short rail (Foot rail, +X)
  segments.push({
    ax: halfL,
    az: -halfW + dC,
    bx: halfL,
    bz: halfW - dC,
    isJaw: false,
  });

  // Helper to add angled corner jaws at (sx * halfL, sz * halfW)
  const addCornerJaws = (sx: number, sz: number) => {
    // Knuckle on long rail (at z = sz * halfW)
    const lx = sx * (halfL - dC);
    const lz = sz * halfW;
    segments.push({
      ax: lx,
      az: lz,
      bx: lx + sx * Math.cos(cRad) * jawLen,
      bz: lz + sz * Math.sin(cRad) * jawLen,
      isJaw: true,
    });

    // Knuckle on short rail (at x = sx * halfL)
    const ex = sx * halfL;
    const ez = sz * (halfW - dC);
    segments.push({
      ax: ex,
      az: ez,
      bx: ex + sx * Math.sin(cRad) * jawLen,
      bz: ez + sz * Math.cos(cRad) * jawLen,
      isJaw: true,
    });
  };

  addCornerJaws(-1, -1); // TL
  addCornerJaws(1, -1); // TR
  addCornerJaws(-1, 1); // BL
  addCornerJaws(1, 1); // BR

  // Helper to add angled side pocket jaws at (0, sz * halfW)
  const addSideJaws = (sz: number) => {
    const z0 = sz * halfW;
    // Left knuckle of side pocket
    segments.push({
      ax: -halfS,
      az: z0,
      bx: -halfS + Math.cos(sRad) * jawLen,
      bz: z0 + sz * Math.sin(sRad) * jawLen,
      isJaw: true,
    });
    // Right knuckle of side pocket
    segments.push({
      ax: halfS,
      az: z0,
      bx: halfS - Math.cos(sRad) * jawLen,
      bz: z0 + sz * Math.sin(sRad) * jawLen,
      isJaw: true,
    });
  };

  addSideJaws(-1); // TM
  addSideJaws(1); // BM

  // Authentic Brunswick Gold Crown shelf depth & drop-hole radius:
  // Corner hole (~10.4 cm on 4.5" table) sits recessed behind the 142° jaw throat;
  // Side hole (~10.9 cm) sits deeper in the rail so it barely notches (~1 cm) into the slate.
  const cornerDropOffset = 0.024;
  const cornerDropRadius = cornerMouth * 0.455;
  const sideDropOffset = 0.045;
  const sideDropRadius = sideMouth * 0.44;

  const makeCornerPocket = (
    id: PocketId,
    label: string,
    sx: number,
    sz: number
  ): PocketGeometry => ({
    id,
    label,
    isCorner: true,
    aimX: sx * (halfL - dC * 0.18),
    aimZ: sz * (halfW - dC * 0.18),
    dropX: sx * (halfL + cornerDropOffset),
    dropZ: sz * (halfW + cornerDropOffset),
    dropRadius: cornerDropRadius,
    mouthCenterX: sx * (halfL - dC * 0.5),
    mouthCenterZ: sz * (halfW - dC * 0.5),
  });

  const makeSidePocket = (
    id: PocketId,
    label: string,
    sz: number
  ): PocketGeometry => ({
    id,
    label,
    isCorner: false,
    aimX: 0,
    aimZ: sz * (halfW + 0.015),
    dropX: 0,
    dropZ: sz * (halfW + sideDropOffset),
    dropRadius: sideDropRadius,
    mouthCenterX: 0,
    mouthCenterZ: sz * halfW,
  });

  const pockets: PocketGeometry[] = [
    makeCornerPocket('TL', 'Ecktasche Links Oben', -1, -1),
    makeSidePocket('TM', 'Mittelloch Oben', -1),
    makeCornerPocket('TR', 'Ecktasche Rechts Oben', 1, -1),
    makeCornerPocket('BL', 'Ecktasche Links Unten', -1, 1),
    makeSidePocket('BM', 'Mittelloch Unten', 1),
    makeCornerPocket('BR', 'Ecktasche Rechts Unten', 1, 1),
  ];

  return {
    size,
    difficulty,
    length: spec.length,
    width: spec.width,
    halfL,
    halfW,
    cornerMouth,
    sideMouth,
    pockets,
    segments,
  };
}
