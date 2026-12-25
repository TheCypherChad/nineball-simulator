import { describe, expect, it } from 'bun:test';
import { BALL_RADIUS } from './constants';
import { buildTableGeometry } from './geometry';
import { createBall, simulateShotHeadless } from './engine';
import {
  computeAimAnalysis,
  computeFractionInfo,
  computeInsideEdgeAim,
  computeSvbShaftAim,
  evaluateBlindAim,
} from '../aiming/aiming';
import {
  BUILTIN_DRILLS,
  instantiateDrillBalls,
  instantiateNormalizedBalls,
} from '../drills/drills';

describe('3D Pool Physics Engine', () => {
  const table7 = buildTableGeometry('7ft', 'standard');
  const table9 = buildTableGeometry('9ft', 'tight');

  it('produces exact 30-degree half-ball fractional aiming', () => {
    const f0 = computeFractionInfo(0, 0);
    expect(f0.overlapPercent).toBe(100);
    expect(f0.label).toContain('Voll');

    const f30 = computeFractionInfo((30 * Math.PI) / 180, 1);
    expect(f30.overlapPercent).toBe(50);
    expect(f30.label).toBe('1/2 Ball');

    const f486 = computeFractionInfo((48.59 * Math.PI) / 180, -1);
    expect(f486.overlapPercent).toBe(25);
    expect(f486.label).toBe('1/4 Ball');
  });

  it('pockets a straight stun shot cleanly without scratching on both 7ft and 9ft tables', () => {
    for (const table of [table7, table9]) {
      const pocketTR = table.pockets.find((p) => p.id === 'TR')!;
      const obj = createBall(1, table.halfL * 0.4, -table.halfW * 0.4);
      // Place cue ball straight behind object ball along pocket-to-object vector
      const vx = obj.x - pocketTR.aimX;
      const vz = obj.z - pocketTR.aimZ;
      const len = Math.hypot(vx, vz);
      const cue = createBall(0, obj.x + (vx / len) * 0.55, obj.z + (vz / len) * 0.55);

      const shotOpts = {
        speed: 2.2,
        tipX: 0,
        tipY: -0.35, // Slight bottom for stun-stop so cue ball doesn't follow into pocket
        elevationDeg: 2,
        shaftType: 'wood' as const,
        enableThrow: true,
        enableSquirt: true,
      };

      const analysis = computeAimAnalysis([cue, obj], table, obj, pocketTR, shotOpts);

      expect(analysis).not.toBeNull();
      expect(analysis!.fraction.cutAngleDeg).toBeLessThan(0.5);

      const sim = simulateShotHeadless(
        [cue, obj],
        table,
        { ...shotOpts, aimAngle: analysis!.geometricAimAngle },
        1
      );

      expect(sim.events.pocketedIds).toContain(1);
      expect(sim.events.cueScratched).toBe(false);
    }
  });

  it('demonstrates follow (topspin) forward surge vs draw (backspin) pullback', () => {
    const cueStart = createBall(0, -0.4, 0);
    const objStart = createBall(1, 0.1, 0);

    const baseShot = {
      aimAngle: 0,
      speed: 2.6,
      tipX: 0,
      elevationDeg: 2,
      shaftType: 'wood' as const,
      enableThrow: false,
      enableSquirt: false,
    };

    const followSim = simulateShotHeadless(
      [cueStart, objStart],
      table7,
      { ...baseShot, tipY: 0.9 },
      1,
      0.45
    );
    const drawSim = simulateShotHeadless(
      [cueStart, objStart],
      table7,
      { ...baseShot, tipY: -0.9 },
      1,
      0.45
    );

    const cueFollow = followSim.balls.find((b) => b.id === 0)!;
    const cueDraw = drawSim.balls.find((b) => b.id === 0)!;

    // Follow cue ball surges well past impact point (x = 0.043); Draw pulls back with negative velocity
    expect(cueFollow.x).toBeGreaterThan(0.14);
    expect(cueDraw.x).toBeLessThan(0.0);
    expect(cueDraw.vx).toBeLessThan(-0.3);
  });

  it('produces realistic Collision-Induced Throw (CIT) on a 30-degree cut shot', () => {
    const obj = createBall(1, 0.2, 0);
    // Aim for a 30-degree cut to the right (+Z)
    const cutRad = (30 * Math.PI) / 180;
    const ghostX = obj.x - Math.cos(cutRad) * 2 * BALL_RADIUS;
    const ghostZ = obj.z - Math.sin(cutRad) * 2 * BALL_RADIUS;
    const cue = createBall(0, ghostX - 0.45, ghostZ);

    const noThrow = simulateShotHeadless(
      [cue, obj],
      table7,
      {
        aimAngle: 0,
        speed: 1.4,
        tipX: 0,
        tipY: 0,
        elevationDeg: 1,
        shaftType: 'wood',
        enableThrow: false,
        enableSquirt: false,
      },
      1
    );

    const withThrow = simulateShotHeadless(
      [cue, obj],
      table7,
      {
        aimAngle: 0,
        speed: 1.4,
        tipX: 0,
        tipY: 0,
        elevationDeg: 1,
        shaftType: 'wood',
        enableThrow: true,
        enableSquirt: false,
      },
      1
    );

    expect(noThrow.events.firstObjDepartureAngle).not.toBeNull();
    expect(withThrow.events.firstObjDepartureAngle).not.toBeNull();

    // CIT throws the object ball slightly MORE in the cue direction (smaller cut angle, ~2° to 5°)
    const degNoThrow = (noThrow.events.firstObjDepartureAngle! * 180) / Math.PI;
    const degWithThrow = (withThrow.events.firstObjDepartureAngle! * 180) / Math.PI;
    const citDeg = degNoThrow - degWithThrow;

    expect(citDeg).toBeGreaterThan(1.5);
    expect(citDeg).toBeLessThan(6.0);
  });

  it('deflects cue ball MORE with standard wood shaft than low-deflection shaft under sidespin', () => {
    const cue = createBall(0, -0.5, 0);

    const woodSim = simulateShotHeadless([cue], table7, {
      aimAngle: 0,
      speed: 2.5,
      tipX: 0.9, // Right english -> squirts left (-Z)
      tipY: 0,
      elevationDeg: 0,
      shaftType: 'wood',
      enableThrow: true,
      enableSquirt: true,
    });

    const ldSim = simulateShotHeadless([cue], table7, {
      aimAngle: 0,
      speed: 2.5,
      tipX: 0.9,
      tipY: 0,
      elevationDeg: 0,
      shaftType: 'low-deflection',
      enableThrow: true,
      enableSquirt: true,
    });

    // Check first traced step direction after launch: wood squirts further toward -Z than LD
    const woodFirst = woodSim.events.cuePath[5];
    const ldFirst = ldSim.events.cuePath[5];
    expect(woodFirst.z).toBeLessThan(0);
    expect(ldFirst.z).toBeLessThan(0);
    expect(Math.abs(woodFirst.z)).toBeGreaterThan(Math.abs(ldFirst.z) * 2);
  });

  it('throw-compensated aim pockets a 30-degree half-ball cut shot cleanly', () => {
    const pocketTR = table7.pockets.find((p) => p.id === 'TR')!;
    const cue = createBall(0, -0.33, 0.054);
    const obj = createBall(1, 0.34, -0.081);

    const shotOpts = {
      speed: 1.8,
      tipX: 0,
      tipY: 0,
      elevationDeg: 2,
      shaftType: 'wood' as const,
      enableThrow: true,
      enableSquirt: true,
    };

    const analysis = computeAimAnalysis([cue, obj], table7, obj, pocketTR, shotOpts)!;
    expect(analysis.fraction.cutAngleDeg).toBeGreaterThan(18);
    const evalPerfect = evaluateBlindAim(
      [cue, obj],
      table7,
      analysis,
      analysis.compensatedAimAngle,
      shotOpts
    );

    expect(evalPerfect.wouldPocket).toBe(true);
    expect(evalPerfect.grade).toBe('perfect');
  });

  it('computes calibrated SVB Ferrule-Edge anchors (0°–38°) and switches to Cue-Ball Edge (>38°) on 13 mm McDermott L10', () => {
    const obj = createBall(1, 0.3, 0);
    const tip13mm = 0.013;

    // 0° straight -> center
    const s0 = computeSvbShaftAim(obj, 0, 0, 'straight', tip13mm);
    expect(s0.referenceEdge).toBe('center');
    expect(s0.usesCueBallEdge).toBe(false);

    // 6.5° right cut -> inside (right) ferrule edge on OB center
    const s7 = computeSvbShaftAim(obj, 0, 6.5, 'right', tip13mm);
    expect(s7.referenceEdge).toBe('shaft-right');
    expect(s7.usesCueBallEdge).toBe(false);
    expect(s7.shortCue).toContain('Mitte');

    // 22.7° right cut -> outside (left) ferrule edge flush with OB left outer edge
    const s23 = computeSvbShaftAim(obj, 0, 22.7, 'right', tip13mm);
    expect(s23.referenceEdge).toBe('shaft-left');
    expect(s23.usesCueBallEdge).toBe(false);

    // 30° right cut -> shaft center directly on OB outer edge (half ball)
    const s30 = computeSvbShaftAim(obj, 0, 30.0, 'right', tip13mm);
    expect(s30.referenceEdge).toBe('center');
    expect(s30.usesCueBallEdge).toBe(false);

    // 37.9° right cut -> inside (right) ferrule edge flush with OB left outer edge (SVB max shaft anchor)
    const s38 = computeSvbShaftAim(obj, 0, 37.9, 'right', tip13mm);
    expect(s38.referenceEdge).toBe('shaft-right');
    expect(s38.usesCueBallEdge).toBe(false);
    expect(s38.shortCue).toContain('Außenkante');

    // 52° thin cut -> runs out of room on shaft -> automatically switches to inside edge of Cue Ball
    const s52 = computeSvbShaftAim(obj, 0, 52.0, 'right', tip13mm);
    expect(s52.referenceEdge).toBe('cueball-right');
    expect(s52.usesCueBallEdge).toBe(true);
    expect(s52.shortCue).toContain('Weiße-Kante');
  });

  it('keeps Innenkante (Video 2) strictly on the inside shaft edge up to 38° and reports exact mm offset from Contact Point', () => {
    const obj = createBall(1, 0.3, 0);
    const tip13mm = 0.013;

    // 13.2° left cut -> left shaft edge lands directly on the Contact Point (~0 mm diff!)
    const i13 = computeInsideEdgeAim(obj, 0, 13.2, 'left', tip13mm);
    expect(i13.referenceEdge).toBe('shaft-left');
    expect(i13.usesCueBallEdge).toBe(false);
    expect(i13.shortCue).toContain('Kontaktpunkt');

    // 22.6° left cut (user screenshot!) -> stays on LEFT shaft edge (never jumps to right edge!) and shows +4.5 mm outside Contact Point
    const i23 = computeInsideEdgeAim(obj, 0, 22.6, 'left', tip13mm);
    expect(i23.referenceEdge).toBe('shaft-left');
    expect(i23.usesCueBallEdge).toBe(false);
    expect(i23.shortCue).toContain('+4.5 mm');

    // 30° left cut -> stays on LEFT shaft edge (+7.8 mm outside Contact Point)
    const i30 = computeInsideEdgeAim(obj, 0, 30.0, 'left', tip13mm);
    expect(i30.referenceEdge).toBe('shaft-left');
    expect(i30.usesCueBallEdge).toBe(false);
    expect(i30.shortCue).toContain('+7.8 mm');

    // 50° thin left cut -> automatically switches to LEFT edge of Cue Ball
    const i50 = computeInsideEdgeAim(obj, 0, 50.0, 'left', tip13mm);
    expect(i50.referenceEdge).toBe('cueball-left');
    expect(i50.usesCueBallEdge).toBe(true);
    expect(i50.shortCue).toContain('Weiße-Kante');
  });

  it('pockets all 4 SVB Simplified video drills (including all 6 sequential single-ball steps) cleanly on 7ft Brunswick table', () => {
    const brunswick7 = buildTableGeometry('7ft', 'brunswick');
    const svbIds = [
      'svb-stage-1-low',
      'svb-stage-2-medium',
      'svb-stage-3-steep',
      'svb-video-arc',
    ];
    for (const id of svbIds) {
      const drill = BUILTIN_DRILLS.find((d) => d.id === id);
      expect(drill).toBeDefined();

      const stepSets =
        drill!.sequenceSteps && drill!.sequenceSteps.length > 0
          ? drill!.sequenceSteps.map((s) => ({
              balls: instantiateNormalizedBalls(s.balls, brunswick7),
              pocketId: s.targetPocketId,
              targetBallId: s.targetBallId,
            }))
          : [
              {
                balls: instantiateDrillBalls(drill!, brunswick7),
                pocketId: drill!.targetPocketId,
                targetBallId: drill!.targetBallId,
              },
            ];

      if (id === 'svb-video-arc') {
        expect(stepSets.length).toBe(6);
      }

      for (const step of stepSets) {
        // Every sequential step must have ONLY cue ball + 1 active object ball!
        expect(step.balls.length).toBe(2);
        const pocket = brunswick7.pockets.find((p) => p.id === step.pocketId)!;
        const ob = step.balls.find((b) => b.id === step.targetBallId)!;
        const shotOpts = {
          speed: drill!.recommendedSpeed,
          tipX: 0,
          tipY: 0,
          elevationDeg: 2,
          shaftType: 'wood' as const,
          enableThrow: true,
          enableSquirt: true,
        };
        const analysis = computeAimAnalysis(step.balls, brunswick7, ob, pocket, shotOpts)!;
        expect(analysis).not.toBeNull();
        const sim = simulateShotHeadless(
          step.balls,
          brunswick7,
          { ...shotOpts, aimAngle: analysis.compensatedAimAngle },
          ob.id
        );
        expect(sim.events.firstHitBallId).toBe(ob.id);
        expect(sim.events.pocketedIds).toContain(ob.id);
      }
    }
  });
});
