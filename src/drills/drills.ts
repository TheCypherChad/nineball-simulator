import { BALL_RADIUS } from '../physics/constants';
import { BallState, createBall, simulateShotHeadless } from '../physics/engine';
import { PocketId, TableGeometry } from '../physics/geometry';
import {
  computeAimAnalysis,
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
  category: 'Basis' | 'Schnitt' | 'Bande' | '9-Ball';
  difficulty: 'Leicht' | 'Mittel' | 'Schwer';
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
  all: 'Alle Winkel',
  medium: 'Mittel (15–35°)',
  thin: 'Dünn (40–65°)',
  long: 'Lange Bälle',
  rail: 'Nah an Bande',
};

export const BUILTIN_DRILLS: DrillDefinition[] = [
  {
    id: 'half-ball-classic',
    name: '30° Halber Ball (Klassiker)',
    category: 'Schnitt',
    difficulty: 'Leicht',
    description:
      'Der wichtigste Referenzwinkel im Pool: Halber-Ball-Treffer ins rechte obere Eckloch mit Ablage-Zone in der Tischmitte.',
    tip: 'Tipp: Schau erst mit Kamera „Kontakt“ (Taste 5) direkt vor die 1 Richtung Tasche, dann „Runter in den Stoß“!',
    targetPocketId: 'TR',
    targetBallId: 1,
    recommendedSpeed: 2.0,
    balls: [
      { id: 0, nx: -0.35, nz: 0.12 },
      { id: 1, nx: 0.36, nz: -0.18 },
    ],
    positionZone: { nx: 0.18, nz: 0.35, radiusM: 0.14, label: 'Ablage Mitte' },
  },
  {
    id: 'svb-video-arc',
    name: 'SVB 6-Stufen-Parcours: Kugel 1→6 nacheinander (0°–52°)',
    category: 'Schnitt',
    difficulty: 'Mittel',
    description:
      'Deine 6 lückenlosen Stufen nacheinander (1→6): Immer nur 1 Kugel sichtbar, Weiße legt sich nach jedem Stoß automatisch wieder an den Start!',
    tip: 'Stufe 1 (1°): Center → Contact Point.',
    targetPocketId: 'TR',
    targetBallId: 1,
    recommendedSpeed: 2.0,
    balls: [
      { id: 0, nx: -0.44, nz: 0.24 },
      { id: 1, nx: 0.18, nz: -0.32 },
    ],
    sequenceSteps: [
      {
        label: 'Stufe 1 · Center → Contact Point',
        tip: 'Kugel 1/6 (~1°): Stufe 1 – Center → blauer Contact Point.',
        targetBallId: 1,
        targetPocketId: 'TR',
        balls: [
          { id: 0, nx: -0.44, nz: 0.24 },
          { id: 1, nx: 0.18, nz: -0.32 },
        ],
      },
      {
        label: 'Stufe 2 · Linke Kante → Contact Point',
        tip: 'Kugel 2/6 (~10°): Stufe 2 – Linke Ferrule-Kante → blauer Contact Point.',
        targetBallId: 2,
        targetPocketId: 'TR',
        balls: [
          { id: 0, nx: -0.44, nz: 0.24 },
          { id: 2, nx: 0.26, nz: -0.23 },
        ],
      },
      {
        label: 'Stufe 3 · Rechte Kante → Außenkante',
        tip: 'Kugel 3/6 (~21°): Stufe 3 – Rechte Ferrule-Kante bündig an die rechte Außenkante.',
        targetBallId: 3,
        targetPocketId: 'TR',
        balls: [
          { id: 0, nx: -0.44, nz: 0.24 },
          { id: 3, nx: 0.34, nz: -0.14 },
        ],
      },
      {
        label: 'Stufe 4 · Center → Außenkante',
        tip: 'Kugel 4/6 (~28°): Stufe 4 – Center (Queue-Mitte) direkt auf die rechte Außenkante.',
        targetBallId: 4,
        targetPocketId: 'TR',
        balls: [
          { id: 0, nx: -0.44, nz: 0.24 },
          { id: 4, nx: 0.395, nz: -0.075 },
        ],
      },
      {
        label: 'Stufe 5 · Linke Kante → Außenkante',
        tip: 'Kugel 5/6 (~37°): Stufe 5 – Linke Ferrule-Kante bündig an die rechte Außenkante.',
        targetBallId: 5,
        targetPocketId: 'TR',
        balls: [
          { id: 0, nx: -0.44, nz: 0.24 },
          { id: 5, nx: 0.46, nz: 0.01 },
        ],
      },
      {
        label: 'Stufe 6 · Weißen-Kante (>38°)',
        tip: 'Kugel 6/6 (~52°): Stufe 6 – Pinke Innenkante der Weißen (Überlappung).',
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
    name: 'SVB Stufe 1/3: Klein (< 10°) – Mitte → Kontaktpunkt',
    category: 'Basis',
    difficulty: 'Leicht',
    description:
      'Video-Kapitel „Low angle“ (~7°): Kontaktpunkt holen (Taste 5), hinter den Ball stehen, Queue-Mitte auf Kontaktpunkt ausrichten, kurz stoppen, dann schwingen.',
    tip: 'SVB Stufe 1 (<10°): Im Video „Queue-Mitte → blauer Kontaktpunkt“ (exakt bei 7°: linke Ferrule-Kante auf Kugel-Mitte).',
    targetPocketId: 'TR',
    targetBallId: 1,
    recommendedSpeed: 1.9,
    balls: [
      { id: 0, nx: -0.28, nz: 0.28 },
      { id: 1, nx: 0.34, nz: -0.26 },
    ],
    positionZone: { nx: 0.22, nz: -0.18, radiusM: 0.14, label: 'Stun-Ablage' },
  },
  {
    id: 'svb-stage-2-medium',
    name: 'SVB Stufe 2/3: Mittel (~29°) – Mitte → Außenkante',
    category: 'Schnitt',
    difficulty: 'Leicht',
    description:
      'Video-Kapitel „Medium angle“: Der wichtigste SVB-Anker – Queue-Mitte direkt durch die Weiße auf die rechte Außenkante der 1.',
    tip: 'SVB Stufe 2 (~15–32°): Queue-Mitte direkt auf die rechte Außenkante! Erst nach dem Ausrichten Probeschwünge machen.',
    targetPocketId: 'TR',
    targetBallId: 1,
    recommendedSpeed: 1.9,
    balls: [
      { id: 0, nx: -0.32, nz: -0.2 },
      { id: 1, nx: 0.34, nz: -0.26 },
    ],
    positionZone: { nx: 0.18, nz: 0.32, radiusM: 0.15, label: 'Ablage Mitte' },
  },
  {
    id: 'svb-stage-3-steep',
    name: 'SVB Stufe 3/3: Steil (~38°) – Innenkante → Außenkante',
    category: 'Schnitt',
    difficulty: 'Mittel',
    description:
      'Video-Kapitel „Steep angle“: Perfekt kalibriert auf dein 13-mm-McDermott-L10 – Queue bleibt mittig auf der Weißen, linke Ferrule-Kante liegt bündig an der rechten Außenkante!',
    tip: 'SVB Stufe 3 (~38°): Linke Kante deiner 13-mm-Ferrule bündig an die rechte Außenkante (NICHT auf den blauen Kontaktpunkt!).',
    targetPocketId: 'TR',
    targetBallId: 1,
    recommendedSpeed: 1.9,
    balls: [
      { id: 0, nx: -0.44, nz: 0.24 },
      { id: 1, nx: 0.46, nz: 0.01 },
    ],
    positionZone: { nx: 0.42, nz: 0.22, radiusM: 0.16, label: 'Ablage Fußbande' },
  },
  {
    id: 'long-straight',
    name: 'Langer gerader Ball',
    category: 'Basis',
    difficulty: 'Mittel',
    description:
      'Über fast die gesamte Tischlänge ins Eckloch. Entlarvt sofort jeden minimalen Zielfehler.',
    tip: 'Nutze leichten Tiefstoß (Stun), damit die Weiße sauber stehen bleibt und nicht mit in die Tasche läuft.',
    targetPocketId: 'TR',
    targetBallId: 9,
    recommendedSpeed: 2.2,
    balls: [
      { id: 0, nx: -0.72, nz: 0.35 },
      { id: 9, nx: 0.32, nz: -0.35 },
    ],
    positionZone: { nx: 0.15, nz: -0.22, radiusM: 0.15, label: 'Stun-Stop' },
  },
  {
    id: 'thin-corner-cut',
    name: 'Dünner Schnitt ins Eckloch (~55°)',
    category: 'Schnitt',
    difficulty: 'Schwer',
    description:
      'Klassischer Fehlschuss im 9-Ball: dünner 1/4- bis 1/8-Ball-Treffer. Hier zeigt sich auch der Throw-Effekt deutlich.',
    tip: 'Vergleiche den geometrischen Ghost Ball mit der gelben Throw-Linie – und teste den 13 mm Shaft-Vergleich!',
    targetPocketId: 'TR',
    targetBallId: 2,
    recommendedSpeed: 1.8,
    balls: [
      { id: 0, nx: -0.25, nz: -0.58 },
      { id: 2, nx: 0.56, nz: -0.36 },
    ],
    positionZone: { nx: 0.62, nz: 0.12, radiusM: 0.16, label: 'Ablage Fußbande' },
  },
  {
    id: 'side-pocket-cut',
    name: 'Winkel ins Mittelloch',
    category: 'Schnitt',
    difficulty: 'Mittel',
    description:
      'Mittellöcher haben einen engen Einlaufwinkel – schon kleine Ungenauigkeiten lassen den Ball an der Ecke klappern.',
    tip: 'Prüfe erst in der Kontakt-View (Taste 5) den exakten Treffpunkt Richtung Mittelloch.',
    targetPocketId: 'TM',
    targetBallId: 3,
    recommendedSpeed: 1.7,
    balls: [
      { id: 0, nx: -0.58, nz: 0.25 },
      { id: 3, nx: -0.14, nz: -0.38 },
    ],
    positionZone: { nx: 0.22, nz: -0.12, radiusM: 0.15, label: 'Ablage Mitte' },
  },
  {
    id: 'rail-cut-shot',
    name: 'Objektball nah an der Bande',
    category: 'Bande',
    difficulty: 'Schwer',
    description:
      'Die 4 liegt nur wenige Zentimeter vor der langen Bande – zu dick trifft die Bande, zu dünn verfehlt das Eckloch.',
    tip: 'Nutze die Kontakt-View (Taste 5) um zu sehen, wie knapp die Bande wirklich am Ghost Ball liegt.',
    targetPocketId: 'TR',
    targetBallId: 4,
    recommendedSpeed: 1.9,
    balls: [
      { id: 0, nx: -0.45, nz: 0.08 },
      { id: 4, nx: 0.28, nz: -0.86 },
    ],
    positionZone: { nx: 0.35, nz: 0.05, radiusM: 0.16, label: 'Ablage Mitte' },
  },
  {
    id: 'back-angle-stretch',
    name: 'Diagonaler Schnitt über den Tisch',
    category: 'Schnitt',
    difficulty: 'Schwer',
    description:
      'Langer Weg vom Objektball zur Tasche – ideal um den Unterschied zwischen 7-ft und 9-ft zu spüren.',
    tip: 'Wechsle oben zwischen 7-ft und 9-ft und vergleiche, wie stark sich das Sichtbild verändert.',
    targetPocketId: 'BR',
    targetBallId: 5,
    recommendedSpeed: 2.3,
    balls: [
      { id: 0, nx: -0.52, nz: -0.42 },
      { id: 5, nx: 0.08, nz: -0.05 },
    ],
    positionZone: { nx: 0.25, nz: -0.45, radiusM: 0.16, label: 'Ablage Oben' },
  },
  {
    id: 'nineball-out-789',
    name: '9-Ball Endspiel (7 → 8 → 9)',
    category: '9-Ball',
    difficulty: 'Mittel',
    description:
      'Drei Bälle noch auf dem Tisch: 7 ins obere Eck, Ablage auf die 8, dann Matchball 9.',
    tip: 'Schalte die Laufweg-Vorschau ein und nutze Nachlauf/Rücklauf am Effet-Ball für die perfekte Ablage auf die 8!',
    targetPocketId: 'TR',
    targetBallId: 7,
    recommendedSpeed: 2.1,
    balls: [
      { id: 0, nx: -0.42, nz: 0.18 },
      { id: 7, nx: 0.25, nz: -0.34 },
      { id: 8, nx: 0.45, nz: 0.42 },
      { id: 9, nx: -0.48, nz: -0.46 },
    ],
    positionZone: { nx: 0.12, nz: 0.22, radiusM: 0.15, label: 'Position auf 8' },
  },
  {
    id: 'stun-draw-lab',
    name: 'Stun, Nachlauf & Rücklauf Labor',
    category: 'Basis',
    difficulty: 'Leicht',
    description:
      'Leichter Schnitt zum direkten Testen von Stun (90°-Linie), Nachlauf (Topspin) und Rücklauf (Draw) in die Zielzone.',
    tip: 'Verstelle den Treffpunkt an der Weißen und beobachte live die gekrümmte Laufweg-Vorschau!',
    targetPocketId: 'TR',
    targetBallId: 6,
    recommendedSpeed: 2.4,
    balls: [
      { id: 0, nx: -0.22, nz: 0.02 },
      { id: 6, nx: 0.42, nz: -0.22 },
    ],
    positionZone: { nx: -0.05, nz: 0.28, radiusM: 0.15, label: 'Draw-Zielzone' },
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
        label: 'Ablage-Zone',
      },
      tip: `Zufallsstoß (${RANDOM_FILTER_LABELS[filter]}): ~${Math.round(cutDeg)}° Schnitt in ${pocket.label}.`,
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
  ballIdOverride?: number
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
    tipY: stage === 1 ? -0.25 : 0, // Slight stun on straight shots to prevent scratch
    elevationDeg: 2,
    shaftType: 'wood' as const,
    enableThrow: true,
    enableSquirt: true,
  };

  for (let attempt = 0; attempt < 90; attempt++) {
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
    const cutSign = Math.random() > 0.5 ? 1 : -1;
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
        tip: `Stufe ${stage} (${meta.compactLabel}) · ~${analysis.fraction.cutAngleDeg.toFixed(0)}° Schnitt in ${pocket.label}.`,
      };
    }
  }

  // Deterministic fallback from the verified 6-step Parcours (guaranteed pottable & exact stage)
  const parcours = BUILTIN_DRILLS.find((d) => d.id === 'svb-video-arc')!;
  const fallbackStep = parcours.sequenceSteps![stage - 1];
  const mirrorZ = Math.random() > 0.5 ? -1 : 1;
  const fallbackPlacements: NormalizedBallPlacement[] = fallbackStep.balls.map((bp) => ({
    id: bp.id === 0 ? 0 : ballId,
    nx: bp.nx,
    nz: bp.nz * mirrorZ,
  }));
  const fallbackPocketId: PocketId = mirrorZ < 0 ? 'BR' : 'TR';
  const balls = instantiateNormalizedBalls(fallbackPlacements, table);
  return {
    balls,
    normalizedBalls: fallbackPlacements,
    targetPocketId: fallbackPocketId,
    targetBallId: ballId,
    cutAngleDeg: (meta.minDeg + meta.maxDeg) * 0.5,
    tip: `Stufe ${stage} (${meta.compactLabel}) in ${fallbackPocketId}.`,
  };
}

/**
 * Generates a 10-shot Focus Drill sequence for a single SVB stage (1..6) with varied positions,
 * pockets, and left/right cuts so the player trains the visual angle rather than one fixed spot.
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
    const shot = generateStageShot(table, stage, ballId);
    steps.push({
      label: `Stufe ${stage} · ${meta.compactLabel} (${Math.round(shot.cutAngleDeg)}°)`,
      tip: `Fokus ${i + 1}/${count}: ${meta.compactLabel} (~${Math.round(shot.cutAngleDeg)}°).`,
      targetBallId: shot.targetBallId,
      targetPocketId: shot.targetPocketId,
      balls: shot.normalizedBalls,
    });
  }
  return steps;
}

