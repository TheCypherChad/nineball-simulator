import { describe, expect, it } from 'bun:test';
import { BALL_RADIUS } from './constants';
import { buildTableGeometry } from './geometry';
import { createBall, simulateShotHeadless } from './engine';
import {
  computeAimAnalysis,
  computeFractionInfo,
  computeSvbShaftAim,
  evaluateBlindAim,
  SVB_STAGE_META,
} from '../aiming/aiming';
import {
  buildAngleLabShot,
  BUILTIN_DRILLS,
  CORNER_POCKET_META,
  generateStageFocusSequence,
  instantiateDrillBalls,
  instantiateNormalizedBalls,
  transformCourseForCorner,
} from '../drills/drills';
import {
  computeCuePoseWithClearance,
  CUE_CLEARANCE_CONSTANTS,
  getCueObstacleHeight,
  getCueRadiusAt,
} from '../scene/cueClearance';

describe('3D Pool Physics Engine', () => {
  const table7 = buildTableGeometry('7ft', 'standard');
  const table9 = buildTableGeometry('9ft', 'tight');

  it('produces exact 30-degree half-ball fractional aiming', () => {
    const f0 = computeFractionInfo(0, 0);
    expect(f0.overlapPercent).toBe(100);
    expect(f0.label).toContain('Full');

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

  it('computes all 6 gapless SVB stages (0°–52°) calibrated to 13 mm McDermott L10', () => {
    const obj = createBall(1, 0.3, 0);
    const tip13mm = 0.013;

    // Stage 1 (0–4°): Center -> Contact Point
    const s1 = computeSvbShaftAim(obj, 0, 1.0, 'straight', tip13mm);
    expect(s1.referenceEdge).toBe('center');
    expect(s1.shortCue).toContain('Stage 1');

    // Stage 2 (4–15°): Inside Edge -> Contact Point
    const s2 = computeSvbShaftAim(obj, 0, 10.0, 'left', tip13mm);
    expect(s2.referenceEdge).toBe('shaft-left');
    expect(s2.shortCue).toContain('Stage 2');

    // Stage 3 (15–23°): Outside Edge -> Outer Edge
    const s3 = computeSvbShaftAim(obj, 0, 20.0, 'left', tip13mm);
    expect(s3.referenceEdge).toBe('shaft-right');
    expect(s3.shortCue).toContain('Stage 3');

    // Stage 4 (23–31°): Center -> Outer Edge
    const s4 = computeSvbShaftAim(obj, 0, 28.0, 'left', tip13mm);
    expect(s4.referenceEdge).toBe('center');
    expect(s4.shortCue).toContain('Stage 4');

    // Stage 5 (31–39°): Inside Edge -> Outer Edge
    const s5 = computeSvbShaftAim(obj, 0, 37.0, 'left', tip13mm);
    expect(s5.referenceEdge).toBe('shaft-left');
    expect(s5.usesCueBallEdge).toBe(false);
    expect(s5.shortCue).toContain('Stage 5');

    // Stage 6 (>39°): Inside Edge of Cue Ball (pink)
    const s6 = computeSvbShaftAim(obj, 0, 52.0, 'left', tip13mm);
    expect(s6.referenceEdge).toBe('cueball-left');
    expect(s6.usesCueBallEdge).toBe(true);
    expect(s6.shortCue).toContain('Stage 6');
  });

  it('pockets all 4 SVB drills and maps Parcours balls 1..6 1:1 to Stage 1..6 cleanly on 7ft Brunswick table', () => {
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

      stepSets.forEach((step, idx) => {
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
        if (id === 'svb-video-arc') {
          expect(analysis.svb.shortCue).toContain(`Stage ${idx + 1}`);
        }
        const sim = simulateShotHeadless(
          step.balls,
          brunswick7,
          { ...shotOpts, aimAngle: analysis.compensatedAimAngle },
          ob.id
        );
        expect(sim.events.firstHitBallId).toBe(ob.id);
        expect(sim.events.pocketedIds).toContain(ob.id);
        expect(sim.events.cueScratched).toBe(false);
      });
    }
  });

  it('generates pottable Focus-Drill shots with exact stage & compact 2-Ziele metadata for all 6 stages', () => {
    const brunswick7 = buildTableGeometry('7ft', 'brunswick');
    expect(SVB_STAGE_META.length).toBe(6);

    for (const meta of SVB_STAGE_META) {
      const steps = generateStageFocusSequence(brunswick7, meta.stage, 3);
      expect(steps.length).toBe(3);

      for (const step of steps) {
        const balls = instantiateNormalizedBalls(step.balls, brunswick7);
        const pocket = brunswick7.pockets.find((p) => p.id === step.targetPocketId)!;
        const ob = balls.find((b) => b.id === step.targetBallId)!;
        const shotOpts = {
          speed: 2.0,
          tipX: 0,
          tipY: meta.stage === 1 ? -0.25 : 0,
          elevationDeg: 2,
          shaftType: 'wood' as const,
          enableThrow: true,
          enableSquirt: true,
        };
        const analysis = computeAimAnalysis(balls, brunswick7, ob, pocket, shotOpts)!;
        expect(analysis).not.toBeNull();
        expect(analysis.svb.stage).toBe(meta.stage);
        expect(analysis.svb.targetZone).toBe(meta.targetZone);
        expect(analysis.svb.cuePosition).toBe(meta.cuePosition);
        if (meta.targetZone === 'contact') {
          expect(analysis.svb.compactCue).toContain('Contact Point');
        } else if (meta.targetZone === 'outer-edge') {
          expect(
            analysis.svb.compactCue.includes('Right Edge') ||
              analysis.svb.compactCue.includes('Left Edge')
          ).toBe(true);
        } else {
          expect(analysis.svb.compactCue).toContain('Cue Ball');
        }
        expect(['left', 'center', 'right', 'cueball']).toContain(
          analysis.svb.ferruleSide
        );

        const sim = simulateShotHeadless(
          balls,
          brunswick7,
          { ...shotOpts, aimAngle: analysis.compensatedAimAngle },
          ob.id
        );
        expect(sim.events.firstHitBallId).toBe(ob.id);
        expect(sim.events.pocketedIds).toContain(ob.id);
        expect(sim.events.cueScratched).toBe(false);
      }
    }
  });

  it('mirrors the 6-Stage Course cleanly to all 4 corners (TR/BR/TL/BL) with exact Left & Right cuts', () => {
    const brunswick7 = buildTableGeometry('7ft', 'brunswick');
    const course = BUILTIN_DRILLS.find((d) => d.id === 'svb-video-arc')!;
    for (const corner of CORNER_POCKET_META) {
      const steps = transformCourseForCorner(course.sequenceSteps!, corner.id);
      expect(steps.length).toBe(6);
      const pocket = brunswick7.pockets.find((p) => p.id === corner.id)!;
      steps.forEach((step, idx) => {
        const balls = instantiateNormalizedBalls(step.balls, brunswick7);
        const ob = balls.find((b) => b.id === step.targetBallId)!;
        const shotOpts = {
          speed: 2.0,
          tipX: 0,
          tipY: 0,
          elevationDeg: 2,
          shaftType: 'wood' as const,
          enableThrow: true,
          enableSquirt: true,
        };
        const analysis = computeAimAnalysis(balls, brunswick7, ob, pocket, shotOpts)!;
        expect(analysis).not.toBeNull();
        expect(analysis.svb.stage).toBe(idx + 1);
        if (idx >= 1) {
          expect(analysis.fraction.cutDirection).toBe(corner.courseCutSide);
        }
        const sim = simulateShotHeadless(
          balls,
          brunswick7,
          { ...shotOpts, aimAngle: analysis.compensatedAimAngle },
          ob.id
        );
        expect(sim.events.pocketedIds).toContain(ob.id);
        expect(sim.events.cueScratched).toBe(false);
      });
    }
  });

  it('builds pottable Angle Lab shots across 0°–50° for both Left and Right cuts on all 4 corners', () => {
    const brunswick7 = buildTableGeometry('7ft', 'brunswick');
    for (const corner of CORNER_POCKET_META) {
      const pocket = brunswick7.pockets.find((p) => p.id === corner.id)!;
      for (const side of ['left', 'right'] as const) {
        for (const deg of [1, 10, 20, 28, 36, 48]) {
          const lab = buildAngleLabShot(brunswick7, corner.id, deg, side);
          const ob = lab.balls.find((b) => b.id === 1)!;
          const shotOpts = {
            speed: 2.0,
            tipX: 0,
            tipY: deg < 4 ? -0.45 : 0,
            elevationDeg: 2,
            shaftType: 'wood' as const,
            enableThrow: true,
            enableSquirt: true,
          };
          const analysis = computeAimAnalysis(lab.balls, brunswick7, ob, pocket, shotOpts)!;
          expect(analysis).not.toBeNull();
          expect(Math.abs(analysis.fraction.cutAngleDeg - deg)).toBeLessThan(1.0);
          if (deg >= 4) {
            expect(analysis.fraction.cutDirection).toBe(side);
          }
          const sim = simulateShotHeadless(
            lab.balls,
            brunswick7,
            { ...shotOpts, aimAngle: analysis.compensatedAimAngle },
            1
          );
          expect(sim.events.pocketedIds).toContain(1);
          expect(sim.events.cueScratched).toBe(false);
        }
      }
    }
  });

  it('never clips the 58" cue stick into cushions, rails, castings, cloth, or blocking balls across 360° and all cue positions', () => {
    const tables = [
      buildTableGeometry('7ft', 'brunswick'),
      buildTableGeometry('9ft', 'tight'),
    ];

    for (const table of tables) {
      const testPositions: Array<{ name: string; x: number; z: number; extraBalls?: Array<[number, number]> }> = [
        { name: 'center', x: 0, z: 0 },
        { name: 'near-foot-rail', x: table.halfL - BALL_RADIUS * 2.1, z: 0.1 },
        { name: 'near-long-rail', x: 0.15, z: table.halfW - BALL_RADIUS * 2.1 },
        { name: 'frozen-to-rail', x: table.halfL - BALL_RADIUS - 0.002, z: -0.18 },
        { name: 'near-corner', x: table.halfL - BALL_RADIUS * 2.3, z: -table.halfW + BALL_RADIUS * 2.3 },
        { name: 'blocking-ball-behind', x: 0, z: 0, extraBalls: [[-0.14, 0]] },
      ];

      for (const pos of testPositions) {
        const cueBall = createBall(0, pos.x, pos.z);
        const balls = [
          cueBall,
          ...(pos.extraBalls ?? []).map(([bx, bz], idx) => createBall(idx + 1, bx, bz)),
        ];

        for (let deg = 0; deg < 360; deg += 15) {
          const aimAngle = (deg * Math.PI) / 180;
          const dx = Math.cos(aimAngle);
          const dz = Math.sin(aimAngle);

          for (const tipY of [-0.5, 0, 0.5]) {
            for (const cuePullback of [0, 0.22]) {
              const pose = computeCuePoseWithClearance({
                cueBall,
                aimAngle,
                tipX: 0,
                tipY,
                baseElevationDeg: 0,
                cuePullback,
                table,
                balls,
              });

              const cosE = Math.cos(pose.effectiveElevationRad);
              const sinE = Math.sin(pose.effectiveElevationRad);

              // Verify EVERY 2 cm point along the entire 1.48 m cue clears all obstacles!
              for (let u = 0; u <= CUE_CLEARANCE_CONSTANTS.cueLength; u += 0.02) {
                const px = pose.tipPosX - dx * u * cosE;
                const pz = pose.tipPosZ - dz * u * cosE;
                const rCue = getCueRadiusAt(u);
                const bottomY = pose.tipPosY + u * sinE - rCue * cosE;
                const obsY = getCueObstacleHeight(px, pz, rCue, table, balls);
                expect(bottomY).toBeGreaterThanOrEqual(obsY);
              }
            }
          }
        }
      }
    }
  });
});


