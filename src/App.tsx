import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  CircleDot,
  Compass,
  Crosshair,
  DraftingCompass,
  Eye,
  LayoutGrid,
  Menu,
  MoreHorizontal,
  Move,
  MoveHorizontal,
  Play,
  Rewind,
  RotateCcw,
  Shuffle,
  Sparkles,
  User,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import {
  AimingSystem,
  BALL_COLORS,
  BALL_RADIUS,
  CameraMode,
  PlayerProfile,
  TrainingMode,
} from './physics/constants';
import { buildTableGeometry, PocketId } from './physics/geometry';
import {
  areBallsMoving,
  BallState,
  cloneBalls,
  createBall,
  createEmptyShotEvents,
  ShotEvents,
  ShotInput,
  simulateShotHeadless,
  stepPhysics,
  strikeCueBall,
} from './physics/engine';
import {
  BlindEvaluation,
  computeAimAnalysis,
  evaluateBlindAim,
  getStageLabelsForDirection,
  normalizeAngle,
  selectTargetBallAndPocket,
  SVB_STAGE_META,
  SvbStageNumber,
} from './aiming/aiming';
import {
  buildAngleLabShot,
  BUILTIN_DRILLS,
  CORNER_POCKET_META,
  CornerPocketId,
  createFullNineBallRack,
  DrillDefinition,
  DrillSequenceStep,
  generateRandomShot,
  generateStageFocusSequence,
  generateStageShot,
  instantiateDrillBalls,
  instantiateNormalizedBalls,
  instantiatePositionZone,
  POCKET_DISPLAY_LABELS,
  PositionZoneWorld,
  RandomShotFilter,
  transformCourseForCorner,
} from './drills/drills';
import {
  decodeShotFromHash,
  encodeShotShareUrl,
  getAngleBucket,
  loadCustomDrills,
  loadProfile,
  loadStats,
  loadTablePrefs,
  saveCustomDrills,
  saveProfile,
  saveStats,
  saveTablePrefs,
  TrainingStats,
} from './store/storage';
import { soundEngine } from './audio/sound';
import { SceneManager } from './scene/SceneManager';
import { FineAimWheel } from './components/FineAimWheel';
import { CueBallPad } from './components/CueBallPad';
import { ControlDrawer } from './components/ControlDrawer';
import { FerruleAimDiagram } from './components/FerruleAimDiagram';
import { SvbAngleChart } from './components/SvbAngleChart';

interface SavedReplay {
  initialBalls: BallState[];
  shot: ShotInput;
  targetBallId: number | null;
}

export function App() {
  // Persisted Preferences (defaults: 7ft, 4.5" Brunswick, 185 cm, McDermott Lucky L10)
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [tablePrefs, setTablePrefs] = useState(() => loadTablePrefs());
  const [customDrills, setCustomDrills] = useState<DrillDefinition[]>(() =>
    loadCustomDrills()
  );
  const [stats, setStats] = useState<TrainingStats>(() => loadStats());

  const tableGeometry = useMemo(
    () => buildTableGeometry(tablePrefs.tableSize, tablePrefs.pocketDifficulty),
    [tablePrefs.tableSize, tablePrefs.pocketDifficulty]
  );

  // Sync audio mute state with profile
  useEffect(() => {
    soundEngine.setMuted(!profile.soundEnabled);
  }, [profile.soundEnabled]);

  // Active Drill, Random Filter, Ball State & 9-Ball Position Zone
  const [activeDrillId, setActiveDrillId] = useState<string | null>(
    BUILTIN_DRILLS[0].id
  );
  const [sequenceSteps, setSequenceSteps] = useState<DrillSequenceStep[] | null>(null);
  const [sequenceTitle, setSequenceTitle] = useState<string>('Course');
  const [courseCorner, setCourseCorner] = useState<CornerPocketId>('TR');
  const [focusStage, setFocusStage] = useState<SvbStageNumber | null>(null);
  const [sequenceIndex, setSequenceIndex] = useState(0);
  const [sequenceCompleted, setSequenceCompleted] = useState<number[]>([]);
  const [quizGuess, setQuizGuess] = useState<SvbStageNumber | null>(null);
  const [quizStats, setQuizStats] = useState({ total: 0, correct: 0, streak: 0 });
  const lastQuizStageRef = useRef<SvbStageNumber | null>(null);
  const lastQuizSideRef = useRef<'left' | 'right'>('right');
  const [aimZoom, setAimZoom] = useState(false);
  const [svbMapOpen, setSvbMapOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [overlayMenuOpen, setOverlayMenuOpen] = useState(false);
  const [mobileFineAimOpen, setMobileFineAimOpen] = useState(false);
  const [mobileSpeedOpen, setMobileSpeedOpen] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [angleLabOpen, setAngleLabOpen] = useState(false);
  const [angleLabDeg, setAngleLabDeg] = useState(28);
  const [angleLabCorner, setAngleLabCorner] = useState<CornerPocketId>('TR');
  const [angleLabSide, setAngleLabSide] = useState<'left' | 'right'>('left');
  const [randomFilter, setRandomFilter] = useState<RandomShotFilter>('all');
  const [activeTip, setActiveTip] = useState<string>(BUILTIN_DRILLS[0].tip);
  const [balls, setBalls] = useState<BallState[]>(() =>
    instantiateDrillBalls(BUILTIN_DRILLS[0], tableGeometry)
  );
  const [resetSnapshot, setResetSnapshot] = useState<BallState[]>(() =>
    instantiateDrillBalls(BUILTIN_DRILLS[0], tableGeometry)
  );
  const [positionZone, setPositionZone] = useState<PositionZoneWorld | null>(() =>
    instantiatePositionZone(BUILTIN_DRILLS[0].positionZone, tableGeometry)
  );

  // Aiming, Camera & Mode State
  const [trainingMode, setTrainingMode] = useState<TrainingMode>('learn');
  const [cameraMode, setCameraMode] = useState<CameraMode>('queue');
  const [showGhostBall, setShowGhostBall] = useState(true);
  const [aimAngle, setAimAngle] = useState(0);
  const [lockedPocketId, setLockedPocketId] = useState<PocketId | null>(
    BUILTIN_DRILLS[0].targetPocketId
  );
  const [preferredBallId, setPreferredBallId] = useState<number | null>(
    BUILTIN_DRILLS[0].targetBallId
  );

  // Shot Power & Cue Tip Control
  const [shotSpeed, setShotSpeed] = useState(2.0); // m/s (0.5 .. 5.5)
  const [tipX, setTipX] = useState(0);
  const [tipY, setTipY] = useState(0);
  const [elevationDeg, setElevationDeg] = useState(2);

  // Android / Desktop PWA 1-Tap Install Prompt
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<{
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  } | null>(null);

  useEffect(() => {
    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(
        e as unknown as {
          prompt: () => Promise<void>;
          userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
        }
      );
    };
    const onAppInstalled = () => setDeferredInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  // Interactive UI Panels, Slow-Mo Replay & Feedback
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cuePadOpen, setCuePadOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isReplaying, setIsReplaying] = useState(false);
  const [hasReplay, setHasReplay] = useState(false);
  const [blindEval, setBlindEval] = useState<BlindEvaluation | null>(null);
  const [lastShotEvents, setLastShotEvents] = useState<ShotEvents | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Refs for real-time 60fps Three.js & physics loop
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SceneManager | null>(null);
  const ballsRef = useRef<BallState[]>(balls);
  const simRunningRef = useRef(false);
  const timeScaleRef = useRef(1.0); // 1.0 normal, 0.25 slow-mo replay!
  const isReplayRunRef = useRef(false);
  const lastReplayRef = useRef<SavedReplay | null>(null);
  const shotEventsRef = useRef<ShotEvents | null>(null);
  const sequenceTimerRef = useRef<number | null>(null);
  const nextQuizShotRef = useRef<() => void>(() => {});
  const sequenceRef = useRef<{
    steps: DrillSequenceStep[] | null;
    index: number;
    focusStage: SvbStageNumber | null;
    tableGeometry: typeof tableGeometry;
    trainingMode: TrainingMode;
  }>({
    steps: null,
    index: 0,
    focusStage: null,
    tableGeometry,
    trainingMode: 'learn',
  });
  const strokeAnimRef = useRef<{
    phase: 'idle' | 'pullback' | 'forward';
    progress: number;
    pendingSpeed: number;
    startPullback: number;
  }>({ phase: 'idle', progress: 0, pendingSpeed: 2.0, startPullback: 0.24 });
  const preShotContextRef = useRef<{
    cutAngleDeg: number;
    targetBallId: number | null;
    wasBlind: boolean;
    blindEval: BlindEvaluation | null;
    positionZone: PositionZoneWorld | null;
  } | null>(null);

  sequenceRef.current = {
    steps: sequenceSteps,
    index: sequenceIndex,
    focusStage,
    tableGeometry,
    trainingMode,
  };

  const clearSequenceTimer = useCallback(() => {
    if (sequenceTimerRef.current !== null) {
      window.clearTimeout(sequenceTimerRef.current);
      sequenceTimerRef.current = null;
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  // Compute live Target & Ghost-Ball / Fractional / Throw Analysis
  const { targetBall, targetPocket } = useMemo(
    () =>
      selectTargetBallAndPocket(
        balls,
        tableGeometry,
        aimAngle,
        preferredBallId,
        lockedPocketId
      ),
    [balls, tableGeometry, aimAngle, preferredBallId, lockedPocketId]
  );

  const shotPreviewOptions = useMemo(
    () => ({
      speed: shotSpeed,
      tipX,
      tipY,
      elevationDeg,
      shaftType: profile.shaftType,
      enableThrow: profile.enableThrow,
      enableSquirt: profile.enableSquirt,
    }),
    [
      shotSpeed,
      tipX,
      tipY,
      elevationDeg,
      profile.shaftType,
      profile.enableThrow,
      profile.enableSquirt,
    ]
  );

  const aimAnalysis = useMemo(() => {
    if (!targetBall || !targetPocket) return null;
    return computeAimAnalysis(
      balls,
      tableGeometry,
      targetBall,
      targetPocket,
      shotPreviewOptions
    );
  }, [balls, tableGeometry, targetBall, targetPocket, shotPreviewOptions]);

  // Live Predicted Cue-Ball Path Preview (in Learn mode when enabled)
  const predictedCuePath = useMemo(() => {
    if (
      trainingMode !== 'learn' ||
      !profile.showCuePathPreview ||
      isSimulating ||
      editMode
    ) {
      return null;
    }
    const cue = balls.find((b) => b.id === 0 && !b.pocketed);
    if (!cue) return null;
    const sim = simulateShotHeadless(
      balls,
      tableGeometry,
      { ...shotPreviewOptions, aimAngle },
      targetBall?.id ?? null,
      2.2
    );
    return sim.events.cuePath.length >= 2 ? sim.events.cuePath : null;
  }, [
    trainingMode,
    profile.showCuePathPreview,
    isSimulating,
    editMode,
    balls,
    tableGeometry,
    shotPreviewOptions,
    aimAngle,
    targetBall,
  ]);

  // Helper to point cue toward target ball (offset in Blind mode so user actively aims!)
  const orientAimTowardTarget = useCallback(
    (
      nextBalls: BallState[],
      tGeom: typeof tableGeometry,
      tBallId: number | null,
      tPocketId: PocketId | null,
      mode: TrainingMode
    ) => {
      const cue = nextBalls.find((b) => b.id === 0 && !b.pocketed);
      const { targetBall: tb, targetPocket: tp } = selectTargetBallAndPocket(
        nextBalls,
        tGeom,
        0,
        tBallId,
        tPocketId
      );
      if (!cue || !tb) return;

      const directToBall = Math.atan2(tb.z - cue.z, tb.x - cue.x);
      if (mode === 'blind' || mode === 'guided' || mode === 'quiz') {
        const randomOffsetDeg =
          (Math.random() > 0.5 ? 1 : -1) * (3.2 + Math.random() * 3.8);
        setAimAngle(normalizeAngle(directToBall + (randomOffsetDeg * Math.PI) / 180));
      } else if (tp) {
        const analysis = computeAimAnalysis(nextBalls, tGeom, tb, tp, {
          speed: 2.0,
          tipX: 0,
          tipY: 0,
          elevationDeg: 2,
          shaftType: profile.shaftType,
          enableThrow: profile.enableThrow,
          enableSquirt: profile.enableSquirt,
        });
        setAimAngle(analysis ? analysis.compensatedAimAngle : directToBall);
      } else {
        setAimAngle(directToBall);
      }
    },
    [profile.shaftType, profile.enableThrow, profile.enableSquirt]
  );

  // Load a specific step (e.g. Ball 1..6) of a sequential course drill (cue ball always back on exact start spot!)
  const loadSequenceStep = useCallback(
    (
      steps: DrillSequenceStep[],
      idx: number,
      tGeom: typeof tableGeometry,
      mode: TrainingMode
    ) => {
      clearSequenceTimer();
      const clampedIdx = Math.max(0, Math.min(steps.length - 1, idx));
      const step = steps[clampedIdx];
      simRunningRef.current = false;
      isReplayRunRef.current = false;
      timeScaleRef.current = 1.0;
      strokeAnimRef.current.phase = 'idle';

      const spawned = instantiateNormalizedBalls(step.balls, tGeom);
      ballsRef.current = spawned;
      setBalls(cloneBalls(spawned));
      setResetSnapshot(cloneBalls(spawned));
      setSequenceIndex(clampedIdx);
      setActiveTip(step.tip);
      setLockedPocketId(step.targetPocketId);
      setPreferredBallId(step.targetBallId);
      setIsSimulating(false);
      setIsReplaying(false);
      setBlindEval(null);
      setLastShotEvents(null);
      setEditMode(false);

      orientAimTowardTarget(
        spawned,
        tGeom,
        step.targetBallId,
        step.targetPocketId,
        mode
      );
    },
    [clearSequenceTimer, orientAimTowardTarget]
  );

  const loadSequenceStepRef = useRef(loadSequenceStep);
  loadSequenceStepRef.current = loadSequenceStep;

  // Initialize from URL hash share link or default drill
  useEffect(() => {
    const shared = decodeShotFromHash();
    if (shared) {
      const nextGeom = buildTableGeometry(shared.tableSize, shared.pocketDifficulty);
      setTablePrefs({
        tableSize: shared.tableSize,
        pocketDifficulty: shared.pocketDifficulty,
      });
      const fakeDrill: DrillDefinition = {
        id: 'shared-shot',
        name: 'Shared Shot',
        category: '9-Ball',
        difficulty: 'Medium',
        description: 'Table layout shared via link',
        tip: 'Shared shot loaded — press R to repeat.',
        targetPocketId: shared.targetPocketId,
        targetBallId: shared.balls.find((b) => b.id > 0)?.id ?? 1,
        recommendedSpeed: 2.0,
        balls: shared.balls,
      };
      const spawned = instantiateDrillBalls(fakeDrill, nextGeom);
      ballsRef.current = spawned;
      setBalls(spawned);
      setResetSnapshot(cloneBalls(spawned));
      setPositionZone(null);
      setActiveDrillId('shared-shot');
      setLockedPocketId(shared.targetPocketId);
      setPreferredBallId(fakeDrill.targetBallId);
      setActiveTip(fakeDrill.tip);
      orientAimTowardTarget(
        spawned,
        nextGeom,
        fakeDrill.targetBallId,
        shared.targetPocketId,
        trainingMode
      );
      showToast('Shared shot loaded from link!');
    } else {
      orientAimTowardTarget(
        ballsRef.current,
        tableGeometry,
        BUILTIN_DRILLS[0].targetBallId,
        BUILTIN_DRILLS[0].targetPocketId,
        'learn'
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync SceneManager table when 7ft/9ft or pocket cut changes
  useEffect(() => {
    sceneRef.current?.rebuildTable(tableGeometry);
    const margin = BALL_RADIUS * 1.3;
    const maxX = tableGeometry.halfL - margin;
    const maxZ = tableGeometry.halfW - margin;
    const clamped = ballsRef.current.map((b) =>
      b.pocketed
        ? b
        : {
            ...b,
            x: Math.max(-maxX, Math.min(maxX, b.x)),
            z: Math.max(-maxZ, Math.min(maxZ, b.z)),
          }
    );
    ballsRef.current = clamped;
    setBalls(cloneBalls(clamped));
    setResetSnapshot(cloneBalls(clamped));
    setPositionZone((prev) =>
      prev
        ? {
            ...prev,
            x: Math.max(-maxX * 0.85, Math.min(maxX * 0.85, prev.x)),
            z: Math.max(-maxZ * 0.85, Math.min(maxZ * 0.85, prev.z)),
          }
        : null
    );
  }, [tableGeometry]);

  // Keep latest React state readable inside 60fps loop
  const renderStateRef = useRef({
    aimAngle,
    cameraMode,
    profile,
    tipX,
    tipY,
    elevationDeg,
    showGhostBall,
    trainingMode,
    quizGuess,
    aimAnalysis,
    blindEval,
    lastShotEvents,
    predictedCuePath,
    positionZone,
    isSimulating,
    editMode,
    lockedPocketId,
    aimZoom,
  });

  renderStateRef.current = {
    aimAngle,
    cameraMode,
    profile,
    tipX,
    tipY,
    elevationDeg,
    showGhostBall,
    trainingMode,
    quizGuess,
    aimAnalysis,
    blindEval,
    lastShotEvents,
    predictedCuePath,
    positionZone,
    isSimulating,
    editMode,
    lockedPocketId,
    aimZoom,
  };

  // Safe ball movement inside Ball-Editor mode
  const handleMoveBall = useCallback(
    (ballId: number, rawX: number, rawZ: number) => {
      if (simRunningRef.current) return;
      const margin = BALL_RADIUS * 1.25;
      const x = Math.max(
        -tableGeometry.halfL + margin,
        Math.min(tableGeometry.halfL - margin, rawX)
      );
      const z = Math.max(
        -tableGeometry.halfW + margin,
        Math.min(tableGeometry.halfW - margin, rawZ)
      );

      const next = ballsRef.current.map((b) => ({ ...b }));
      const moving = next.find((b) => b.id === ballId);
      if (!moving) return;

      let cx = x;
      let cz = z;
      for (const other of next) {
        if (other.id === ballId || other.pocketed) continue;
        const dx = cx - other.x;
        const dz = cz - other.z;
        const dist = Math.hypot(dx, dz);
        const minD = 2 * BALL_RADIUS + 0.002;
        if (dist < minD && dist > 1e-5) {
          cx = other.x + (dx / dist) * minD;
          cz = other.z + (dz / dist) * minD;
        }
      }

      moving.x = cx;
      moving.z = cz;
      moving.pocketed = false;
      moving.pocketId = null;
      moving.dropProgress = 0;

      ballsRef.current = next;
      setBalls(cloneBalls(next));
      setResetSnapshot(cloneBalls(next));
      setBlindEval(null);
      setLastShotEvents(null);
    },
    [tableGeometry]
  );

  // Mount Three.js SceneManager & 60fps Simulation Loop (with 0.25x Replay & Web Audio!)
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const mgr = new SceneManager(host, tableGeometry, {
      onAimDelta: (delta) => {
        setAimAngle((prev) => normalizeAngle(prev + delta));
        setBlindEval(null);
        setLastShotEvents(null);
      },
      onSelectPocket: (pid) => {
        setLockedPocketId(pid);
        setBlindEval(null);
        setLastShotEvents(null);
        showToast(`Target pocket: ${POCKET_DISPLAY_LABELS[pid]}`);
      },
      onSelectBall: (bid) => {
        setPreferredBallId(bid);
        setBlindEval(null);
        setLastShotEvents(null);
        const rs = renderStateRef.current;
        const cue = ballsRef.current.find((b) => b.id === 0 && !b.pocketed);
        const obj = ballsRef.current.find((b) => b.id === bid && !b.pocketed);
        if (cue && obj) {
          const direct = Math.atan2(obj.z - cue.z, obj.x - cue.x);
          if (rs.trainingMode === 'blind') {
            const offsetDeg = (Math.random() > 0.5 ? 1 : -1) * (3.2 + Math.random() * 3.5);
            setAimAngle(normalizeAngle(direct + (offsetDeg * Math.PI) / 180));
          } else {
            const { targetPocket: tp } = selectTargetBallAndPocket(
              ballsRef.current,
              tableGeometry,
              direct,
              bid,
              rs.lockedPocketId
            );
            const an = tp
              ? computeAimAnalysis(ballsRef.current, tableGeometry, obj, tp, {
                  speed: 2.0,
                  tipX: 0,
                  tipY: 0,
                  elevationDeg: 2,
                  shaftType: rs.profile.shaftType,
                  enableThrow: rs.profile.enableThrow,
                  enableSquirt: rs.profile.enableSquirt,
                })
              : null;
            setAimAngle(an ? an.compensatedAimAngle : direct);
          }
        }
        showToast(`Target ball: Ball ${bid}`);
      },
      onMoveBall: handleMoveBall,
    });
    sceneRef.current = mgr;

    const soundCallbacks = {
      onBallHit: (v: number) => soundEngine.playBallHit(v),
      onRailHit: (v: number, isJaw: boolean) => soundEngine.playRailHit(v, isJaw),
      onPocketDrop: () => soundEngine.playPocketDrop(),
    };

    let lastTime = performance.now();
    let frameId = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.25, (now - lastTime) / 1000);
      lastTime = now;
      const rs = renderStateRef.current;

      // 1. Animate Cue Stick Stroke (manual pullback OR automatic pullback -> forward strike)
      let cuePullback = 0;
      const anim = strokeAnimRef.current;
      if (anim.phase === 'pullback') {
        anim.progress += dt * 4.5;
        cuePullback = Math.min(1, anim.progress) * anim.startPullback;
        if (anim.progress >= 1) {
          anim.phase = 'forward';
          anim.progress = 0;
        }
      } else if (anim.phase === 'forward') {
        anim.progress += dt * 12.5;
        cuePullback =
          (1 - Math.min(1, anim.progress)) * anim.startPullback -
          Math.min(1, anim.progress) * 0.04;
        if (anim.progress >= 1) {
          anim.phase = 'idle';
          anim.progress = 0;
          cuePullback = 0;

          const cue = ballsRef.current.find((b) => b.id === 0 && !b.pocketed);
          if (cue) {
            const ev = createEmptyShotEvents();
            ev.cuePath.push({ x: cue.x, z: cue.z });
            const tId = preShotContextRef.current?.targetBallId ?? null;
            const tgt = tId ? ballsRef.current.find((b) => b.id === tId) : null;
            if (tgt) ev.targetPath.push({ x: tgt.x, z: tgt.z });
            shotEventsRef.current = ev;

            const strikeInput: ShotInput = {
              aimAngle: rs.aimAngle,
              speed: anim.pendingSpeed,
              tipX: rs.tipX,
              tipY: rs.tipY,
              elevationDeg: rs.elevationDeg,
              shaftType: rs.profile.shaftType,
              enableThrow: rs.profile.enableThrow,
              enableSquirt: rs.profile.enableSquirt,
            };

            // Save deterministic replay snapshot before striking
            if (!isReplayRunRef.current) {
              lastReplayRef.current = {
                initialBalls: cloneBalls(ballsRef.current),
                shot: strikeInput,
                targetBallId: tId,
              };
              setHasReplay(true);
            }

            soundEngine.playCueStrike(strikeInput.speed);
            strikeCueBall(cue, strikeInput);
            simRunningRef.current = true;
          }
        }
      }

      // 2. Advance 480Hz Physics (supports 1.0x real-time AND 0.25x slow-motion replay!)
      if (simRunningRef.current) {
        stepPhysics(
          ballsRef.current,
          tableGeometry,
          dt * timeScaleRef.current,
          rs.profile.enableThrow,
          shotEventsRef.current ?? undefined,
          preShotContextRef.current?.targetBallId ?? null,
          soundCallbacks
        );

        if (!areBallsMoving(ballsRef.current)) {
          simRunningRef.current = false;
          const wasReplay = isReplayRunRef.current;
          isReplayRunRef.current = false;
          timeScaleRef.current = 1.0;

          const finishedBalls = cloneBalls(ballsRef.current);
          const finishedEvents = shotEventsRef.current;

          setIsSimulating(false);
          setIsReplaying(false);
          setBalls(finishedBalls);
          setLastShotEvents(finishedEvents);

          if (wasReplay) {
            showToast('Slow-mo replay finished.');
          } else {
            const ctx = preShotContextRef.current;
            if (ctx && finishedEvents) {
              const pottedTarget =
                ctx.targetBallId !== null &&
                finishedEvents.pocketedIds.includes(ctx.targetBallId) &&
                !finishedEvents.cueScratched;

              setStats((prev) => {
                const next = structuredClone(prev);
                next.totalShots += 1;
                if (pottedTarget) {
                  next.pottedShots += 1;
                  next.currentStreak += 1;
                  next.bestStreak = Math.max(next.bestStreak, next.currentStreak);
                } else {
                  next.currentStreak = 0;
                }

                const bucket = getAngleBucket(ctx.cutAngleDeg);
                next.byAngle[bucket].attempts += 1;
                if (pottedTarget) next.byAngle[bucket].potted += 1;

                if (ctx.wasBlind && ctx.blindEval) {
                  next.blindAttempts += 1;
                  next.totalBlindErrorDeg += ctx.blindEval.absAngleErrorDeg;
                  next.byAngle[bucket].totalErrorDeg +=
                    ctx.blindEval.absAngleErrorDeg;
                  if (ctx.blindEval.grade === 'perfect') next.blindPerfect += 1;
                  else if (ctx.blindEval.grade === 'good') next.blindGood += 1;
                }
                saveStats(next);
                return next;
              });

              const finalCue = finishedBalls.find((b) => b.id === 0);
              const zone = ctx.positionZone;
              const landedInZone =
                Boolean(zone && finalCue && !finalCue.pocketed) &&
                Math.hypot(finalCue!.x - zone!.x, finalCue!.z - zone!.z) <=
                  zone!.radius;

              const seq = sequenceRef.current;
              if (seq.steps && seq.steps.length > 0) {
                const currentIdx = seq.index;
                const currentStep = seq.steps[currentIdx];
                if (pottedTarget) {
                  setSequenceCompleted((prev) =>
                    prev.includes(currentIdx) ? prev : [...prev, currentIdx]
                  );
                  const nextIdx = currentIdx + 1;
                  if (nextIdx < seq.steps.length) {
                    const nextStep = seq.steps[nextIdx];
                    showToast(
                      `Ball ${currentStep.targetBallId} potted! Next up: Ball ${nextStep.targetBallId} (cue ball reset).`
                    );
                    clearSequenceTimer();
                    sequenceTimerRef.current = window.setTimeout(() => {
                      sequenceTimerRef.current = null;
                      const latest = sequenceRef.current;
                      if (latest.steps) {
                        loadSequenceStepRef.current(
                          latest.steps,
                          nextIdx,
                          latest.tableGeometry,
                          latest.trainingMode
                        );
                      }
                    }, 950);
                  } else {
                    const isFocus = seq.focusStage !== null;
                    showToast(
                      isFocus
                        ? `10-Shot Focus Stage ${seq.focusStage} complete! Generating 10 fresh layouts...`
                        : 'Shaft Aiming 6-Stage Course 6/6 complete! Resetting to Ball 1.'
                    );
                    clearSequenceTimer();
                    sequenceTimerRef.current = window.setTimeout(() => {
                      sequenceTimerRef.current = null;
                      const latest = sequenceRef.current;
                      if (latest.focusStage !== null) {
                        const freshSteps = generateStageFocusSequence(
                          latest.tableGeometry,
                          latest.focusStage,
                          10
                        );
                        setSequenceSteps(freshSteps);
                        setSequenceCompleted([]);
                        loadSequenceStepRef.current(
                          freshSteps,
                          0,
                          latest.tableGeometry,
                          latest.trainingMode
                        );
                      } else if (latest.steps) {
                        setSequenceCompleted([]);
                        loadSequenceStepRef.current(
                          latest.steps,
                          0,
                          latest.tableGeometry,
                          latest.trainingMode
                        );
                      }
                    }, 1800);
                  }
                } else {
                  showToast(
                    finishedEvents.cueScratched
                      ? `Scratch! Resetting cue ball for Ball ${currentStep.targetBallId}.`
                      : `Missed — resetting cue ball for Ball ${currentStep.targetBallId}!`
                  );
                  clearSequenceTimer();
                  sequenceTimerRef.current = window.setTimeout(() => {
                    sequenceTimerRef.current = null;
                    const latest = sequenceRef.current;
                    if (latest.steps) {
                      loadSequenceStepRef.current(
                        latest.steps,
                        currentIdx,
                        latest.tableGeometry,
                        latest.trainingMode
                      );
                    }
                  }, 1150);
                }
              } else if (seq.trainingMode === 'quiz') {
                if (pottedTarget) {
                  showToast('Clean pot! Loading next Quiz question...');
                  clearSequenceTimer();
                  sequenceTimerRef.current = window.setTimeout(() => {
                    sequenceTimerRef.current = null;
                    if (sequenceRef.current.trainingMode === 'quiz') {
                      nextQuizShotRef.current();
                    }
                  }, 1350);
                } else if (finishedEvents.cueScratched) {
                  showToast('Scratch! Press R to retry or click Next Question →');
                } else {
                  showToast('Missed — press R to retry or click Next Question →');
                }
              } else if (finishedEvents.cueScratched) {
                showToast('Scratch! Cue ball pocketed — press R to reset.');
              } else if (pottedTarget && landedInZone) {
                showToast('Clean pot + perfect 9-ball shape in the leave zone!');
              } else if (pottedTarget) {
                showToast(
                  finishedEvents.jawHits > 0
                    ? 'Potted (off the pocket jaw)!'
                    : 'Clean pot!'
                );
              } else if (finishedEvents.jawHits > 0) {
                showToast('Rattled the jaws — check the 0.25× slow-mo replay!');
              } else if (finishedEvents.firstHitBallId === null) {
                showToast('Missed the object ball — try 0.25× replay or Reset (R).');
              }
            }
          }
        }
      }

      // 3. Render 3D Scene
      const inBlindUnrevealed =
        ((rs.trainingMode === 'blind' || rs.trainingMode === 'guided') &&
          !rs.blindEval) ||
        (rs.trainingMode === 'quiz' && rs.quizGuess === null);
      const aimSys: AimingSystem = rs.profile.aimingSystem ?? 'svb';
      const helpersActive =
        rs.trainingMode === 'learn'
          ? rs.showGhostBall
          : rs.trainingMode === 'blind' || rs.trainingMode === 'guided'
            ? Boolean(rs.blindEval)
            : rs.trainingMode === 'quiz'
              ? rs.quizGuess !== null
              : false;

      mgr.syncState(
        {
          balls: ballsRef.current,
          aimAngle: rs.aimAngle,
          cameraMode: rs.cameraMode,
          profile: rs.profile,
          tipX: rs.tipX,
          tipY: rs.tipY,
          elevationDeg: rs.elevationDeg,
          cuePullback,
          cueVisible: !simRunningRef.current && !rs.editMode,
          showGhostBall:
            helpersActive && (aimSys === 'ghost' || aimSys === 'both'),
          showSvbOverlay:
            helpersActive && (aimSys === 'svb' || aimSys === 'both'),
          showThrowLine: true,
          showCueAimLine: !inBlindUnrevealed,
          showShaftGuides:
            rs.profile.showShaftGuides &&
            !inBlindUnrevealed,
          predictedCuePath: rs.predictedCuePath,
          positionZone: rs.profile.showPositionZone ? rs.positionZone : null,
          aimAnalysis: rs.aimAnalysis,
          blindEvaluation: rs.blindEval,
          lastShotEvents: rs.profile.showShotTraces ? rs.lastShotEvents : null,
          isSimulating: simRunningRef.current || anim.phase !== 'idle',
          editMode: rs.editMode,
          aimZoom: rs.aimZoom,
        },
        dt
      );

      frameId = requestAnimationFrame(loop);
    };

    frameId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frameId);
      mgr.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleMoveBall]);

  // Execute Shot (either via button/Space OR direct Pull-Back release!)
  const fireShotWithSpeed = useCallback(
    (speedToUse: number, alreadyPulledBack: boolean) => {
      if (isSimulating || editMode || strokeAnimRef.current.phase !== 'idle') return;
      const cue = ballsRef.current.find((b) => b.id === 0 && !b.pocketed);
      if (!cue) {
        showToast('Cue ball is off the table — press R to reset.');
        return;
      }

      let computedBlind: BlindEvaluation | null = blindEval;
      if ((trainingMode === 'blind' || trainingMode === 'guided') && aimAnalysis) {
        computedBlind = evaluateBlindAim(
          ballsRef.current,
          tableGeometry,
          aimAnalysis,
          aimAngle,
          { ...shotPreviewOptions, speed: speedToUse }
        );
        setBlindEval(computedBlind);
      }

      preShotContextRef.current = {
        cutAngleDeg: aimAnalysis?.fraction.cutAngleDeg ?? 0,
        targetBallId: aimAnalysis?.targetBall.id ?? null,
        wasBlind: trainingMode === 'blind' || trainingMode === 'guided',
        blindEval: computedBlind,
        positionZone: profile.showPositionZone ? positionZone : null,
      };

      timeScaleRef.current = 1.0;
      isReplayRunRef.current = false;
      setCuePadOpen(false);
      setMobileFineAimOpen(false);
      setMobileSpeedOpen(false);
      setMobileToolsOpen(false);
      setLastShotEvents(null);
      setIsSimulating(true);
      setIsReplaying(false);

      const pullbackDist = 0.08 + ((speedToUse - 0.5) / 5.0) * 0.2;
      strokeAnimRef.current = {
        phase: alreadyPulledBack ? 'forward' : 'pullback',
        progress: 0,
        pendingSpeed: speedToUse,
        startPullback: pullbackDist,
      };
    },
    [
      isSimulating,
      editMode,
      blindEval,
      trainingMode,
      aimAnalysis,
      tableGeometry,
      aimAngle,
      shotPreviewOptions,
      profile.showPositionZone,
      positionZone,
      showToast,
    ]
  );

  const handleShoot = useCallback(() => {
    fireShotWithSpeed(shotSpeed, false);
  }, [fireShotWithSpeed, shotSpeed]);

  // 0.25x Slow-Motion Replay of the exact last shot!
  const handleSlowMoReplay = useCallback(() => {
    clearSequenceTimer();
    const saved = lastReplayRef.current;
    if (!saved || isSimulating || editMode) return;

    const restored = cloneBalls(saved.initialBalls);
    ballsRef.current = restored;
    setBalls(restored);
    setLastShotEvents(null);

    const cue = ballsRef.current.find((b) => b.id === 0 && !b.pocketed);
    if (!cue) return;

    const ev = createEmptyShotEvents();
    ev.cuePath.push({ x: cue.x, z: cue.z });
    const tgt = saved.targetBallId
      ? ballsRef.current.find((b) => b.id === saved.targetBallId)
      : null;
    if (tgt) ev.targetPath.push({ x: tgt.x, z: tgt.z });
    shotEventsRef.current = ev;

    preShotContextRef.current = {
      cutAngleDeg: 0,
      targetBallId: saved.targetBallId,
      wasBlind: false,
      blindEval: null,
      positionZone: null,
    };

    timeScaleRef.current = 0.25;
    isReplayRunRef.current = true;
    setIsSimulating(true);
    setIsReplaying(true);

    soundEngine.playCueStrike(saved.shot.speed);
    strikeCueBall(cue, saved.shot);
    simRunningRef.current = true;
    showToast('0.25× Slow-Mo Replay — switch cameras freely!');
  }, [clearSequenceTimer, isSimulating, editMode, showToast]);

  // Reveal Blind / Guided Aim without shooting
  const handleRevealBlind = useCallback(() => {
    if (!aimAnalysis) return;
    const ev = evaluateBlindAim(
      ballsRef.current,
      tableGeometry,
      aimAnalysis,
      aimAngle,
      shotPreviewOptions
    );
    setBlindEval(ev);
  }, [aimAnalysis, tableGeometry, aimAngle, shotPreviewOptions]);

  const handleSnapToGhost = useCallback(
    (useThrowComp: boolean) => {
      if (
        !aimAnalysis ||
        trainingMode === 'blind' ||
        (trainingMode === 'guided' && !blindEval) ||
        (trainingMode === 'quiz' && quizGuess === null)
      ) {
        return;
      }
      setAimAngle(
        useThrowComp ? aimAnalysis.compensatedAimAngle : aimAnalysis.geometricAimAngle
      );
      showToast(
        useThrowComp
          ? 'Aligned to throw-compensated line'
          : 'Aligned to geometric ideal line'
      );
    },
    [aimAnalysis, trainingMode, blindEval, quizGuess, showToast]
  );

  // Reset Shot to exact starting positions (key R)
  const handleResetShot = useCallback(() => {
    clearSequenceTimer();
    simRunningRef.current = false;
    isReplayRunRef.current = false;
    timeScaleRef.current = 1.0;
    strokeAnimRef.current.phase = 'idle';
    const restored = cloneBalls(resetSnapshot);
    ballsRef.current = restored;
    setBalls(restored);
    setIsSimulating(false);
    setIsReplaying(false);
    setBlindEval(null);
    setLastShotEvents(null);
    if (trainingMode === 'blind' || trainingMode === 'guided') {
      orientAimTowardTarget(
        restored,
        tableGeometry,
        preferredBallId,
        lockedPocketId,
        trainingMode
      );
    }
  }, [
    clearSequenceTimer,
    resetSnapshot,
    trainingMode,
    orientAimTowardTarget,
    tableGeometry,
    preferredBallId,
    lockedPocketId,
  ]);

  // Generate Random Training Shot (key N / Random button)
  const handleGenerateRandomShot = useCallback(
    (filterOverride?: RandomShotFilter) => {
      clearSequenceTimer();
      setSequenceSteps(null);
      setFocusStage(null);
      setSequenceTitle('Course');
      setSequenceIndex(0);
      setSequenceCompleted([]);
      setQuizGuess(null);
      const f = filterOverride ?? randomFilter;
      simRunningRef.current = false;
      isReplayRunRef.current = false;
      timeScaleRef.current = 1.0;
      strokeAnimRef.current.phase = 'idle';

      const generated = generateRandomShot(tableGeometry, f);
      ballsRef.current = generated.balls;
      setBalls(cloneBalls(generated.balls));
      setResetSnapshot(cloneBalls(generated.balls));
      setPositionZone(generated.positionZone);
      setActiveDrillId('random');
      setActiveTip(generated.tip);
      setLockedPocketId(generated.targetPocketId);
      setPreferredBallId(generated.targetBallId);
      setShotSpeed(2.0);
      setTipX(0);
      setTipY(0);
      setIsSimulating(false);
      setIsReplaying(false);
      setHasReplay(false);
      setBlindEval(null);
      setLastShotEvents(null);
      setEditMode(false);
      sceneRef.current?.resetStandingOrbit();
      orientAimTowardTarget(
        generated.balls,
        tableGeometry,
        generated.targetBallId,
        generated.targetPocketId,
        trainingMode
      );
      showToast(generated.tip);
    },
    [
      clearSequenceTimer,
      randomFilter,
      tableGeometry,
      orientAimTowardTarget,
      trainingMode,
      showToast,
    ]
  );

  // Start 10-Shot Focus Drill for a single SVB stage (1..6)
  const handleStartStageFocus = useCallback(
    (stage: SvbStageNumber) => {
      clearSequenceTimer();
      simRunningRef.current = false;
      isReplayRunRef.current = false;
      timeScaleRef.current = 1.0;
      strokeAnimRef.current.phase = 'idle';

      const meta = SVB_STAGE_META.find((m) => m.stage === stage) ?? SVB_STAGE_META[3];
      const steps = generateStageFocusSequence(tableGeometry, stage, 10);
      const nextMode: TrainingMode = trainingMode === 'quiz' ? 'learn' : trainingMode;
      if (trainingMode === 'quiz') {
        setTrainingMode('learn');
      }
      setQuizGuess(null);
      setActiveDrillId(`focus-stage-${stage}`);
      setFocusStage(stage);
      setSequenceTitle(`Focus · ${meta.compactLabel}`);
      setSequenceSteps(steps);
      setSequenceCompleted([]);
      setPositionZone(null);
      setShotSpeed(2.0);
      setTipX(0);
      setTipY(stage === 1 ? -0.2 : 0);
      setHasReplay(false);
      sceneRef.current?.resetStandingOrbit();
      loadSequenceStep(steps, 0, tableGeometry, nextMode);
      showToast(
        `10-Shot Focus started: ${meta.compactLabel} (${meta.angleRangeLabel}) — 10 varied layouts!`
      );
    },
    [clearSequenceTimer, tableGeometry, trainingMode, loadSequenceStep, showToast]
  );

  // Generate next balanced random shot for the Stage Quiz
  const handleNextQuizShot = useCallback(() => {
    clearSequenceTimer();
    setSequenceSteps(null);
    setFocusStage(null);
    setSequenceTitle('Course');
    setSequenceIndex(0);
    setSequenceCompleted([]);
    simRunningRef.current = false;
    isReplayRunRef.current = false;
    timeScaleRef.current = 1.0;
    strokeAnimRef.current.phase = 'idle';

    // Pick balanced random SVB stage 1..6, avoiding immediate repeat, and alternate Left/Right cuts!
    const stages: SvbStageNumber[] = [1, 2, 3, 4, 5, 6];
    const pool = stages.filter((s) => s !== lastQuizStageRef.current);
    const chosenStage = pool[Math.floor(Math.random() * pool.length)];
    lastQuizStageRef.current = chosenStage;
    const nextSide: 'left' | 'right' =
      lastQuizSideRef.current === 'left' ? 'right' : 'left';
    lastQuizSideRef.current = nextSide;

    const generated = generateStageShot(
      tableGeometry,
      chosenStage,
      undefined,
      nextSide
    );
    ballsRef.current = generated.balls;
    setBalls(cloneBalls(generated.balls));
    setResetSnapshot(cloneBalls(generated.balls));
    setPositionZone(null);
    setActiveDrillId('quiz');
    setActiveTip('Stage Quiz: read the angle first (Key 2/5) and pick your ferrule reference!');
    setLockedPocketId(generated.targetPocketId);
    setPreferredBallId(generated.targetBallId);
    setShotSpeed(2.0);
    setTipX(0);
    setTipY(chosenStage === 1 ? -0.2 : 0);
    setIsSimulating(false);
    setIsReplaying(false);
    setHasReplay(false);
    setBlindEval(null);
    setQuizGuess(null);
    setLastShotEvents(null);
    setEditMode(false);
    sceneRef.current?.resetStandingOrbit();
    orientAimTowardTarget(
      generated.balls,
      tableGeometry,
      generated.targetBallId,
      generated.targetPocketId,
      'quiz'
    );
  }, [clearSequenceTimer, tableGeometry, orientAimTowardTarget]);

  nextQuizShotRef.current = handleNextQuizShot;

  const handleQuizAnswer = useCallback(
    (guessedStage: SvbStageNumber) => {
      if (!aimAnalysis || quizGuess !== null) return;
      const actualStage = aimAnalysis.svb.stage;
      const isCorrect = guessedStage === actualStage;
      setQuizGuess(guessedStage);
      setQuizStats((prev) => ({
        total: prev.total + 1,
        correct: prev.correct + (isCorrect ? 1 : 0),
        streak: isCorrect ? prev.streak + 1 : 0,
      }));
      if (isCorrect) {
        showToast(`Correct! ${aimAnalysis.svb.compactCue} (${aimAnalysis.fraction.cutAngleDeg.toFixed(1)}°)`);
      } else {
        showToast(`Correct answer: ${aimAnalysis.svb.compactCue} (${aimAnalysis.fraction.cutAngleDeg.toFixed(1)}°)`);
      }
    },
    [aimAnalysis, quizGuess, showToast]
  );

  // Load Drill
  const handleSelectDrill = useCallback(
    (drill: DrillDefinition) => {
      clearSequenceTimer();
      simRunningRef.current = false;
      isReplayRunRef.current = false;
      timeScaleRef.current = 1.0;
      strokeAnimRef.current.phase = 'idle';
      setActiveDrillId(drill.id);
      setFocusStage(null);
      setSequenceTitle('Course');
      setQuizGuess(null);
      setPositionZone(instantiatePositionZone(drill.positionZone, tableGeometry));
      setShotSpeed(drill.recommendedSpeed);
      setTipX(0);
      setTipY(0);
      setHasReplay(false);
      sceneRef.current?.resetStandingOrbit();

      if (drill.sequenceSteps && drill.sequenceSteps.length > 0) {
        setSequenceSteps(drill.sequenceSteps);
        setSequenceCompleted([]);
        loadSequenceStep(drill.sequenceSteps, 0, tableGeometry, trainingMode);
        showToast(
          'Shaft Aiming 6-Stage Course started: 1 ball at a time (1→6), cue ball resets automatically!'
        );
        return;
      }

      setSequenceSteps(null);
      setSequenceIndex(0);
      setSequenceCompleted([]);
      const spawned = instantiateDrillBalls(drill, tableGeometry);
      ballsRef.current = spawned;
      setBalls(spawned);
      setResetSnapshot(cloneBalls(spawned));
      setActiveTip(drill.tip);
      setLockedPocketId(drill.targetPocketId);
      setPreferredBallId(drill.targetBallId);
      setIsSimulating(false);
      setIsReplaying(false);
      setBlindEval(null);
      setLastShotEvents(null);
      setEditMode(false);
      orientAimTowardTarget(
        spawned,
        tableGeometry,
        drill.targetBallId,
        drill.targetPocketId,
        trainingMode
      );
    },
    [
      clearSequenceTimer,
      tableGeometry,
      loadSequenceStep,
      orientAimTowardTarget,
      trainingMode,
      showToast,
    ]
  );

  const handleLoadFullRack = useCallback(() => {
    clearSequenceTimer();
    setSequenceSteps(null);
    setFocusStage(null);
    setSequenceTitle('Course');
    setSequenceIndex(0);
    setSequenceCompleted([]);
    setQuizGuess(null);
    simRunningRef.current = false;
    isReplayRunRef.current = false;
    timeScaleRef.current = 1.0;
    strokeAnimRef.current.phase = 'idle';
    const rack = createFullNineBallRack(tableGeometry);
    ballsRef.current = rack;
    setBalls(rack);
    setResetSnapshot(cloneBalls(rack));
    setPositionZone(null);
    setActiveDrillId('full-9ball');
    setActiveTip('Full 9-ball rack set up — use max power for the break!');
    setLockedPocketId(null);
    setPreferredBallId(1);
    setShotSpeed(4.8);
    setTipX(0);
    setTipY(0);
    setIsSimulating(false);
    setIsReplaying(false);
    setHasReplay(false);
    setBlindEval(null);
    setLastShotEvents(null);
    setEditMode(false);
    setAimAngle(0);
  }, [clearSequenceTimer, tableGeometry]);

  const handleSaveCustomDrill = useCallback(
    (name: string) => {
      const maxX = tableGeometry.halfL - BALL_RADIUS * 1.45;
      const maxZ = tableGeometry.halfW - BALL_RADIUS * 1.45;
      const active = ballsRef.current.filter((b) => !b.pocketed);
      const firstObj = active.find((b) => b.id > 0)?.id ?? 1;
      const newDrill: DrillDefinition = {
        id: `custom-${Date.now()}`,
        name,
        category: '9-Ball',
        difficulty: 'Medium',
        description: 'Custom saved practice shot',
        tip: 'Custom shot — press R anytime to repeat.',
        targetPocketId: lockedPocketId ?? 'TR',
        targetBallId: preferredBallId ?? firstObj,
        recommendedSpeed: shotSpeed,
        isCustom: true,
        balls: active.map((b) => ({
          id: b.id,
          nx: Math.max(-0.98, Math.min(0.98, b.x / maxX)),
          nz: Math.max(-0.98, Math.min(0.98, b.z / maxZ)),
        })),
      };
      const updated = [newDrill, ...customDrills];
      setCustomDrills(updated);
      saveCustomDrills(updated);
      setActiveDrillId(newDrill.id);
      showToast(`Saved shot “${name}”!`);
    },
    [tableGeometry, lockedPocketId, preferredBallId, shotSpeed, customDrills, showToast]
  );

  const handleDeleteCustomDrill = useCallback(
    (id: string) => {
      const updated = customDrills.filter((d) => d.id !== id);
      setCustomDrills(updated);
      saveCustomDrills(updated);
    },
    [customDrills]
  );

  const handleToggleBallOnTable = useCallback(
    (ballId: number) => {
      const exists = ballsRef.current.some((b) => b.id === ballId && !b.pocketed);
      let next: BallState[];
      if (exists) {
        const objsRemaining = ballsRef.current.filter(
          (b) => b.id > 0 && !b.pocketed && b.id !== ballId
        );
        if (objsRemaining.length === 0) {
          showToast('At least 1 object ball must remain on the table.');
          return;
        }
        next = ballsRef.current.filter((b) => b.id !== ballId);
      } else {
        const clean = ballsRef.current.filter((b) => b.id !== ballId);
        let px = 0.1 * ((ballId % 3) - 1);
        let pz = 0.1 * (Math.floor(ballId / 3) - 1);
        for (let tries = 0; tries < 20; tries++) {
          const hit = clean.some(
            (o) => !o.pocketed && Math.hypot(o.x - px, o.z - pz) < 2.3 * BALL_RADIUS
          );
          if (!hit) break;
          px += 0.08;
          if (px > tableGeometry.halfL - 0.15) {
            px = -0.3;
            pz += 0.08;
          }
        }
        next = [...clean, createBall(ballId, px, pz)];
      }
      ballsRef.current = next;
      setBalls(cloneBalls(next));
      setResetSnapshot(cloneBalls(next));
    },
    [tableGeometry, showToast]
  );

  const handleUpdateProfile = useCallback((patch: Partial<PlayerProfile>) => {
    setProfile((prev) => {
      const next = { ...prev, ...patch };
      saveProfile(next);
      return next;
    });
  }, []);

  // Live interactive Cut-Angle Lab (0°..55°, any of the 4 corners, Left or Right Cut)
  const applyAngleLab = useCallback(
    (corner: CornerPocketId, deg: number, side: 'left' | 'right') => {
      clearSequenceTimer();
      setSequenceSteps(null);
      setFocusStage(null);
      setSequenceTitle('Course');
      setSequenceIndex(0);
      setSequenceCompleted([]);
      setQuizGuess(null);
      simRunningRef.current = false;
      isReplayRunRef.current = false;
      timeScaleRef.current = 1.0;
      strokeAnimRef.current.phase = 'idle';

      const lab = buildAngleLabShot(tableGeometry, corner, deg, side);
      ballsRef.current = lab.balls;
      setBalls(cloneBalls(lab.balls));
      setResetSnapshot(cloneBalls(lab.balls));
      setPositionZone(null);
      setActiveDrillId('angle-lab');
      setActiveTip(lab.tip);
      setLockedPocketId(lab.targetPocketId);
      setPreferredBallId(lab.targetBallId);
      setShotSpeed(2.0);
      setTipX(0);
      setTipY(deg < 4 ? -0.45 : 0);
      setIsSimulating(false);
      setIsReplaying(false);
      setBlindEval(null);
      setLastShotEvents(null);
      setEditMode(false);
      orientAimTowardTarget(
        lab.balls,
        tableGeometry,
        lab.targetBallId,
        lab.targetPocketId,
        trainingMode === 'quiz' ? 'learn' : trainingMode
      );
    },
    [clearSequenceTimer, tableGeometry, orientAimTowardTarget, trainingMode]
  );

  // Switch the 6-Stage Course cleanly to ANY of the 4 corners (TR/BR/TL/BL -> Left & Right cuts!)
  const handleChangeCourseCorner = useCallback(
    (corner: CornerPocketId) => {
      const courseDrill = BUILTIN_DRILLS.find((d) => d.id === 'svb-video-arc');
      if (!courseDrill?.sequenceSteps) return;
      setCourseCorner(corner);
      const transformed = transformCourseForCorner(courseDrill.sequenceSteps, corner);
      setSequenceSteps(transformed);
      setSequenceCompleted([]);
      setSequenceTitle(`Course · ${POCKET_DISPLAY_LABELS[corner]}`);
      loadSequenceStep(transformed, sequenceIndex, tableGeometry, trainingMode);
      const cutLabel = corner === 'BR' || corner === 'TL' ? 'Right Cuts' : 'Left Cuts';
      showToast(`6-Stage Course switched to ${POCKET_DISPLAY_LABELS[corner]} (${cutLabel})!`);
    },
    [loadSequenceStep, sequenceIndex, tableGeometry, trainingMode, showToast]
  );

  const handleSwitchMode = useCallback(
    (nextMode: TrainingMode) => {
      setTrainingMode(nextMode);
      setBlindEval(null);
      if (nextMode === 'blind') {
        setQuizGuess(null);
        orientAimTowardTarget(
          ballsRef.current,
          tableGeometry,
          preferredBallId,
          lockedPocketId,
          'blind'
        );
        showToast('Blind Mode: check Contact View (Key 5) first, then aim!');
      } else if (nextMode === 'guided') {
        setQuizGuess(null);
        orientAimTowardTarget(
          ballsRef.current,
          tableGeometry,
          preferredBallId,
          lockedPocketId,
          'guided'
        );
        showToast('Guided Mode: lines hidden — align your ferrule yourself using the top cue!');
      } else if (nextMode === 'quiz') {
        setAngleLabOpen(false);
        handleNextQuizShot();
        showToast('Stage Quiz: identify the stage first, then shoot!');
      } else {
        setQuizGuess(null);
      }
    },
    [
      orientAimTowardTarget,
      tableGeometry,
      preferredBallId,
      lockedPocketId,
      handleNextQuizShot,
      showToast,
    ]
  );

  // Keyboard shortcuts for MacBook
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (e.key === '1') setCameraMode('queue');
      else if (e.key === '2') {
        sceneRef.current?.resetStandingOrbit();
        setCameraMode('standing');
      } else if (e.key === '3') setCameraMode('topdown');
      else if (e.key === '4') setCameraMode('pocket');
      else if (e.key === '5') setCameraMode('contact');
      else if (e.key === 'g' || e.key === 'G') setShowGhostBall((v) => !v);
      else if (e.key === 'z' || e.key === 'Z') setAimZoom((v) => !v);
      else if (e.key === 'm' || e.key === 'M') setSvbMapOpen((v) => !v);
      else if (e.key === 'Escape') setSvbMapOpen(false);
      else if (e.key === 'r' || e.key === 'R') handleResetShot();
      else if (e.key === 'n' || e.key === 'N') {
        if (trainingMode === 'quiz') handleNextQuizShot();
        else handleGenerateRandomShot();
      } else if (e.key === 'b' || e.key === 'B') {
        handleSwitchMode(trainingMode === 'blind' ? 'learn' : 'blind');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const step = e.shiftKey ? 0.05 : 0.25;
        setAimAngle((a) => normalizeAngle(a - (step * Math.PI) / 180));
        setBlindEval(null);
        setLastShotEvents(null);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 0.05 : 0.25;
        setAimAngle((a) => normalizeAngle(a + (step * Math.PI) / 180));
        setBlindEval(null);
        setLastShotEvents(null);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setShotSpeed((s) => Math.min(5.5, Math.round((s + 0.2) * 10) / 10));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setShotSpeed((s) => Math.max(0.5, Math.round((s - 0.2) * 10) / 10));
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleShoot();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleResetShot,
    handleGenerateRandomShot,
    handleNextQuizShot,
    handleShoot,
    handleSwitchMode,
    trainingMode,
  ]);

  const speedLabel =
    shotSpeed < 1.3
      ? 'Soft'
      : shotSpeed < 2.4
        ? 'Medium'
        : shotSpeed < 3.6
          ? 'Firm'
          : 'Power';

  const hideTelemetry =
    (trainingMode === 'blind' && !blindEval) ||
    (trainingMode === 'quiz' && quizGuess === null);
  const activeAimSys: AimingSystem =
    profile.aimingSystem === 'ghost' || profile.aimingSystem === 'both'
      ? profile.aimingSystem
      : 'svb';
  const activeEdgeInfo = aimAnalysis ? aimAnalysis.svb : null;

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#0a0f18] select-none">
      {/* 100% Fullscreen 3D Canvas */}
      <div ref={canvasHostRef} className="absolute inset-0 w-full h-full" />

      {/* TOP HUD STACK (Prevents overlap on narrow mobile screens when controls wrap) */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 z-20 p-2.5 sm:p-3.5 flex flex-col gap-2">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-1.5 sm:gap-2">
          {/* Row 1 (Mobile: Mode + Quick Tools left, Menu button top-right corner!) */}
          <div className="pointer-events-auto flex items-center justify-between sm:justify-start gap-1.5 w-full sm:w-auto">
            <div className="flex items-center gap-1.5 flex-wrap">
            {/* Mobile (<sm): compact Mode Dropdown (40px thumb-friendly) */}
            <div className="relative sm:hidden">
              <button
                type="button"
                onClick={() => {
                  setModeMenuOpen((v) => !v);
                  setOverlayMenuOpen(false);
                }}
                className={`h-10 flex items-center gap-1.5 px-3.5 rounded-full border backdrop-blur-md text-sm font-extrabold shadow-lg transition ${
                  trainingMode === 'blind'
                    ? 'bg-amber-400 border-amber-300 text-slate-950'
                    : trainingMode === 'guided'
                      ? 'bg-orange-400 border-orange-300 text-slate-950'
                      : trainingMode === 'quiz'
                        ? 'bg-violet-400 border-violet-300 text-slate-950'
                        : 'bg-sky-400 border-sky-300 text-slate-950'
                }`}
                aria-expanded={modeMenuOpen}
                aria-haspopup="listbox"
              >
                <span>
                  {trainingMode === 'learn'
                    ? 'Learn'
                    : trainingMode === 'guided'
                      ? 'Guided'
                      : trainingMode === 'blind'
                        ? 'Blind'
                        : 'Quiz'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${modeMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {modeMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setModeMenuOpen(false)}
                  />
                  <div className="absolute left-0 top-full mt-1.5 z-40 w-52 rounded-2xl bg-slate-950/95 border border-slate-700/80 backdrop-blur-xl shadow-2xl p-1.5 flex flex-col gap-0.5">
                    {(
                      [
                        { id: 'learn', label: 'Learn', hint: 'Full visual guides', dot: 'bg-sky-400' },
                        { id: 'guided', label: 'Guided', hint: 'HUD only, aim yourself', dot: 'bg-orange-400' },
                        { id: 'blind', label: 'Blind', hint: 'No guides until Check', dot: 'bg-amber-400' },
                        { id: 'quiz', label: 'Quiz', hint: 'Guess the Shaft Aiming stage', dot: 'bg-violet-400' },
                      ] as const
                    ).map(({ id, label, hint, dot }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          handleSwitchMode(id);
                          setModeMenuOpen(false);
                        }}
                        className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition ${
                          trainingMode === id
                            ? 'bg-slate-800/95 text-white'
                            : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dot}`} />
                        <div className="leading-tight">
                          <div className="text-sm font-bold">{label}</div>
                          <div className="text-[11px] text-slate-400">{hint}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Desktop (sm+): inline Mode Pills */}
            <div className="hidden sm:flex items-center rounded-full bg-slate-950/80 border border-slate-700/70 backdrop-blur-md p-0.5 shadow-lg">
              {(
                [
                  { id: 'learn', label: 'Learn' },
                  { id: 'guided', label: 'Guided' },
                  { id: 'blind', label: 'Blind' },
                  { id: 'quiz', label: 'Quiz' },
                ] as const
              ).map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSwitchMode(id)}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold transition ${
                    trainingMode === id
                      ? id === 'blind'
                        ? 'bg-amber-400 text-slate-950 shadow'
                        : id === 'guided'
                          ? 'bg-orange-400 text-slate-950 shadow'
                          : id === 'quiz'
                            ? 'bg-violet-400 text-slate-950 shadow'
                            : 'bg-sky-400 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setAngleLabOpen(false);
                if (trainingMode === 'quiz') handleNextQuizShot();
                else handleGenerateRandomShot();
              }}
              className="w-10 h-10 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1.5 flex items-center justify-center gap-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 backdrop-blur-md text-[11px] font-bold text-emerald-200 shadow-lg transition"
              title="Generate new random shot (Key N)"
              aria-label={trainingMode === 'quiz' ? 'Next Question' : 'Random Shot'}
            >
              <Shuffle className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">
                {trainingMode === 'quiz' ? 'Next' : 'Random'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                const nextOpen = !angleLabOpen;
                setAngleLabOpen(nextOpen);
                if (nextOpen) {
                  if (trainingMode === 'quiz') setTrainingMode('learn');
                  applyAngleLab(angleLabCorner, angleLabDeg, angleLabSide);
                }
              }}
              className={`w-10 h-10 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1.5 flex items-center justify-center gap-1 rounded-full border backdrop-blur-md text-[11px] font-bold shadow-lg transition ${
                angleLabOpen
                  ? 'bg-orange-400 border-orange-300 text-slate-950'
                  : 'bg-orange-500/15 hover:bg-orange-500/30 border-orange-400/40 text-orange-200'
              }`}
              title="Interactive 0°–55° Cut-Angle Slider + Left/Right Mirror"
              aria-label="Angle Lab"
            >
              <DraftingCompass className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Angle Lab</span>
            </button>

            <button
              type="button"
              onClick={() => setSvbMapOpen((v) => !v)}
              className={`w-10 h-10 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1.5 flex items-center justify-center gap-1 rounded-full border backdrop-blur-md text-[11px] font-bold shadow-lg transition ${
                svbMapOpen
                  ? 'bg-cyan-400 border-cyan-300 text-slate-950'
                  : 'bg-cyan-500/15 hover:bg-cyan-500/30 border-cyan-400/40 text-cyan-200'
              }`}
              title="Open visual Shaft Aiming 6-Stage Map (Key M)"
              aria-label="Shaft Map"
            >
              <Compass className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Shaft Map</span>
            </button>

            {/* Desktop (sm+) Sound toggle — on mobile, audio toggle lives cleanly in Drills & Profile */}
            <button
              type="button"
              onClick={() =>
                handleUpdateProfile({ soundEnabled: !profile.soundEnabled })
              }
              className="hidden sm:flex p-1.5 rounded-full bg-slate-950/80 hover:bg-slate-900 border border-slate-700/70 backdrop-blur-md text-slate-300 hover:text-white shadow-lg transition"
              title={profile.soundEnabled ? 'Mute sound' : 'Enable sound'}
            >
              {profile.soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-sky-300" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-slate-500" />
              )}
            </button>
            </div>

            {/* Mobile (<sm): Settings / Drills Menu pinned cleanly to top-right corner (40px) */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="sm:hidden w-10 h-10 flex items-center justify-center rounded-full bg-slate-950/85 hover:bg-slate-900 border border-slate-700/80 backdrop-blur-md text-white shadow-lg shrink-0"
              title="Drills & Profile Settings"
              aria-label="Drills & Profile Settings"
            >
              <Menu className="w-5 h-5 text-sky-400" />
            </button>
          </div>

          {/* Row 2 on Mobile (Full Width Option-A Icon + Short Label Camera Bar) / Right Side on Desktop */}
          <div className="pointer-events-auto flex items-center gap-1.5 w-full sm:w-auto">
            <div className="flex items-center w-full sm:w-auto rounded-2xl sm:rounded-full bg-slate-950/85 border border-slate-700/70 backdrop-blur-md p-0.5 shadow-lg">
              {(
                [
                  { id: 'queue', label: 'Cue', mobileLabel: 'Cue', key: '1', Icon: Eye },
                  { id: 'standing', label: 'Stand Up', mobileLabel: 'Stand', key: '2', Icon: User },
                  { id: 'contact', label: 'Contact Point', mobileLabel: 'Contact', key: '5', Icon: Crosshair },
                  { id: 'topdown', label: 'Top', mobileLabel: 'Top', key: '3', Icon: LayoutGrid },
                  { id: 'pocket', label: 'Pocket', mobileLabel: 'Pocket', key: '4', Icon: CircleDot },
                ] as const
              ).map(({ id, label, mobileLabel, key, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (id === 'standing') sceneRef.current?.resetStandingOrbit();
                    setCameraMode(id);
                  }}
                  title={`Camera: ${label} (Key ${key})`}
                  className={`flex-1 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-0 whitespace-nowrap px-1.5 sm:px-2.5 py-1.5 sm:py-1 rounded-xl sm:rounded-full transition ${
                    cameraMode === id
                      ? 'bg-slate-100 text-slate-950 font-bold shadow-sm'
                      : 'text-slate-300 hover:text-white font-medium'
                  }`}
                >
                  <Icon className="w-4 h-4 sm:hidden shrink-0" />
                  <span className="sm:hidden text-[11px] leading-none">{mobileLabel}</span>
                  <span className="hidden sm:inline text-[11px]">{label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-950/85 hover:bg-slate-900 border border-slate-700/80 backdrop-blur-md text-xs font-semibold text-white shadow-lg"
            >
              <Menu className="w-4 h-4 text-sky-400" />
              <span>Drills &amp; Profile</span>
            </button>
          </div>
        </div>

        {/* LIVE AIMING TELEMETRY HUD (Structured 2-Column Card on Mobile, Sleek 1-Row Pill on Desktop) */}
        {!hideTelemetry && aimAnalysis && !editMode && (
          <div className="flex justify-center w-full">
            {/* MOBILE (<sm): Structured 2-Column HUD Card with large 116x56 Shaft+Ball diagram */}
            <div
              className="pointer-events-auto sm:hidden w-full flex items-center gap-2.5 p-2 rounded-2xl bg-slate-950/90 border border-slate-700/80 backdrop-blur-md shadow-xl"
              title={activeEdgeInfo?.detail || activeTip}
            >
              {/* Left Column: Big, crystal-clear Shaft + Object Ball diagram */}
              {activeAimSys !== 'ghost' && activeEdgeInfo && (
                <FerruleAimDiagram
                  svb={activeEdgeInfo}
                  cutDirection={aimAnalysis.fraction.cutDirection}
                  cutAngleDeg={aimAnalysis.fraction.cutAngleDeg}
                  ballColor={
                    BALL_COLORS[aimAnalysis.targetBall.id]?.color ?? '#facc15'
                  }
                  className="w-[116px] h-[56px] shrink-0 rounded-xl bg-slate-900/95 border border-slate-700/80"
                />
              )}

              {/* Right Column: Top row (Seamless Split-Pill: Angle+Stage + Overlay Dropdown, plus Align Icon) & Bottom row (Target Cue) */}
              <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  {/* Seamless Split-Pill: Angle+Stage Badge (flex-1) docked directly onto Overlay Dropdown */}
                  <div className="flex-1 min-w-0 flex items-stretch">
                    <div
                      className={`flex-1 min-w-0 h-7 inline-flex items-center justify-center gap-1.5 px-2.5 border leading-none ${
                        trainingMode === 'learn' ||
                        (trainingMode === 'quiz' && quizGuess !== null)
                          ? 'rounded-l-full rounded-r-none border-r-0'
                          : 'rounded-full'
                      } ${
                        activeAimSys !== 'ghost' && activeEdgeInfo
                          ? activeEdgeInfo.targetZone === 'cueball'
                            ? 'bg-pink-500/15 border-pink-400/50 text-pink-100'
                            : activeEdgeInfo.targetZone === 'contact'
                              ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-100'
                              : 'bg-orange-500/15 border-orange-400/50 text-orange-100'
                          : 'bg-sky-500/15 border-sky-400/45 text-sky-100'
                      }`}
                    >
                      <span className="font-mono font-extrabold text-white text-xs">
                        {aimAnalysis.fraction.cutAngleDeg.toFixed(1)}°
                      </span>
                      {activeAimSys !== 'ghost' && activeEdgeInfo && (
                        <>
                          <span className="w-px h-3 bg-white/20" />
                          <span
                            className={`text-xs font-extrabold ${
                              activeEdgeInfo.targetZone === 'cueball'
                                ? 'text-pink-300'
                                : activeEdgeInfo.targetZone === 'contact'
                                  ? 'text-cyan-300'
                                  : 'text-orange-300'
                            }`}
                          >
                            S{activeEdgeInfo.stage}
                          </span>
                        </>
                      )}
                    </div>

                    {(trainingMode === 'learn' ||
                      (trainingMode === 'quiz' && quizGuess !== null)) && (
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setOverlayMenuOpen((v) => !v);
                            setModeMenuOpen(false);
                          }}
                          className={`h-7 flex items-center gap-1 px-2.5 rounded-r-full rounded-l-none border text-xs font-bold leading-none transition ${
                            !showGhostBall
                              ? 'bg-slate-800 border-slate-600 text-slate-200'
                              : activeAimSys === 'ghost'
                                ? 'bg-sky-400 border-sky-300 text-slate-950'
                                : 'bg-orange-400 border-orange-300 text-slate-950'
                          }`}
                        >
                          <span>
                            {!showGhostBall
                              ? 'Off'
                              : activeAimSys === 'svb'
                                ? 'Shaft'
                                : activeAimSys === 'ghost'
                                  ? 'Ghost'
                                  : 'Both'}
                          </span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform ${overlayMenuOpen ? 'rotate-180' : ''}`}
                          />
                        </button>

                        {overlayMenuOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-30"
                              onClick={() => setOverlayMenuOpen(false)}
                            />
                            <div className="absolute right-0 top-full mt-1.5 z-40 w-44 rounded-2xl bg-slate-950/95 border border-slate-700/80 backdrop-blur-xl shadow-2xl p-1.5 flex flex-col gap-0.5">
                              {trainingMode === 'learn' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowGhostBall(false);
                                    setOverlayMenuOpen(false);
                                  }}
                                  className={`flex items-center justify-between px-3 py-2 rounded-xl text-sm font-bold transition ${
                                    !showGhostBall
                                      ? 'bg-slate-800 text-white'
                                      : 'text-slate-300 hover:bg-slate-900'
                                  }`}
                                >
                                  <span>Off</span>
                                  <span className="text-[11px] font-normal text-slate-400">
                                    No lines
                                  </span>
                                </button>
                              )}
                              {(
                                [
                                  { id: 'svb', label: 'Shaft', hint: '6-Stage' },
                                  { id: 'ghost', label: 'Ghost', hint: 'Ghost Ball' },
                                  { id: 'both', label: 'Both', hint: 'Compare' },
                                ] as { id: AimingSystem; label: string; hint: string }[]
                              ).map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => {
                                    setShowGhostBall(true);
                                    handleUpdateProfile({ aimingSystem: opt.id });
                                    setOverlayMenuOpen(false);
                                  }}
                                  className={`flex items-center justify-between px-3 py-2 rounded-xl text-sm font-bold transition ${
                                    showGhostBall && activeAimSys === opt.id
                                      ? 'bg-slate-800 text-white'
                                      : 'text-slate-300 hover:bg-slate-900'
                                  }`}
                                >
                                  <span>{opt.label}</span>
                                  <span className="text-[11px] font-normal text-slate-400">
                                    {opt.hint}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Align Icon-Only Button */}
                  {(trainingMode === 'learn' ||
                    (trainingMode === 'quiz' && quizGuess !== null)) && (
                    <button
                      type="button"
                      onClick={() => handleSnapToGhost(true)}
                      className="w-7 h-7 rounded-full bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200 flex items-center justify-center shrink-0 transition"
                      title="Align to true pocket line (incl. Throw & Squirt)"
                      aria-label="Align to pocket line"
                    >
                      <Crosshair className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Bottom row: Full-width crisp Target Cue Badge */}
                {activeAimSys !== 'ghost' && activeEdgeInfo ? (
                  <div
                    className={`w-full px-2.5 py-1 rounded-xl border text-xs font-extrabold tracking-tight text-center leading-snug ${
                      activeEdgeInfo.targetZone === 'cueball'
                        ? 'bg-pink-500/20 border-pink-400/60 text-pink-100'
                        : activeEdgeInfo.targetZone === 'contact'
                          ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-100'
                          : 'bg-orange-500/20 border-orange-400/60 text-orange-100'
                    }`}
                    title={activeEdgeInfo.detail}
                  >
                    {activeEdgeInfo.compactCue}
                  </div>
                ) : (
                  <div className="w-full px-2.5 py-1 rounded-xl bg-sky-500/15 border border-sky-400/40 text-sky-200 text-xs font-bold text-center">
                    {aimAnalysis.fraction.label} ({aimAnalysis.fraction.overlapPercent}% overlap)
                  </div>
                )}
              </div>
            </div>

            {/* DESKTOP (sm+): Sleek 1-Row Telemetry Pill */}
            <div
              className="pointer-events-auto hidden sm:flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 px-3 py-1.5 rounded-full bg-slate-950/85 border border-slate-700/75 backdrop-blur-md shadow-xl text-xs max-w-full"
              title={activeEdgeInfo?.detail || activeTip}
            >
              {/* Unified Angle + Stage Combo Badge */}
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border leading-none ${
                  activeAimSys !== 'ghost' && activeEdgeInfo
                    ? activeEdgeInfo.targetZone === 'cueball'
                      ? 'bg-pink-500/15 border-pink-400/50'
                      : activeEdgeInfo.targetZone === 'contact'
                        ? 'bg-cyan-500/15 border-cyan-400/50'
                        : 'bg-orange-500/15 border-orange-400/50'
                    : 'bg-sky-500/15 border-sky-400/45'
                }`}
              >
                <span className="font-mono font-extrabold text-slate-100">
                  {aimAnalysis.fraction.cutAngleDeg.toFixed(1)}°
                </span>
                {activeAimSys !== 'ghost' && activeEdgeInfo && (
                  <>
                    <span className="w-px h-2.5 bg-white/20" />
                    <span
                      className={`text-[11px] font-extrabold ${
                        activeEdgeInfo.targetZone === 'cueball'
                          ? 'text-pink-300'
                          : activeEdgeInfo.targetZone === 'contact'
                            ? 'text-cyan-300'
                            : 'text-orange-300'
                      }`}
                    >
                      S{activeEdgeInfo.stage}
                    </span>
                  </>
                )}
              </span>

              {activeAimSys !== 'ghost' && activeEdgeInfo && (
                <>
                  <FerruleAimDiagram
                    svb={activeEdgeInfo}
                    cutDirection={aimAnalysis.fraction.cutDirection}
                    cutAngleDeg={aimAnalysis.fraction.cutAngleDeg}
                    ballColor={
                      BALL_COLORS[aimAnalysis.targetBall.id]?.color ?? '#facc15'
                    }
                  />
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[11px] font-extrabold tracking-tight ${
                      activeEdgeInfo.targetZone === 'cueball'
                        ? 'bg-pink-500/20 border-pink-400/60 text-pink-200'
                        : activeEdgeInfo.targetZone === 'contact'
                          ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                          : 'bg-orange-500/20 border-orange-400/60 text-orange-200'
                    }`}
                    title={activeEdgeInfo.detail}
                  >
                    {activeEdgeInfo.compactCue}
                  </span>

                  {/* 3-Point Ferrule Bar: Left | Center | Right */}
                  {activeEdgeInfo.targetZone !== 'cueball' && (
                    <div
                      className="flex items-center rounded-full bg-slate-900/95 border border-slate-700/80 p-0.5 text-[10px] font-bold"
                      title={activeEdgeInfo.detail}
                    >
                      {(
                        [
                          { id: 'left', label: 'Left' },
                          { id: 'center', label: 'Center' },
                          { id: 'right', label: 'Right' },
                        ] as const
                      ).map((seg) => {
                        const isActive = activeEdgeInfo.ferruleSide === seg.id;
                        return (
                          <span
                            key={seg.id}
                            className={`px-1.5 py-0.5 rounded-full transition ${
                              isActive
                                ? activeEdgeInfo.targetZone === 'contact'
                                  ? 'bg-cyan-400 text-slate-950 shadow-sm'
                                  : 'bg-orange-400 text-slate-950 shadow-sm'
                                : 'text-slate-400'
                            }`}
                          >
                            {seg.label}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {activeAimSys === 'ghost' && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="font-bold text-sky-300">
                    {aimAnalysis.fraction.label} ({aimAnalysis.fraction.overlapPercent}%)
                  </span>
                </>
              )}

              {Math.abs(aimAnalysis.throwShiftDeg) >= 0.35 && (
                <>
                  <span className="text-slate-600">·</span>
                  <span
                    className="flex text-amber-300/90 font-medium items-center gap-0.5"
                    title="Throw & deflection shift included in Align"
                  >
                    <Sparkles className="w-3 h-3" />
                    {aimAnalysis.throwShiftDeg > 0 ? '+' : ''}
                    {aimAnalysis.throwShiftDeg.toFixed(1)}°
                  </span>
                </>
              )}

              {(trainingMode === 'learn' ||
                (trainingMode === 'quiz' && quizGuess !== null)) && (
                <div className="flex items-center gap-1 ml-0.5">
                  <div className="flex items-center rounded-full bg-slate-900/90 border border-slate-700/80 p-0.5">
                    {trainingMode === 'learn' && (
                      <button
                        type="button"
                        onClick={() => setShowGhostBall(false)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition ${
                          !showGhostBall
                            ? 'bg-slate-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        title="Hide all aiming guides on the table (Key G)"
                      >
                        Off
                      </button>
                    )}
                    {(
                      [
                        { id: 'svb', label: 'Shaft' },
                        { id: 'ghost', label: 'Ghost' },
                        { id: 'both', label: 'Both' },
                      ] as { id: AimingSystem; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setShowGhostBall(true);
                          handleUpdateProfile({ aimingSystem: opt.id });
                        }}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition ${
                          showGhostBall && activeAimSys === opt.id
                            ? opt.id === 'ghost'
                              ? 'bg-sky-400 text-slate-950'
                              : 'bg-orange-400 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        title={`Aiming overlay: ${opt.label}`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSnapToGhost(true)}
                    className="w-6 h-6 rounded-full bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/45 text-sky-200 flex items-center justify-center transition"
                    title="Align to true pocket line (incl. Throw & Squirt)"
                    aria-label="Align to pocket line"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* INTERACTIVE CUT-ANGLE LAB (0°–55° Live Sweep + L/R Mirror + Any Corner!) */}
        {angleLabOpen && !editMode && trainingMode !== 'quiz' && (
          <div className="flex justify-center w-full">
            {/* MOBILE (<sm): Full-width 2-Row Card (Row 1: Wide Slider + Degree Badge + Cut Mirror, Row 2: 4-Col Pocket Grid) */}
            <div className="pointer-events-auto sm:hidden w-full px-3 py-2.5 rounded-2xl bg-slate-950/90 border border-orange-400/50 backdrop-blur-xl shadow-2xl flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={55}
                  step={1}
                  value={angleLabDeg}
                  onChange={(e) => {
                    const nextDeg = Number(e.target.value);
                    setAngleLabDeg(nextDeg);
                    applyAngleLab(angleLabCorner, nextDeg, angleLabSide);
                  }}
                  className="flex-1 min-w-0 accent-orange-400"
                  title="Slide smoothly from 0° to 55° to watch all 6 stages transition live"
                />
                <span className="px-2.5 py-1 rounded-full bg-orange-500/20 border border-orange-400/50 font-mono text-sm font-extrabold text-orange-100 leading-none shrink-0 min-w-[46px] text-center">
                  {angleLabDeg}°
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const nextSide = angleLabSide === 'left' ? 'right' : 'left';
                    setAngleLabSide(nextSide);
                    applyAngleLab(angleLabCorner, angleLabDeg, nextSide);
                  }}
                  className="h-8 px-3 rounded-full bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-100 text-xs font-bold shrink-0 transition"
                  title="Mirror Left Cut ↔ Right Cut instantly"
                >
                  {angleLabSide === 'left' ? 'Left Cut' : 'Right Cut'}
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1">
                {CORNER_POCKET_META.map((c) => {
                  const mobileLabel =
                    c.id === 'TR'
                      ? '↑ Left'
                      : c.id === 'BR'
                        ? '↑ Right'
                        : c.id === 'TL'
                          ? '↓ Left'
                          : '↓ Right';
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setAngleLabCorner(c.id);
                        applyAngleLab(c.id, angleLabDeg, angleLabSide);
                      }}
                      title={c.shortLabel}
                      className={`h-8 px-1 rounded-xl border text-xs font-bold transition truncate ${
                        angleLabCorner === c.id
                          ? 'bg-orange-400 border-orange-300 text-slate-950 shadow-sm'
                          : 'bg-slate-900/90 border-slate-700/80 text-slate-300 hover:text-white'
                      }`}
                    >
                      {mobileLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* DESKTOP (sm+): Clean 1-Row Pill */}
            <div className="pointer-events-auto hidden sm:flex flex-wrap items-center justify-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-950/90 border border-orange-400/45 backdrop-blur-xl shadow-2xl text-xs max-w-[95vw]">
              <input
                type="range"
                min={0}
                max={55}
                step={1}
                value={angleLabDeg}
                onChange={(e) => {
                  const nextDeg = Number(e.target.value);
                  setAngleLabDeg(nextDeg);
                  applyAngleLab(angleLabCorner, nextDeg, angleLabSide);
                }}
                className="w-48 accent-orange-400"
                title="Slide smoothly from 0° to 55° to watch all 6 stages transition live"
              />
              <span className="px-2 py-0.5 rounded-full bg-orange-500/20 border border-orange-400/45 font-mono font-extrabold text-orange-100 w-11 text-center">
                {angleLabDeg}°
              </span>
              <button
                type="button"
                onClick={() => {
                  const nextSide = angleLabSide === 'left' ? 'right' : 'left';
                  setAngleLabSide(nextSide);
                  applyAngleLab(angleLabCorner, angleLabDeg, nextSide);
                }}
                className="px-2.5 py-0.5 rounded-full bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200 font-bold transition"
                title="Mirror Left Cut ↔ Right Cut instantly"
              >
                {angleLabSide === 'left' ? 'Left Cut' : 'Right Cut'}
              </button>
              <div className="flex items-center rounded-full bg-slate-900 border border-slate-700 p-0.5">
                {CORNER_POCKET_META.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setAngleLabCorner(c.id);
                      applyAngleLab(c.id, angleLabDeg, angleLabSide);
                    }}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition ${
                      angleLabCorner === c.id
                        ? 'bg-orange-400 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {c.shortLabel.replace(/^[↖↗↙↘]\s*/, '')}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SEQUENTIAL DRILL BAR (6-Step SVB Course with 4-Corner Mirror OR 10-Step Focus Drill!) */}
        {sequenceSteps && !editMode && (
          <div className="flex justify-center">
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 px-3 py-1 rounded-2xl sm:rounded-full bg-slate-950/85 border border-emerald-500/40 backdrop-blur-md shadow-xl text-[11px]">
              <span className="font-bold text-emerald-300">
                {sequenceTitle} {sequenceIndex + 1}/{sequenceSteps.length}
              </span>
              <span className="text-slate-600">·</span>
              <div className="flex items-center gap-1">
                {sequenceSteps.map((step, idx) => {
                  const isActive = idx === sequenceIndex;
                  const isDone = sequenceCompleted.includes(idx);
                  const ballCol = BALL_COLORS[step.targetBallId]?.color ?? '#facc15';
                  return (
                    <button
                      key={`${idx}-${step.targetBallId}`}
                      type="button"
                      disabled={isSimulating}
                      onClick={() =>
                        loadSequenceStep(
                          sequenceSteps,
                          idx,
                          tableGeometry,
                          trainingMode
                        )
                      }
                      title={`${step.label} — click to jump to shot ${idx + 1}`}
                      className={`relative w-6 h-6 rounded-full text-[11px] font-extrabold flex items-center justify-center transition border-2 ${
                        isActive
                          ? 'scale-110 border-white shadow-[0_0_10px_rgba(255,255,255,0.65)] text-slate-950'
                          : isDone
                            ? 'border-emerald-400 opacity-90 text-slate-950'
                            : 'border-slate-700 opacity-60 hover:opacity-100 text-slate-950'
                      }`}
                      style={{
                        backgroundColor: ballCol,
                        color:
                          step.targetBallId === 1 || step.targetBallId === 9
                            ? '#0f172a'
                            : '#ffffff',
                      }}
                    >
                      {focusStage !== null ? idx + 1 : step.targetBallId}
                      {isDone && (
                        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border border-slate-950" />
                      )}
                    </button>
                  );
                })}
              </div>
              {activeDrillId === 'svb-video-arc' && (
                <>
                  <span className="text-slate-600">·</span>
                  <div className="flex items-center rounded-full bg-slate-900 border border-slate-700 p-0.5">
                    {CORNER_POCKET_META.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        disabled={isSimulating}
                        onClick={() => handleChangeCourseCorner(c.id)}
                        title={`Mirror 6-Stage Course to ${c.id} (${c.courseCutSide === 'left' ? 'Left Cuts' : 'Right Cuts'})`}
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold transition ${
                          courseCorner === c.id
                            ? 'bg-emerald-400 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {c.shortLabel}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <span className="hidden sm:inline text-slate-400 ml-0.5">
                {sequenceSteps[sequenceIndex]?.label}
              </span>
            </div>
          </div>
        )}

        {/* SLOW-MO REPLAY ACTIVE BADGE */}
        {isReplaying && (
          <div className="flex justify-center">
            <div className="px-3.5 py-1 rounded-full bg-violet-500/90 text-white text-xs font-bold shadow-lg flex items-center gap-1.5">
              <Rewind className="w-3.5 h-3.5" />
              0.25× Slow-Mo Replay · Switch cameras freely
            </div>
          </div>
        )}

        {/* BLIND-AIMING RESULT BANNER */}
        {blindEval && (
          <div className="flex justify-center">
            <div
              className={`pointer-events-auto px-4 py-2 rounded-2xl border backdrop-blur-xl shadow-2xl text-center max-w-[92vw] ${
                blindEval.grade === 'perfect'
                  ? 'bg-emerald-950/90 border-emerald-400/60 text-emerald-100'
                  : blindEval.grade === 'good'
                    ? 'bg-sky-950/90 border-sky-400/60 text-sky-100'
                    : 'bg-rose-950/90 border-rose-400/60 text-rose-100'
              }`}
            >
              <div className="text-xs sm:text-sm font-bold">{blindEval.diagnosis}</div>
              {activeEdgeInfo && activeAimSys !== 'ghost' && (
                <div
                  className={`text-[11px] font-semibold mt-0.5 ${
                    activeEdgeInfo.usesCueBallEdge ? 'text-pink-300' : 'text-orange-300'
                  }`}
                >
                  {activeEdgeInfo.compactCue}
                </div>
              )}
              <div className="text-[11px] opacity-85 mt-0.5">
                {blindEval.wouldPocket
                  ? 'This aim drops cleanly into the pocket!'
                  : 'With this aim line the ball will miss.'}{' '}
                <span className="text-sky-300">
                  {activeAimSys === 'svb'
                    ? '(Cyan = Contact Point, Orange/Pink = Edge, Red/Green = Your Aim)'
                    : activeAimSys === 'both'
                      ? '(Cyan = Ghost + Contact Point, Orange/Pink = Shaft, Red/Green = Your Aim)'
                      : '(Cyan = Ghost Ball, Red/Green = Your Aim)'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* BALL EDITOR BANNER */}
        {editMode && (
          <div className="flex justify-center">
            <div className="pointer-events-auto px-4 py-2 rounded-full bg-amber-500/95 text-slate-950 text-xs font-bold shadow-xl flex items-center gap-2">
              <Move className="w-4 h-4" />
              <span>Drag balls directly on the table</span>
              <button
                type="button"
                onClick={() => setEditMode(false)}
                className="ml-1 px-2.5 py-0.5 rounded-full bg-slate-950 text-white text-[11px]"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>

      {/* TOAST NOTIFICATION */}
      {toastMsg && (
        <div className="pointer-events-none absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-slate-950/90 border border-slate-700 text-xs font-semibold text-white shadow-2xl text-center max-w-[88vw]">
          {toastMsg}
        </div>
      )}

      {/* INTERACTIVE CUE BALL TIP-OFFSET POPOVER */}
      {cuePadOpen && (
        <div className="absolute right-2.5 sm:right-4 bottom-24 z-30">
          <CueBallPad
            tipX={tipX}
            tipY={tipY}
            elevationDeg={elevationDeg}
            shaftType={profile.shaftType}
            enableSquirt={profile.enableSquirt}
            onChangeTip={(x, y) => {
              setTipX(x);
              setTipY(y);
            }}
            onChangeElevation={setElevationDeg}
            onClose={() => setCuePadOpen(false)}
          />
        </div>
      )}

      {/* BOTTOM CONTROL DOCK */}
      <div className="pointer-events-none absolute bottom-4 sm:bottom-0 left-0 right-0 z-20 px-2.5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4 flex flex-col items-center gap-2">
        {/* STAGE QUIZ STRIP (Docked at bottom — stays visible even after pocketing the object ball!) */}
        {trainingMode === 'quiz' && !editMode && !isSimulating && (
          <div className="pointer-events-auto w-full max-w-4xl">
            {quizGuess === null && aimAnalysis ? (
              <div className="px-3 py-2.5 rounded-2xl bg-slate-950/90 border border-violet-400/45 backdrop-blur-xl shadow-2xl space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-violet-200">
                    Stage Quiz · Pick Ferrule → Object Ball
                  </span>
                  {quizStats.total > 0 && (
                    <span className="font-mono text-violet-300 shrink-0">
                      {quizStats.correct}/{quizStats.total} correct
                      {quizStats.streak >= 2 ? ` · 🔥${quizStats.streak}` : ''}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5">
                  {SVB_STAGE_META.map((m) => {
                    const dirLabels = getStageLabelsForDirection(
                      m.stage,
                      aimAnalysis.fraction.cutDirection
                    );
                    return (
                      <button
                        key={m.stage}
                        type="button"
                        onClick={() => handleQuizAnswer(m.stage)}
                        className={`px-2.5 py-2 rounded-xl border text-left transition ${
                          m.targetZone === 'contact'
                            ? 'bg-cyan-500/10 hover:bg-cyan-500/25 border-cyan-400/40'
                            : m.targetZone === 'cueball'
                              ? 'bg-pink-500/10 hover:bg-pink-500/25 border-pink-400/40'
                              : 'bg-orange-500/10 hover:bg-orange-500/25 border-orange-400/40'
                        }`}
                      >
                        <div className="text-xs font-extrabold text-white leading-tight">
                          {dirLabels.compactLabel}
                        </div>
                        <div className="flex items-center justify-between gap-1 mt-1">
                          <span
                            className={`text-[10px] font-bold ${
                              m.targetZone === 'contact'
                                ? 'text-cyan-300'
                                : m.targetZone === 'cueball'
                                  ? 'text-pink-300'
                                  : 'text-orange-300'
                            }`}
                          >
                            S{m.stage}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {m.angleRangeLabel}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div
                className={`flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-full border backdrop-blur-xl shadow-2xl ${
                  !aimAnalysis
                    ? 'bg-emerald-950/90 border-emerald-400/60 text-emerald-100'
                    : quizGuess === aimAnalysis.svb.stage
                      ? 'bg-emerald-950/90 border-emerald-400/60 text-emerald-100'
                      : 'bg-amber-950/90 border-amber-400/60 text-amber-100'
                }`}
              >
                {aimAnalysis ? (
                  <>
                    <span className="text-xs sm:text-sm font-extrabold">
                      {quizGuess === aimAnalysis.svb.stage
                        ? `✓ Correct! ${aimAnalysis.svb.compactCue}`
                        : quizGuess !== null
                          ? `✗ Picked: ${
                              getStageLabelsForDirection(
                                quizGuess,
                                aimAnalysis.fraction.cutDirection
                              ).compactLabel
                            } → Correct: ${aimAnalysis.svb.compactCue}`
                          : `Stage ${aimAnalysis.svb.stage}: ${aimAnalysis.svb.compactCue}`}
                    </span>
                    <span className="text-xs opacity-85 font-mono">
                      ({aimAnalysis.fraction.cutAngleDeg.toFixed(1)}°)
                    </span>
                  </>
                ) : (
                  <span className="text-xs sm:text-sm font-extrabold">
                    ✓ Ball potted! Ready for the next cut
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleNextQuizShot}
                  className="px-3 py-1.5 rounded-full bg-violet-400 hover:bg-violet-300 text-slate-950 text-xs font-extrabold transition"
                >
                  Next Question →
                </button>
              </div>
            )}
          </div>
        )}

        {!(trainingMode === 'quiz' && quizGuess === null && !editMode && !isSimulating) && (
          <>
            {/* Mobile (<sm): Expandable Tools Tray (Zoom, Place, 0.25× Replay) */}
            {mobileToolsOpen && (
              <div className="pointer-events-auto sm:hidden flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-slate-950/95 border border-slate-700/80 backdrop-blur-xl shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setAimZoom((v) => !v);
                    setMobileToolsOpen(false);
                  }}
                  className={`h-11 px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition ${
                    aimZoom
                      ? 'bg-sky-400 border-sky-300 text-slate-950'
                      : 'bg-slate-900 border-slate-700 text-slate-100'
                  }`}
                >
                  <ZoomIn className="w-4 h-4" />
                  <span>Zoom</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !editMode;
                    setEditMode(next);
                    if (next) setCameraMode('topdown');
                    setMobileToolsOpen(false);
                  }}
                  className={`h-11 px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition ${
                    editMode
                      ? 'bg-amber-400 border-amber-300 text-slate-950'
                      : 'bg-slate-900 border-slate-700 text-slate-100'
                  }`}
                >
                  <Move className="w-4 h-4" />
                  <span>Place</span>
                </button>

                {hasReplay && !isSimulating && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileToolsOpen(false);
                      handleSlowMoReplay();
                    }}
                    className="h-11 px-3.5 rounded-full bg-violet-500/25 border border-violet-400/60 text-xs font-bold text-violet-100 flex items-center gap-1.5 transition"
                  >
                    <Rewind className="w-4 h-4" />
                    <span>0.25×</span>
                  </button>
                )}
              </div>
            )}

            {/* Mobile (<sm): Expandable Fine Aim or Speed Slider tray right above the single-row dock */}
            {mobileFineAimOpen && (
              <div className="pointer-events-auto sm:hidden flex justify-center w-full">
                <FineAimWheel
                  disabled={isSimulating || editMode}
                  onAimDelta={(delta) => {
                    setAimAngle((prev) => normalizeAngle(prev + delta));
                    setBlindEval(null);
                    setLastShotEvents(null);
                  }}
                />
              </div>
            )}

            {mobileSpeedOpen && (
              <div className="pointer-events-auto sm:hidden flex items-center gap-3 px-4 py-2.5 rounded-full bg-slate-950/95 border border-sky-400/50 backdrop-blur-xl shadow-2xl w-full max-w-xs">
                <div className="flex flex-col leading-none shrink-0">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">
                    {speedLabel}
                  </span>
                  <span className="text-sm font-mono font-bold text-sky-300">
                    {shotSpeed.toFixed(1)} m/s
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={5.5}
                  step={0.1}
                  value={shotSpeed}
                  onChange={(e) => setShotSpeed(Number(e.target.value))}
                  className="flex-1 accent-sky-400"
                  title="Shot speed in m/s"
                />
              </div>
            )}

            <div className="pointer-events-auto w-full max-w-5xl flex items-center justify-between gap-1.5 sm:gap-2">
              {/* Left: Mobile (44px Tools + 44px Reset) / Desktop (Zoom, Place, Reset, 0.25x Replay) */}
              <div className="flex items-center gap-2 sm:gap-1.5">
                {/* Mobile (<sm): More Tools button (Zoom / Place / 0.25×) */}
                <button
                  type="button"
                  onClick={() => {
                    setMobileToolsOpen((v) => !v);
                    setMobileFineAimOpen(false);
                    setMobileSpeedOpen(false);
                    setCuePadOpen(false);
                  }}
                  className={`sm:hidden w-11 h-11 rounded-full border backdrop-blur-md flex items-center justify-center shadow-lg transition ${
                    mobileToolsOpen || aimZoom || editMode
                      ? 'bg-sky-400 border-sky-300 text-slate-950'
                      : 'bg-slate-950/85 border-slate-700/75 text-slate-100'
                  }`}
                  title="Tools: Zoom, Place Balls, Slow-Mo Replay"
                  aria-label="Tools"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>

                {/* Desktop (sm+): Inline Zoom & Place */}
                <button
                  type="button"
                  onClick={() => setAimZoom((v) => !v)}
                  className={`hidden sm:flex px-3 py-2 rounded-full border backdrop-blur-md text-xs font-semibold items-center gap-1.5 shadow-lg transition ${
                    aimZoom
                      ? 'bg-sky-400 border-sky-300 text-slate-950'
                      : 'bg-slate-950/80 border-slate-700/70 text-slate-200 hover:bg-slate-900'
                  }`}
                  title="Toggle ferrule-to-object-ball optical zoom (Key Z)"
                >
                  <ZoomIn className="w-4 h-4" />
                  <span>Zoom</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !editMode;
                    setEditMode(next);
                    if (next) setCameraMode('topdown');
                  }}
                  className={`hidden sm:flex px-3 py-2 rounded-full border backdrop-blur-md text-xs font-semibold items-center gap-1.5 shadow-lg transition ${
                    editMode
                      ? 'bg-amber-400 border-amber-300 text-slate-950'
                      : 'bg-slate-950/80 border-slate-700/70 text-slate-200 hover:bg-slate-900'
                  }`}
                  title="Move balls freely on the table"
                >
                  <Move className="w-4 h-4" />
                  <span>Place</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetShot}
                  className="w-11 h-11 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-full bg-slate-950/85 hover:bg-slate-900 border border-slate-700/75 backdrop-blur-md text-xs font-semibold text-slate-100 flex items-center justify-center gap-1.5 shadow-lg transition"
                  title="Reset shot (Key R)"
                  aria-label="Reset shot"
                >
                  <RotateCcw className="w-5 h-5 sm:w-4 sm:h-4" />
                  <span className="hidden sm:inline">Reset</span>
                </button>

                {hasReplay && !isSimulating && (
                  <button
                    type="button"
                    onClick={handleSlowMoReplay}
                    className="hidden sm:flex px-3 py-2 rounded-full bg-violet-500/25 hover:bg-violet-500/40 border border-violet-400/50 backdrop-blur-md text-xs font-semibold text-violet-200 items-center gap-1 shadow-lg transition"
                    title="Watch last shot in 0.25× slow motion"
                  >
                    <Rewind className="w-4 h-4" />
                    <span>0.25×</span>
                  </button>
                )}
              </div>

              {/* Center (Desktop sm+): Inline Ultrafine Micrometer Aim Wheel */}
              <div className="hidden sm:block">
                <FineAimWheel
                  disabled={isSimulating || editMode}
                  onAimDelta={(delta) => {
                    setAimAngle((prev) => normalizeAngle(prev + delta));
                    setBlindEval(null);
                    setLastShotEvents(null);
                  }}
                />
              </div>

              {/* Right: Mobile (44px Fine, 44px Speed, 44px Spin, 48px Shoot) / Desktop (inline Speed, Spin, Shoot) */}
              <div className="flex items-center gap-2 sm:gap-2">
                {/* Mobile (<sm): 44px Fine Aim expandable toggle */}
                <button
                  type="button"
                  onClick={() => {
                    setMobileFineAimOpen((v) => !v);
                    setMobileSpeedOpen(false);
                    setMobileToolsOpen(false);
                    setCuePadOpen(false);
                  }}
                  className={`sm:hidden w-11 h-11 rounded-full border backdrop-blur-md flex items-center justify-center shadow-lg transition ${
                    mobileFineAimOpen
                      ? 'bg-sky-400 border-sky-300 text-slate-950'
                      : 'bg-slate-950/85 border-slate-700/75 text-slate-100'
                  }`}
                  title="Toggle Fine Aim wheel"
                  aria-label="Fine Aim"
                >
                  <MoveHorizontal className="w-5 h-5" />
                </button>

                {/* Mobile (<sm): 44px Speed pill (tap to expand slider) */}
                <button
                  type="button"
                  onClick={() => {
                    setMobileSpeedOpen((v) => !v);
                    setMobileFineAimOpen(false);
                    setMobileToolsOpen(false);
                    setCuePadOpen(false);
                  }}
                  className={`sm:hidden h-11 px-3 rounded-full border backdrop-blur-md text-sm font-mono font-extrabold shadow-lg transition ${
                    mobileSpeedOpen
                      ? 'bg-sky-400 border-sky-300 text-slate-950'
                      : 'bg-slate-950/85 border-slate-700/75 text-sky-300'
                  }`}
                  title="Adjust shot speed"
                >
                  {shotSpeed.toFixed(1)}
                </button>

                {/* Desktop (sm+): Inline Speed Slider */}
                <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/80 border border-slate-700/70 backdrop-blur-md shadow-lg">
                  <div className="flex flex-col leading-none">
                    <span className="text-[9px] uppercase tracking-wider text-slate-400">
                      {speedLabel}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-sky-300">
                      {shotSpeed.toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={5.5}
                    step={0.1}
                    value={shotSpeed}
                    onChange={(e) => setShotSpeed(Number(e.target.value))}
                    className="w-24"
                    title="Shot speed in m/s (Up/Down Arrow)"
                  />
                </div>

                {/* Mini Cue Ball Spin Trigger (44px on mobile) */}
                <button
                  type="button"
                  onClick={() => {
                    setCuePadOpen((v) => !v);
                    setMobileFineAimOpen(false);
                    setMobileSpeedOpen(false);
                    setMobileToolsOpen(false);
                  }}
                  title="Set cue ball tip position & spin"
                  aria-label="Cue ball spin"
                  className={`relative w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-[#faf8f2] to-[#c9c0ad] border-2 shadow-lg flex items-center justify-center transition shrink-0 ${
                    cuePadOpen || Math.hypot(tipX, tipY) > 0.05
                      ? 'border-sky-400 scale-105'
                      : 'border-slate-600'
                  }`}
                >
                  <span
                    className="absolute w-2.5 h-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-600 border border-white"
                    style={{
                      left: `${50 + tipX * 32}%`,
                      top: `${50 - tipY * 32}%`,
                    }}
                  />
                </button>

                {(trainingMode === 'blind' || trainingMode === 'guided') && !blindEval && (
                  <button
                    type="button"
                    onClick={handleRevealBlind}
                    disabled={isSimulating || editMode}
                    className="h-11 sm:h-auto px-3 py-2 rounded-full bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-xs font-bold flex items-center gap-1 shadow-lg transition"
                  >
                    <Crosshair className="w-4 h-4" />
                    <span className="hidden sm:inline">Check</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleShoot}
                  disabled={isSimulating || editMode}
                  title="Shoot (Space)"
                  aria-label="Shoot"
                  className="w-12 h-12 sm:w-10 sm:h-10 rounded-full bg-emerald-400 hover:bg-emerald-300 active:scale-95 disabled:opacity-40 text-slate-950 flex items-center justify-center shadow-[0_0_22px_rgba(52,211,153,0.45)] transition shrink-0"
                >
                  <Play className="w-5 h-5 sm:w-4.5 sm:h-4.5 fill-current translate-x-[1px]" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* SLIDE-OVER DRAWER */}
      <ControlDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        builtinDrills={BUILTIN_DRILLS}
        customDrills={customDrills}
        activeDrillId={activeDrillId}
        randomFilter={randomFilter}
        onChangeRandomFilter={setRandomFilter}
        onGenerateRandomShot={handleGenerateRandomShot}
        onStartStageFocus={handleStartStageFocus}
        onStartQuiz={() => handleSwitchMode('quiz')}
        onSelectDrill={handleSelectDrill}
        onLoadFullRack={handleLoadFullRack}
        onSaveCustomDrill={handleSaveCustomDrill}
        onDeleteCustomDrill={handleDeleteCustomDrill}
        onCopyShareLink={() => {
          const url = encodeShotShareUrl(
            ballsRef.current,
            tableGeometry,
            lockedPocketId ?? 'TR'
          );
          navigator.clipboard?.writeText(url).catch(() => {});
          showToast('Shot link copied — open on your phone or MacBook!');
        }}
        tableSize={tablePrefs.tableSize}
        pocketDifficulty={tablePrefs.pocketDifficulty}
        onChangeTableSize={(s) => {
          const next = { ...tablePrefs, tableSize: s };
          setTablePrefs(next);
          saveTablePrefs(next);
        }}
        onChangePocketDifficulty={(p) => {
          const next = { ...tablePrefs, pocketDifficulty: p };
          setTablePrefs(next);
          saveTablePrefs(next);
        }}
        editMode={editMode}
        onToggleEditMode={() => {
          const next = !editMode;
          setEditMode(next);
          if (next) setCameraMode('topdown');
        }}
        activeBallIds={balls
          .filter((b) => b.id > 0 && !b.pocketed)
          .map((b) => b.id)}
        onToggleBallOnTable={handleToggleBallOnTable}
        profile={profile}
        onUpdateProfile={handleUpdateProfile}
        stats={stats}
        onResetStats={() => {
          const empty = loadStats();
          empty.totalShots = 0;
          empty.pottedShots = 0;
          empty.blindAttempts = 0;
          empty.blindPerfect = 0;
          empty.blindGood = 0;
          empty.totalBlindErrorDeg = 0;
          empty.currentStreak = 0;
          empty.bestStreak = 0;
          for (const k of ['straight', 'medium', 'cut', 'thin'] as const) {
            empty.byAngle[k] = { attempts: 0, potted: 0, totalErrorDeg: 0 };
          }
          setStats(empty);
          saveStats(empty);
          showToast('Stats reset.');
        }}
        onBackupImported={() => {
          setProfile(loadProfile());
          setTablePrefs(loadTablePrefs());
          setCustomDrills(loadCustomDrills());
          setStats(loadStats());
        }}
        canInstallPwa={deferredInstallPrompt !== null}
        onInstallPwa={async () => {
          if (!deferredInstallPrompt) return;
          await deferredInstallPrompt.prompt();
          const choice = await deferredInstallPrompt.userChoice;
          if (choice.outcome === 'accepted') {
            setDeferredInstallPrompt(null);
            showToast('App installed! Launch it from your home screen.');
          }
        }}
      />

      <SvbAngleChart
        open={svbMapOpen}
        onClose={() => setSvbMapOpen(false)}
        currentCutAngleDeg={aimAnalysis?.fraction.cutAngleDeg ?? null}
        currentCutDirection={aimAnalysis?.fraction.cutDirection ?? 'straight'}
        currentStage={aimAnalysis?.svb.stage ?? null}
        onSelectStage={(stage, cutSide, sampleDeg) => {
          if (trainingMode === 'quiz') setTrainingMode('learn');
          setAngleLabOpen(true);
          setAngleLabDeg(sampleDeg);
          setAngleLabSide(cutSide);
          applyAngleLab(angleLabCorner, sampleDeg, cutSide);
          setSvbMapOpen(false);
          showToast(
            `Stage ${stage} loaded (${sampleDeg}° · ${cutSide === 'left' ? 'Left Cut' : 'Right Cut'})`
          );
        }}
      />
    </div>
  );
}

export default App;
