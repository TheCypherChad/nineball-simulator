import { BALL_RADIUS } from '../physics/constants';
import { BallState, createBall } from '../physics/engine';
import { PocketId, TableGeometry } from '../physics/geometry';

export interface NormalizedBallPlacement {
  id: number; // 0 = cue, 1..9 = object
  nx: number; // -1 (left head rail) .. +1 (right foot rail)
  nz: number; // -1 (top rail) .. +1 (bottom rail)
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
  isCustom?: boolean;
}

export const BUILTIN_DRILLS: DrillDefinition[] = [
  {
    id: 'half-ball-classic',
    name: '30° Halber Ball (Klassiker)',
    category: 'Schnitt',
    difficulty: 'Leicht',
    description:
      'Der wichtigste Referenzwinkel im Pool: Exakter 1/2-Ball-Treffer ins rechte obere Eckloch.',
    tip: 'Bei 30° Schnitt zielt deine Weiße genau auf die linke Außenkante der 1 – ideal zum Kalibrieren deines Auges.',
    targetPocketId: 'TR',
    targetBallId: 1,
    recommendedSpeed: 2.0,
    balls: [
      { id: 0, nx: -0.35, nz: 0.12 },
      { id: 1, nx: 0.36, nz: -0.18 },
    ],
  },
  {
    id: 'long-straight',
    name: 'Langer gerader Ball',
    category: 'Basis',
    difficulty: 'Mittel',
    description:
      'Über fast die gesamte Tischlänge ins Eckloch. Entlarvt sofort jeden minimalen Zielfehler.',
    tip: 'Schalte in den Blind-Modus und prüfe, ob du systematisch leicht links oder rechts daneben zielst.',
    targetPocketId: 'TR',
    targetBallId: 9,
    recommendedSpeed: 2.2,
    balls: [
      { id: 0, nx: -0.72, nz: 0.35 },
      { id: 9, nx: 0.32, nz: -0.35 },
    ],
  },
  {
    id: 'thin-corner-cut',
    name: 'Dünner Schnitt ins Eckloch (~55°)',
    category: 'Schnitt',
    difficulty: 'Schwer',
    description:
      'Klassischer Fehlschuss im 9-Ball: dünner 1/4- bis 1/8-Ball-Treffer. Hier zeigt sich auch der Throw-Effekt deutlich.',
    tip: 'Vergleiche den geometrischen Ghost Ball mit der gelben Throw-Linie bei langsamem vs. mittlerem Tempo!',
    targetPocketId: 'TR',
    targetBallId: 2,
    recommendedSpeed: 1.8,
    balls: [
      { id: 0, nx: -0.25, nz: -0.58 },
      { id: 2, nx: 0.56, nz: -0.36 },
    ],
  },
  {
    id: 'side-pocket-cut',
    name: 'Winkel ins Mittelloch',
    category: 'Schnitt',
    difficulty: 'Mittel',
    description:
      'Mittellöcher haben einen steilen Einlaufwinkel – schon kleine Ungenauigkeiten lassen den Ball an der Ecke klappern.',
    tip: 'Wechsle kurz in die Taschen-Kamera (Taste 4), um zu sehen wie eng das Mittelloch aus diesem Winkel wirklich ist.',
    targetPocketId: 'TM',
    targetBallId: 3,
    recommendedSpeed: 1.7,
    balls: [
      { id: 0, nx: -0.58, nz: 0.25 },
      { id: 3, nx: -0.14, nz: -0.38 },
    ],
  },
  {
    id: 'rail-cut-shot',
    name: 'Objektball nah an der Bande',
    category: 'Bande',
    difficulty: 'Schwer',
    description:
      'Die 4 liegt nur wenige Zentimeter vor der langen Bande – zu dick trifft die Bande, zu dünn verfehlt das Eckloch.',
    tip: 'Nutze die Queue-View und prüfe mit dem Ghost Ball, wie knapp die Bande wirklich ist.',
    targetPocketId: 'TR',
    targetBallId: 4,
    recommendedSpeed: 1.9,
    balls: [
      { id: 0, nx: -0.45, nz: 0.08 },
      { id: 4, nx: 0.28, nz: -0.86 },
    ],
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
  },
  {
    id: 'nineball-out-789',
    name: '9-Ball Endspiel (7 → 8 → 9)',
    category: '9-Ball',
    difficulty: 'Mittel',
    description:
      'Drei Bälle noch auf dem Tisch: 7 ins obere Eck, Ablage auf die 8, dann Matchball 9.',
    tip: 'Nutze Nachlauf oder Rücklauf am Effet-Ball, um nach der 7 sauber auf die 8 zu stellen!',
    targetPocketId: 'TR',
    targetBallId: 7,
    recommendedSpeed: 2.1,
    balls: [
      { id: 0, nx: -0.42, nz: 0.18 },
      { id: 7, nx: 0.25, nz: -0.34 },
      { id: 8, nx: 0.45, nz: 0.42 },
      { id: 9, nx: -0.48, nz: -0.46 },
    ],
  },
  {
    id: 'stun-draw-lab',
    name: 'Stun, Nachlauf & Rücklauf Labor',
    category: 'Basis',
    difficulty: 'Leicht',
    description:
      'Leichter 20°-Schnitt zum direkten Testen von Stun (90°-Linie), Nachlauf (Topspin) und Rücklauf (Draw).',
    tip: 'Achte auf die roten Punkte der Weißen und die 90°-Tangentenlinie!',
    targetPocketId: 'TR',
    targetBallId: 6,
    recommendedSpeed: 2.4,
    balls: [
      { id: 0, nx: -0.22, nz: 0.02 },
      { id: 6, nx: 0.42, nz: -0.22 },
    ],
  },
];

/**
 * Converts normalized drill coordinates (-1..+1) into safe SI meters inside the given 7ft or 9ft table.
 */
export function instantiateDrillBalls(
  drill: DrillDefinition,
  table: TableGeometry
): BallState[] {
  const margin = BALL_RADIUS * 1.45;
  const maxX = table.halfL - margin;
  const maxZ = table.halfW - margin;

  return drill.balls.map((bp) =>
    createBall(bp.id, bp.nx * maxX, bp.nz * maxZ)
  );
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

  // Diamond 9-Ball layout: 1 at apex, 9 in dead center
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
    balls.push(
      createBall(item.id, footX + item.row * rowDx, item.col * colDz)
    );
  }
  return balls;
}
