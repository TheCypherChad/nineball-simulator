import * as THREE from 'three';
import {
  BALL_RADIUS,
  CameraMode,
  PlayerProfile,
  SHAFT_SPECS,
  ShaftType,
  standingEyeHeightAboveSlate,
} from '../physics/constants';
import { BallState, ShotEvents, ShotTracePoint } from '../physics/engine';
import { PocketId, TableGeometry } from '../physics/geometry';
import { AimAnalysis, BlindEvaluation } from '../aiming/aiming';
import { PositionZoneWorld } from '../drills/drills';
import { buildTable3D, BuiltTable3D } from './TableBuilder';
import { buildCue3D, BuiltCue3D } from './CueBuilder';
import { computeCuePoseWithClearance } from './cueClearance';
import { createBallTexture, createContactShadowTexture } from './textures';

export interface SceneRenderState {
  balls: BallState[];
  aimAngle: number;
  cameraMode: CameraMode;
  profile: PlayerProfile;
  tipX: number;
  tipY: number;
  elevationDeg: number;
  cuePullback: number; // 0 .. 0.35 m
  cueVisible: boolean;
  showGhostBall: boolean;
  showSvbOverlay: boolean;
  showThrowLine: boolean;
  showCueAimLine: boolean;
  showShaftGuides: boolean;
  predictedCuePath: ShotTracePoint[] | null;
  positionZone: PositionZoneWorld | null;
  aimAnalysis: AimAnalysis | null;
  blindEvaluation: BlindEvaluation | null;
  lastShotEvents: ShotEvents | null;
  isSimulating: boolean;
  editMode: boolean;
  aimZoom?: boolean;
}

export interface SceneCallbacks {
  onAimDelta: (deltaRad: number) => void;
  onSelectPocket: (pocketId: PocketId) => void;
  onSelectBall: (ballId: number) => void;
  onMoveBall: (ballId: number, x: number, z: number) => void;
}

export class SceneManager {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private table3D: BuiltTable3D | null = null;
  private tableGeometry: TableGeometry;

  // Ball meshes & contact shadows
  private ballMeshes = new Map<number, THREE.Mesh>();
  private ballShadows = new Map<number, THREE.Mesh>();
  private ballTextures = new Map<number, THREE.CanvasTexture>();
  private shadowTex: THREE.CanvasTexture;
  private ballGeo: THREE.SphereGeometry;
  private shadowGeo: THREE.PlaneGeometry;
  private lastMeaslesSetting = true;

  // Cue stick group (McDermott Lucky L10 / Carbon LD)
  private cueGroup: THREE.Group;
  private cue3D: BuiltCue3D | null = null;
  private currentShaftType: ShaftType = 'wood';
  private effectiveCueElevationRad = 0;

  // Aiming & Training Overlays
  private overlayGroup: THREE.Group;
  private ghostBallMesh: THREE.Mesh;
  private ghostRingMesh: THREE.Mesh;
  private contactDotMesh: THREE.Mesh;
  private cueToGhostLine: THREE.Line;
  private objToPocketLine: THREE.Line;
  private tangentLine: THREE.Line;
  private throwCompLine: THREE.Line;
  private userAimLine: THREE.Line;
  private blindUserLine: THREE.Line;
  private cueTraceLine: THREE.Line;
  private targetTraceLine: THREE.Line;
  private shaftLeftLine: THREE.Line;
  private shaftRightLine: THREE.Line;
  private svbActiveRefLine: THREE.Line;
  private svbAnchorMesh: THREE.Mesh;
  private predictedCueLine: THREE.Line;
  private posZoneDisc: THREE.Mesh;
  private posZoneRing: THREE.Mesh;

  // Camera smooth state
  private currentCamPos = new THREE.Vector3(-0.9, 0.3, 0);
  private currentCamLook = new THREE.Vector3(0.3, BALL_RADIUS, 0);
  private cameraInitialized = false;
  private standingOrbitYaw = 0; // relative offset around cue ball in standing mode
  private shotOriginCuePos: { x: number; z: number } | null = null;
  private postShotPocketPos: { x: number; z: number } | null = null;
  private postShotTargetBallId: number | null = null;

  // Pointer & Dragging state
  private callbacks: SceneCallbacks;
  private raycaster = new THREE.Raycaster();
  private slatePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BALL_RADIUS);
  private isPointerDown = false;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private lastPointerX = 0;
  private pointerMoved = false;
  private draggedBallId: number | null = null;
  private latestState: SceneRenderState | null = null;

  private rafId: number | null = null;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialTable: TableGeometry,
    callbacks: SceneCallbacks
  ) {
    this.container = container;
    this.tableGeometry = initialTable;
    this.callbacks = callbacks;

    // 1. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Pool-Hall IBL Reflections & Lighting
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0a0f18');
    this.scene.fog = new THREE.FogExp2('#0a0f18', 0.095);

    // Build a procedural Pool-Hall PMREM Environment Map so brushed-nickel Brunswick
    // castings, glossy mahogany lacquer, and phenolic Aramith balls have realistic reflections!
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#0e1522');
    const envLightBox = new THREE.Mesh(
      new THREE.PlaneGeometry(6.0, 2.2),
      new THREE.MeshBasicMaterial({ color: '#fffbf0', side: THREE.DoubleSide })
    );
    envLightBox.rotation.x = Math.PI / 2;
    envLightBox.position.set(0, 3.2, 0);
    envScene.add(envLightBox);

    const envAccent1 = new THREE.Mesh(
      new THREE.PlaneGeometry(4.0, 1.2),
      new THREE.MeshBasicMaterial({ color: '#d97706', side: THREE.DoubleSide })
    );
    envAccent1.position.set(0, 1.2, -5.0);
    envScene.add(envAccent1);

    const envAccent2 = new THREE.Mesh(
      new THREE.PlaneGeometry(4.0, 1.2),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide })
    );
    envAccent2.position.set(0, 1.0, 5.0);
    envScene.add(envAccent2);

    const envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      40,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 600),
      0.02,
      30
    );

    const hemiLight = new THREE.HemisphereLight('#e2eefc', '#181412', 0.6);
    this.scene.add(hemiLight);

    const mainLight = new THREE.DirectionalLight('#fffdf6', 1.45);
    mainLight.position.set(0.12, 2.4, 0.08);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.width = 1024;
    mainLight.shadow.mapSize.height = 1024;
    mainLight.shadow.camera.near = 0.5;
    mainLight.shadow.camera.far = 5.5;
    mainLight.shadow.camera.left = -1.75;
    mainLight.shadow.camera.right = 1.75;
    mainLight.shadow.camera.top = 1.15;
    mainLight.shadow.camera.bottom = -1.15;
    mainLight.shadow.bias = -0.0005;
    this.scene.add(mainLight);

    // Even tournament canopy point lights along the table length
    const leftLamp = new THREE.PointLight('#fff8eb', 1.25, 6.5, 1.4);
    leftLamp.position.set(-0.68, 1.32, 0);
    this.scene.add(leftLamp);

    const rightLamp = new THREE.PointLight('#fff8eb', 1.25, 6.5, 1.4);
    rightLamp.position.set(0.68, 1.32, 0);
    this.scene.add(rightLamp);

    // 3. Shared Ball Geometry & Contact Shadow
    this.ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 36, 28);
    this.shadowGeo = new THREE.PlaneGeometry(BALL_RADIUS * 2.55, BALL_RADIUS * 2.55);
    this.shadowTex = createContactShadowTexture();

    // 4. Cue Stick (1:1 McDermott Lucky L10 58" / Carbon LD)
    this.cueGroup = new THREE.Group();
    this.rebuildCue('wood');
    this.scene.add(this.cueGroup);

    // 5. Aiming & Trace Overlays
    this.overlayGroup = new THREE.Group();
    this.scene.add(this.overlayGroup);

    const ghostGeo = new THREE.SphereGeometry(BALL_RADIUS * 0.995, 28, 22);
    const ghostMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.34,
      roughness: 0.15,
      depthWrite: false,
    });
    this.ghostBallMesh = new THREE.Mesh(ghostGeo, ghostMat);
    this.overlayGroup.add(this.ghostBallMesh);

    const ghostRingGeo = new THREE.RingGeometry(
      BALL_RADIUS * 0.88,
      BALL_RADIUS * 1.04,
      36
    );
    const ghostRingMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    this.ghostRingMesh = new THREE.Mesh(ghostRingGeo, ghostRingMat);
    this.ghostRingMesh.rotation.x = -Math.PI / 2;
    this.overlayGroup.add(this.ghostRingMesh);

    const contactGeo = new THREE.SphereGeometry(0.0058, 16, 12);
    const contactMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    this.contactDotMesh = new THREE.Mesh(contactGeo, contactMat);
    this.overlayGroup.add(this.contactDotMesh);

    this.cueToGhostLine = this.createOverlayLine('#38bdf8', 0.85, false);
    this.objToPocketLine = this.createOverlayLine('#34d399', 0.8, false);
    this.tangentLine = this.createOverlayLine('#a78bfa', 0.55, true);
    this.throwCompLine = this.createOverlayLine('#fbbf24', 0.9, true);
    this.userAimLine = this.createOverlayLine('#e2e8f0', 0.5, false);
    this.blindUserLine = this.createOverlayLine('#f43f5e', 0.95, false);
    this.cueTraceLine = this.createOverlayLine('#e0f2fe', 0.65, false);
    this.targetTraceLine = this.createOverlayLine('#fde047', 0.8, false);
    this.shaftLeftLine = this.createOverlayLine('#fb923c', 0.82, true);
    this.shaftRightLine = this.createOverlayLine('#fb923c', 0.82, true);
    this.svbActiveRefLine = this.createOverlayLine('#fb923c', 0.96, false);
    const svbAnchorGeo = new THREE.SphereGeometry(0.0068, 16, 12);
    const svbAnchorMat = new THREE.MeshBasicMaterial({ color: '#fb923c' });
    this.svbAnchorMesh = new THREE.Mesh(svbAnchorGeo, svbAnchorMat);
    this.svbAnchorMesh.visible = false;
    this.overlayGroup.add(this.svbAnchorMesh);
    this.predictedCueLine = this.createOverlayLine('#2dd4bf', 0.85, true);

    // 9-Ball Green Position Leave Zone on the cloth (unit radius = 1, scaled dynamically)
    const pzDiscGeo = new THREE.CircleGeometry(1, 36);
    const pzDiscMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.posZoneDisc = new THREE.Mesh(pzDiscGeo, pzDiscMat);
    this.posZoneDisc.rotation.x = -Math.PI / 2;
    this.posZoneDisc.position.y = 0.0014;
    this.posZoneDisc.visible = false;
    this.overlayGroup.add(this.posZoneDisc);

    const pzRingGeo = new THREE.RingGeometry(0.94, 1.0, 36);
    const pzRingMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.posZoneRing = new THREE.Mesh(pzRingGeo, pzRingMat);
    this.posZoneRing.rotation.x = -Math.PI / 2;
    this.posZoneRing.position.y = 0.0017;
    this.posZoneRing.visible = false;
    this.overlayGroup.add(this.posZoneRing);

    // 6. Build Initial Table
    this.rebuildTable(initialTable);

    // 7. Pointer & Resize Listeners
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  private createOverlayLine(
    color: string,
    opacity: number,
    dashed: boolean
  ): THREE.Line {
    const geo = new THREE.BufferGeometry();
    const mat = dashed
      ? new THREE.LineDashedMaterial({
          color,
          transparent: true,
          opacity,
          dashSize: 0.028,
          gapSize: 0.018,
        })
      : new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity,
        });
    const line = new THREE.Line(geo, mat);
    line.visible = false;
    this.overlayGroup.add(line);
    return line;
  }

  private lineSignatures = new WeakMap<THREE.Line, string>();

  private updateLinePoints(
    line: THREE.Line,
    points: THREE.Vector3[],
    visible: boolean
  ): void {
    line.visible = visible && points.length >= 2;
    if (!line.visible) return;
    let sig = `${points.length}`;
    for (let i = 0; i < points.length; i++) {
      sig += `|${points[i].x.toFixed(4)},${points[i].z.toFixed(4)}`;
    }
    if (this.lineSignatures.get(line) === sig) return;
    this.lineSignatures.set(line, sig);

    line.geometry.dispose();
    line.geometry = new THREE.BufferGeometry().setFromPoints(points);
    if (line.material instanceof THREE.LineDashedMaterial) {
      line.computeLineDistances();
    }
  }

  private rebuildCue(shaftType: ShaftType): void {
    this.currentShaftType = shaftType;
    if (this.cue3D) {
      this.cueGroup.remove(this.cue3D.group);
      this.cue3D.dispose();
    }
    this.cue3D = buildCue3D(shaftType);
    this.cueGroup.add(this.cue3D.group);
    this.forceRender = true;
  }

  private lastRenderSig = '';
  private forceRender = true;

  public rebuildTable(table: TableGeometry): void {
    this.tableGeometry = table;
    if (this.table3D) {
      this.scene.remove(this.table3D.group);
      this.table3D.dispose();
    }
    this.table3D = buildTable3D(table);
    this.scene.add(this.table3D.group);
    this.forceRender = true;
  }

  public resetStandingOrbit(): void {
    this.standingOrbitYaw = 0;
    this.forceRender = true;
  }

  public snapCameraNextFrame(): void {
    this.cameraInitialized = false;
    this.forceRender = true;
  }

  private ensureBallMeshes(balls: BallState[], showMeaslesDots: boolean): void {
    const activeIds = new Set(balls.map((b) => b.id));

    // Rebuild cue ball texture if measles toggle changed
    if (showMeaslesDots !== this.lastMeaslesSetting) {
      this.lastMeaslesSetting = showMeaslesDots;
      const cueMesh = this.ballMeshes.get(0);
      if (cueMesh) {
        const oldTex = this.ballTextures.get(0);
        oldTex?.dispose();
        const newTex = createBallTexture(0, showMeaslesDots);
        this.ballTextures.set(0, newTex);
        (cueMesh.material as THREE.MeshPhysicalMaterial).map = newTex;
        (cueMesh.material as THREE.MeshPhysicalMaterial).needsUpdate = true;
      }
    }

    // Remove meshes for removed balls
    for (const [id, mesh] of this.ballMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        this.ballTextures.get(id)?.dispose();
        this.ballTextures.delete(id);
        this.ballMeshes.delete(id);

        const shadow = this.ballShadows.get(id);
        if (shadow) {
          this.scene.remove(shadow);
          (shadow.material as THREE.Material).dispose();
          this.ballShadows.delete(id);
        }
      }
    }

    // Add missing ball meshes
    for (const ball of balls) {
      if (!this.ballMeshes.has(ball.id)) {
        const tex = createBallTexture(ball.id, showMeaslesDots);
        this.ballTextures.set(ball.id, tex);
        const mat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.09,
          metalness: 0.06,
          envMapIntensity: 1.35,
        });
        const mesh = new THREE.Mesh(this.ballGeo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { ballId: ball.id };
        this.scene.add(mesh);
        this.ballMeshes.set(ball.id, mesh);

        const sMat = new THREE.MeshBasicMaterial({
          map: this.shadowTex,
          transparent: true,
          depthWrite: false,
        });
        const sMesh = new THREE.Mesh(this.shadowGeo, sMat);
        sMesh.rotation.x = -Math.PI / 2;
        sMesh.position.y = 0.0009;
        this.scene.add(sMesh);
        this.ballShadows.set(ball.id, sMesh);
      }
    }
  }

  public syncState(state: SceneRenderState, deltaSec: number): void {
    this.latestState = state;
    this.ensureBallMeshes(state.balls, state.profile.showMeaslesDots);

    // 1. Update ball positions & 3D spin quaternions
    for (const b of state.balls) {
      const mesh = this.ballMeshes.get(b.id);
      const shadow = this.ballShadows.get(b.id);
      if (!mesh || !shadow) continue;

      if (b.pocketed) {
        const dropY = BALL_RADIUS - b.dropProgress * 0.12;
        mesh.visible = b.dropProgress < 0.98;
        mesh.position.set(b.x, dropY, b.z);
        shadow.visible = false;
      } else {
        mesh.visible = true;
        mesh.position.set(b.x, BALL_RADIUS, b.z);
        mesh.quaternion.set(b.qx, b.qy, b.qz, b.qw);
        shadow.visible = true;
        shadow.position.set(b.x, 0.0009, b.z);
      }
    }

    // 2. Update Cue Stick visual (McDermott Lucky L10 vs Carbon LD)
    const cueBall = state.balls.find((b) => b.id === 0 && !b.pocketed);
    if (state.profile.shaftType !== this.currentShaftType) {
      this.rebuildCue(state.profile.shaftType);
    }
    if (cueBall && state.cueVisible && !state.editMode) {
      this.cueGroup.visible = true;
      const pose = computeCuePoseWithClearance({
        cueBall,
        aimAngle: state.aimAngle,
        tipX: state.tipX,
        tipY: state.tipY,
        baseElevationDeg: state.elevationDeg,
        cuePullback: state.cuePullback,
        table: this.tableGeometry,
        balls: state.balls,
      });
      this.effectiveCueElevationRad = pose.effectiveElevationRad;

      this.cueGroup.position.set(pose.tipPosX, pose.tipPosY, pose.tipPosZ);
      this.cueGroup.rotation.order = 'YXZ';
      this.cueGroup.rotation.y = -state.aimAngle;
      // Tilt butt upward by effectiveElevationRad (local cue extends along -X, so negative Z rotation raises -X!)
      this.cueGroup.rotation.z = -pose.effectiveElevationRad;
    } else {
      this.cueGroup.visible = false;
      this.effectiveCueElevationRad = (state.elevationDeg * Math.PI) / 180;
    }

    // 3. Highlight active target pocket ring & hide overhead fixture in Top-Down view
    if (this.table3D) {
      this.table3D.lightFixtureGroup.visible = state.cameraMode !== 'topdown';
      const activePocketId = state.aimAnalysis?.targetPocket.id ?? null;
      for (const [pid, ring] of this.table3D.pocketHighlightRings.entries()) {
        const mat = ring.material as THREE.MeshBasicMaterial;
        const isTarget = pid === activePocketId && !state.isSimulating;
        mat.opacity = isTarget ? (state.showGhostBall ? 0.42 : 0.22) : 0;
      }
    }

    // 4. Update Aiming Overlays (Ghost Ball, SVB Ferrule/Cue-Ball Edge, Contact Point, Lines, Throw)
    const analysis = state.aimAnalysis;
    const canShowAnyHelper = Boolean(
      cueBall && analysis && analysis.isPossible && !state.isSimulating
    );
    const showGhost =
      canShowAnyHelper && (state.showGhostBall || Boolean(state.blindEvaluation));
    const showSvb =
      canShowAnyHelper && (state.showSvbOverlay || Boolean(state.blindEvaluation));

    if (canShowAnyHelper && (showGhost || showSvb) && cueBall && analysis) {
      // Translucent Ghost Ball sphere & floor ring (ONLY in 'ghost' or 'both' mode!)
      this.ghostBallMesh.visible = showGhost;
      this.ghostRingMesh.visible = showGhost;
      if (showGhost) {
        this.ghostBallMesh.position.set(analysis.ghostX, BALL_RADIUS, analysis.ghostZ);
        this.ghostRingMesh.position.set(analysis.ghostX, 0.0022, analysis.ghostZ);
      }

      // Cyan contact point dot on the object ball (visible in Ghost, SVB, Innenkante & Contact view!)
      this.contactDotMesh.visible =
        showGhost || showSvb || state.cameraMode === 'contact';
      if (this.contactDotMesh.visible) {
        this.contactDotMesh.position.set(analysis.contactX, BALL_RADIUS, analysis.contactZ);
      }

      this.updateLinePoints(
        this.cueToGhostLine,
        [
          new THREE.Vector3(cueBall.x, 0.003, cueBall.z),
          new THREE.Vector3(analysis.ghostX, 0.003, analysis.ghostZ),
        ],
        showGhost
      );

      // Emerald object-ball-to-pocket line (helpful in both Ghost & SVB!)
      this.updateLinePoints(
        this.objToPocketLine,
        [
          new THREE.Vector3(analysis.targetBall.x, 0.003, analysis.targetBall.z),
          new THREE.Vector3(analysis.targetPocket.aimX, 0.003, analysis.targetPocket.aimZ),
        ],
        true
      );

      // 90-degree Stun tangent line from Ghost Ball center
      const tanLen = 0.38;
      this.updateLinePoints(
        this.tangentLine,
        [
          new THREE.Vector3(analysis.ghostX, 0.0028, analysis.ghostZ),
          new THREE.Vector3(
            analysis.ghostX + Math.cos(analysis.tangentAngle) * tanLen,
            0.0028,
            analysis.ghostZ + Math.sin(analysis.tangentAngle) * tanLen
          ),
        ],
        showGhost && analysis.fraction.cutAngleDeg > 2
      );

      // Amber Throw/Squirt compensated aim line
      const showThrow =
        state.showThrowLine &&
        showGhost &&
        Math.abs(analysis.throwShiftDeg) >= 0.35;
      const compLen = analysis.distanceCueToGhostM + 0.06;
      this.updateLinePoints(
        this.throwCompLine,
        [
          new THREE.Vector3(cueBall.x, 0.0036, cueBall.z),
          new THREE.Vector3(
            cueBall.x + Math.cos(analysis.compensatedAimAngle) * compLen,
            0.0036,
            cueBall.z + Math.sin(analysis.compensatedAimAngle) * compLen
          ),
        ],
        showThrow
      );

      // SVB 6-Stage Ferrule-Edge & Cue-Ball-Edge active visual overlay!
      if (showSvb) {
        const svb = analysis.svb;
        const svbColor = svb.usesCueBallEdge ? '#f472b6' : '#fb923c'; // Pink = Cue Ball Edge (>38°), Orange = Ferrule Edge
        (this.svbAnchorMesh.material as THREE.MeshBasicMaterial).color.set(svbColor);
        (this.svbActiveRefLine.material as THREE.LineBasicMaterial).color.set(svbColor);

        // Glowing target anchor dot right on the visible front/edge of the Object Ball!
        this.svbAnchorMesh.visible = true;
        this.svbAnchorMesh.position.set(svb.anchorX, BALL_RADIUS, svb.anchorZ);

        // Live sighting line extending from the ACTIVE edge (Ferrule edge OR Cue-Ball outer edge)
        // along the user's CURRENT aimAngle so you literally align your edge onto the glowing dot!
        const dx = Math.cos(state.aimAngle);
        const dz = Math.sin(state.aimAngle);
        const rx = -dz;
        const rz = dx;
        const off = svb.referenceOffsetM;
        const lineLen = Math.min(analysis.distanceCueToGhostM + 0.14, 2.2);
        const startBack = svb.usesCueBallEdge ? 0 : 0.18; // Start slightly back along shaft ferrule!
        const yLine = BALL_RADIUS * 0.96;

        this.updateLinePoints(
          this.svbActiveRefLine,
          [
            new THREE.Vector3(
              cueBall.x - dx * startBack + rx * off,
              yLine,
              cueBall.z - dz * startBack + rz * off
            ),
            new THREE.Vector3(
              cueBall.x + dx * lineLen + rx * off,
              yLine,
              cueBall.z + dz * lineLen + rz * off
            ),
          ],
          true
        );
      } else {
        this.svbAnchorMesh.visible = false;
        this.svbActiveRefLine.visible = false;
      }
    } else {
      this.ghostBallMesh.visible = false;
      this.ghostRingMesh.visible = false;
      this.contactDotMesh.visible = false;
      this.cueToGhostLine.visible = false;
      this.objToPocketLine.visible = false;
      this.tangentLine.visible = false;
      this.throwCompLine.visible = false;
      this.svbAnchorMesh.visible = false;
      this.svbActiveRefLine.visible = false;
    }

    // Current user cue aim line (shown in Learn mode, hidden during Blind mode before reveal)
    if (cueBall && state.showCueAimLine && !state.isSimulating && !state.editMode) {
      const lineLen = analysis
        ? Math.min(analysis.distanceCueToGhostM + 0.12, 2.2)
        : 1.4;
      this.updateLinePoints(
        this.userAimLine,
        [
          new THREE.Vector3(cueBall.x, 0.0032, cueBall.z),
          new THREE.Vector3(
            cueBall.x + Math.cos(state.aimAngle) * lineLen,
            0.0032,
            cueBall.z + Math.sin(state.aimAngle) * lineLen
          ),
        ],
        true
      );
    } else {
      this.userAimLine.visible = false;
    }

    // Blind evaluation comparison line (shows exactly where the user aimed vs Ghost Ball)
    if (cueBall && state.blindEvaluation && analysis && !state.isSimulating) {
      const ev = state.blindEvaluation;
      const mat = this.blindUserLine.material as THREE.LineBasicMaterial;
      mat.color.set(
        ev.grade === 'perfect'
          ? '#10b981'
          : ev.grade === 'good'
            ? '#34d399'
            : '#f43f5e'
      );
      const len = analysis.distanceCueToGhostM + 0.08;
      this.updateLinePoints(
        this.blindUserLine,
        [
          new THREE.Vector3(cueBall.x, 0.0042, cueBall.z),
          new THREE.Vector3(
            cueBall.x + Math.cos(ev.aimedAngle) * len,
            0.0042,
            cueBall.z + Math.sin(ev.aimedAngle) * len
          ),
        ],
        true
      );
    } else {
      this.blindUserLine.visible = false;
    }

    // Post-shot trajectory trails
    if (state.lastShotEvents && state.lastShotEvents.cuePath.length >= 2) {
      this.updateLinePoints(
        this.cueTraceLine,
        state.lastShotEvents.cuePath.map((p) => new THREE.Vector3(p.x, 0.0025, p.z)),
        true
      );
      this.updateLinePoints(
        this.targetTraceLine,
        state.lastShotEvents.targetPath.map((p) => new THREE.Vector3(p.x, 0.0028, p.z)),
        state.lastShotEvents.targetPath.length >= 2
      );
    } else {
      this.cueTraceLine.visible = false;
      this.targetTraceLine.visible = false;
    }

    // 13mm McDermott Shaft-Edge Comparison Guides (both parallel left/right edges!)
    if (
      cueBall &&
      state.showShaftGuides &&
      !state.isSimulating &&
      !state.editMode
    ) {
      const halfTip = SHAFT_SPECS[state.profile.shaftType].tipDiameter * 0.5;
      const dx = Math.cos(state.aimAngle);
      const dz = Math.sin(state.aimAngle);
      const rx = -dz;
      const rz = dx;
      const projLen = analysis
        ? Math.min(analysis.distanceCueToGhostM + 0.14, 2.2)
        : 1.4;
      const yShaft = BALL_RADIUS * 0.92;

      this.updateLinePoints(
        this.shaftLeftLine,
        [
          new THREE.Vector3(cueBall.x - rx * halfTip, yShaft, cueBall.z - rz * halfTip),
          new THREE.Vector3(
            cueBall.x + dx * projLen - rx * halfTip,
            yShaft,
            cueBall.z + dz * projLen - rz * halfTip
          ),
        ],
        true
      );
      this.updateLinePoints(
        this.shaftRightLine,
        [
          new THREE.Vector3(cueBall.x + rx * halfTip, yShaft, cueBall.z + rz * halfTip),
          new THREE.Vector3(
            cueBall.x + dx * projLen + rx * halfTip,
            yShaft,
            cueBall.z + dz * projLen + rz * halfTip
          ),
        ],
        true
      );
    } else {
      this.shaftLeftLine.visible = false;
      this.shaftRightLine.visible = false;
    }

    // Predicted Cue-Ball Path Preview (shows Follow / Draw / English curve & rail rebound!)
    if (
      state.predictedCuePath &&
      state.predictedCuePath.length >= 2 &&
      !state.isSimulating &&
      !state.editMode
    ) {
      this.updateLinePoints(
        this.predictedCueLine,
        state.predictedCuePath.map((p) => new THREE.Vector3(p.x, 0.0034, p.z)),
        true
      );
    } else {
      this.predictedCueLine.visible = false;
    }

    // 9-Ball Green Position Leave Zone on the cloth
    if (state.positionZone && !state.editMode) {
      this.posZoneDisc.visible = true;
      this.posZoneDisc.position.set(state.positionZone.x, 0.0014, state.positionZone.z);
      this.posZoneDisc.scale.set(state.positionZone.radius, state.positionZone.radius, 1);

      this.posZoneRing.visible = true;
      this.posZoneRing.position.set(state.positionZone.x, 0.0017, state.positionZone.z);
      this.posZoneRing.scale.set(state.positionZone.radius, state.positionZone.radius, 1);
    } else {
      this.posZoneDisc.visible = false;
      this.posZoneRing.visible = false;
    }

    // 5. Update Camera Rig (Body Height, Stance, Contact-Point View, Realistic FOV)
    const cameraMoved = this.updateCamera(state, deltaSec);

    // 6. On-demand Render: render immediately while animating/moving/changing, 0 GPU idle when static!
    let ballSig = '';
    for (let i = 0; i < state.balls.length; i++) {
      const b = state.balls[i];
      ballSig += `${b.id}:${b.x.toFixed(4)},${b.z.toFixed(4)},${b.pocketed ? b.dropProgress.toFixed(2) : 0}|`;
    }
    const predLen = state.predictedCuePath?.length ?? 0;
    const predLast =
      predLen > 0
        ? `${state.predictedCuePath![predLen - 1].x.toFixed(3)},${state.predictedCuePath![predLen - 1].z.toFixed(3)}`
        : '';
    const sig =
      `${ballSig}#${state.aimAngle.toFixed(5)}#${state.cameraMode}#${this.standingOrbitYaw.toFixed(4)}` +
      `#${state.profile.heightCm},${state.profile.eyeHeightAboveCueCm},${state.profile.eyeDistanceBehindCueBallCm},${state.profile.eyeLateralOffsetMm},${state.profile.fovDeg},${state.profile.shaftType},${state.profile.showMeaslesDots},${state.profile.aimingSystem}` +
      `#${state.tipX.toFixed(2)},${state.tipY.toFixed(2)},${state.elevationDeg},${state.cuePullback.toFixed(4)}` +
      `#${state.cueVisible},${state.showGhostBall},${state.showSvbOverlay},${state.showThrowLine},${state.showCueAimLine},${state.showShaftGuides},${state.editMode},${Boolean(state.aimZoom)}` +
      `#${state.positionZone ? `${state.positionZone.x.toFixed(2)},${state.positionZone.z.toFixed(2)}` : ''}` +
      `#${predLen}:${predLast}` +
      `#${state.aimAnalysis?.targetPocket.id ?? ''},${state.aimAnalysis?.targetBall.id ?? ''},${state.blindEvaluation?.diagnosis ?? ''}` +
      `#${state.lastShotEvents?.cuePath.length ?? 0}`;

    const needsRender =
      this.forceRender ||
      state.isSimulating ||
      cameraMoved ||
      sig !== this.lastRenderSig;

    if (!needsRender) return;

    this.lastRenderSig = sig;
    this.forceRender = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }

  private updateCamera(state: SceneRenderState, deltaSec: number): boolean {
    const cue = state.balls.find((b) => b.id === 0) ?? { x: -0.4, z: 0 };
    const dx = Math.cos(state.aimAngle);
    const dz = Math.sin(state.aimAngle);
    const rx = -dz;
    const rz = dx;

    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();
    let targetFov = state.profile.fovDeg;

    const isPostShotFollow =
      (state.isSimulating && !state.cueVisible) || state.lastShotEvents !== null;

    if (isPostShotFollow) {
      if (!this.shotOriginCuePos) {
        this.shotOriginCuePos = { x: cue.x, z: cue.z };
        this.postShotTargetBallId = state.aimAnalysis?.targetBall.id ?? null;
        this.postShotPocketPos = state.aimAnalysis
          ? {
              x: state.aimAnalysis.targetPocket.aimX,
              z: state.aimAnalysis.targetPocket.aimZ,
            }
          : null;
      }
    } else {
      this.shotOriginCuePos = null;
      this.postShotPocketPos = null;
      this.postShotTargetBallId = null;
    }

    if (state.cameraMode === 'queue') {
      if (isPostShotFollow && this.shotOriginCuePos) {
        // Elevated follow-through overview (like standing up after the stroke)
        // so you clearly see from above where the object ball travels into/past the pocket!
        const origin = this.shotOriginCuePos;
        const elevH = Math.max(0.88, standingEyeHeightAboveSlate(state.profile.heightCm));
        const backDist = 0.94;
        targetPos.set(
          origin.x - dx * backDist,
          elevH,
          origin.z - dz * backDist
        );

        const trackedBall =
          this.postShotTargetBallId !== null
            ? state.balls.find((b) => b.id === this.postShotTargetBallId)
            : null;
        const pocket = this.postShotPocketPos;

        let lookX = origin.x + dx * 0.85;
        let lookZ = origin.z + dz * 0.85;
        if (trackedBall && !trackedBall.pocketed && pocket) {
          lookX = trackedBall.x * 0.6 + pocket.x * 0.4;
          lookZ = trackedBall.z * 0.6 + pocket.z * 0.4;
        } else if (pocket) {
          lookX = pocket.x * 0.72 + origin.x * 0.28;
          lookZ = pocket.z * 0.72 + origin.z * 0.28;
        }

        targetLook.set(lookX, BALL_RADIUS, lookZ);
        targetFov = Math.max(45, state.profile.fovDeg + 5);
      } else {
        const isPortrait = (this.camera.aspect || 1.5) < 0.85;
        const eyeDist =
          state.profile.eyeDistanceBehindCueBallCm / 100 + (isPortrait ? 0.12 : 0);
        const cueLiftAtEye =
          Math.sin(this.effectiveCueElevationRad) * Math.min(eyeDist, 0.52);
        const eyeH = BALL_RADIUS + cueLiftAtEye + state.profile.eyeHeightAboveCueCm / 100;
        const latOffset = state.profile.eyeLateralOffsetMm / 1000;

        targetPos.set(
          cue.x - dx * eyeDist + rx * latOffset,
          eyeH,
          cue.z - dz * eyeDist + rz * latOffset
        );

        const lookAhead = state.aimAnalysis
          ? Math.max(0.55, state.aimAnalysis.distanceCueToGhostM)
          : 1.1;
        targetLook.set(
          cue.x + dx * lookAhead,
          BALL_RADIUS * 0.92,
          cue.z + dz * lookAhead
        );
        if (state.aimZoom) {
          // Crisp optical ferrule-to-object-ball zoom along the exact same sightline (zero parallax shift!)
          targetFov = Math.max(17, Math.round(state.profile.fovDeg * 0.48));
        } else if (isPortrait) {
          targetFov = Math.min(54, state.profile.fovDeg + 6);
        }
      }
    } else if (state.cameraMode === 'standing') {
      const isPortrait = (this.camera.aspect || 1.5) < 0.85;
      const standH =
        standingEyeHeightAboveSlate(state.profile.heightCm) * (isPortrait ? 0.94 : 1);
      const standAngle = state.aimAngle + this.standingOrbitYaw;
      const sdx = Math.cos(standAngle);
      const sdz = Math.sin(standAngle);
      const standDist = isPortrait ? 1.08 : 0.88;

      targetPos.set(cue.x - sdx * standDist, standH, cue.z - sdz * standDist);
      const cueWeight = isPortrait ? 0.48 : 0.35;
      const objWeight = 1 - cueWeight;
      const focusX = state.aimAnalysis
        ? cue.x * cueWeight + state.aimAnalysis.targetBall.x * objWeight
        : 0;
      const focusZ = state.aimAnalysis
        ? cue.z * cueWeight + state.aimAnalysis.targetBall.z * objWeight
        : 0;
      targetLook.set(focusX, BALL_RADIUS, focusZ);
      targetFov = isPortrait
        ? Math.max(50, state.profile.fovDeg + 10)
        : Math.max(44, state.profile.fovDeg + 4);
    } else if (state.cameraMode === 'contact') {
      // Pro Pre-Shot Contact-Point View: directly behind the Object Ball looking straight
      // through the exact Contact Point & Ghost Ball into the center of the target pocket!
      const pocket = state.aimAnalysis?.targetPocket ?? this.tableGeometry.pockets[2];
      const obj = state.aimAnalysis?.targetBall ?? { x: 0.2, z: 0 };
      const vx = pocket.aimX - obj.x;
      const vz = pocket.aimZ - obj.z;
      const vLen = Math.hypot(vx, vz) || 1;
      const ux = vx / vLen;
      const uz = vz / vLen;

      // Stand comfortably behind the Object Ball along the pocket-to-object line
      // for a clear direct line of sight through the contact point into the pocket
      const backDist = 0.74;
      targetPos.set(
        obj.x - ux * backDist,
        0.255,
        obj.z - uz * backDist
      );
      // Look straight through the object ball contact point toward the pocket mouth
      targetLook.set(
        obj.x * 0.35 + pocket.aimX * 0.65,
        BALL_RADIUS * 0.85,
        obj.z * 0.35 + pocket.aimZ * 0.65
      );
      targetFov = 38;
    } else if (state.cameraMode === 'topdown') {
      const aspect = this.camera.aspect || 1.5;
      targetFov = 36;
      const vFovRad = (targetFov * Math.PI) / 180;
      const padL = this.tableGeometry.length + 0.56;
      const padW = this.tableGeometry.width + 0.56;

      const distForHeight = padW / (2 * Math.tan(vFovRad / 2));
      const distForWidth = padL / (2 * Math.tan(vFovRad / 2) * aspect);
      const height = Math.max(distForHeight, distForWidth) * 1.08;

      targetPos.set(0, height, 0.001);
      targetLook.set(0, 0, 0);
    } else {
      const pocket = state.aimAnalysis?.targetPocket ?? this.tableGeometry.pockets[2];
      const obj = state.aimAnalysis?.targetBall ?? { x: 0.2, z: 0 };
      const vx = pocket.aimX - obj.x;
      const vz = pocket.aimZ - obj.z;
      const vLen = Math.hypot(vx, vz) || 1;
      const ux = vx / vLen;
      const uz = vz / vLen;

      targetPos.set(
        pocket.aimX + ux * 0.58,
        0.34,
        pocket.aimZ + uz * 0.58
      );
      targetLook.set(obj.x, BALL_RADIUS, obj.z);
      targetFov = 42;
    }

    let moved = false;

    if (Math.abs(this.camera.fov - targetFov) > 0.08) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, deltaSec * 12);
      this.camera.updateProjectionMatrix();
      moved = true;
    } else if (this.camera.fov !== targetFov) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
      moved = true;
    }

    if (!this.cameraInitialized) {
      this.currentCamPos.copy(targetPos);
      this.currentCamLook.copy(targetLook);
      this.cameraInitialized = true;
      moved = true;
    } else {
      const posDist = this.currentCamPos.distanceTo(targetPos);
      const lookDist = this.currentCamLook.distanceTo(targetLook);
      if (posDist > 0.0012 || lookDist > 0.0012) {
        const lerpAlpha = 1 - Math.exp(-Math.min(deltaSec, 0.1) * 14);
        this.currentCamPos.lerp(targetPos, lerpAlpha);
        this.currentCamLook.lerp(targetLook, lerpAlpha);
        moved = true;
      } else if (posDist > 0 || lookDist > 0) {
        this.currentCamPos.copy(targetPos);
        this.currentCamLook.copy(targetLook);
        moved = true;
      }
    }

    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentCamLook);
    return moved;
  }

  private getNDC(e: PointerEvent): THREE.Vector2 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.isPointerDown = true;
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.lastPointerX = e.clientX;
    this.pointerMoved = false;
    this.draggedBallId = null;

    if (this.latestState?.editMode && !this.latestState.isSimulating) {
      const ndc = this.getNDC(e);
      this.raycaster.setFromCamera(ndc, this.camera);
      const meshes = Array.from(this.ballMeshes.values()).filter((m) => m.visible);
      const hits = this.raycaster.intersectObjects(meshes, false);
      if (hits.length > 0 && typeof hits[0].object.userData.ballId === 'number') {
        this.draggedBallId = hits[0].object.userData.ballId;
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.isPointerDown || !this.latestState) return;
    const totalMove = Math.hypot(
      e.clientX - this.pointerStartX,
      e.clientY - this.pointerStartY
    );
    if (totalMove > 4) this.pointerMoved = true;

    // 1. Dragging a ball in Ball-Editor mode
    if (this.latestState.editMode && this.draggedBallId !== null) {
      const ndc = this.getNDC(e);
      this.raycaster.setFromCamera(ndc, this.camera);
      const hitPoint = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.slatePlane, hitPoint)) {
        this.callbacks.onMoveBall(this.draggedBallId, hitPoint.x, hitPoint.z);
      }
      return;
    }

    if (this.latestState.isSimulating) return;

    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;

    if (this.latestState.cameraMode === 'standing') {
      // Orbit around the shot in Standing Pre-Shot view
      this.standingOrbitYaw -= dx * 0.005;
    } else if (this.latestState.cameraMode === 'queue') {
      // Natural horizontal aiming drag (Shift = 5x ultra-fine precision on MacBook!)
      const fineScale = e.shiftKey ? 0.00055 : 0.0024;
      this.callbacks.onAimDelta(dx * fineScale);
    } else if (this.latestState.cameraMode === 'topdown') {
      const fineScale = e.shiftKey ? 0.0008 : 0.0036;
      this.callbacks.onAimDelta(dx * fineScale);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.isPointerDown) return;
    this.isPointerDown = false;
    const wasTap = !this.pointerMoved;
    this.draggedBallId = null;

    if (!wasTap || !this.latestState || this.latestState.isSimulating) return;

    // Tap/click on pocket or object ball to select target
    const ndc = this.getNDC(e);
    this.raycaster.setFromCamera(ndc, this.camera);

    if (this.table3D) {
      const pocketMeshes = this.table3D.pocketClickMeshes.map((p) => p.mesh);
      const pHits = this.raycaster.intersectObjects(pocketMeshes, false);
      if (pHits.length > 0 && pHits[0].object.userData.pocketId) {
        this.callbacks.onSelectPocket(pHits[0].object.userData.pocketId as PocketId);
        return;
      }
    }

    const ballList = Array.from(this.ballMeshes.values()).filter(
      (m) => m.visible && m.userData.ballId > 0
    );
    const bHits = this.raycaster.intersectObjects(ballList, false);
    if (bHits.length > 0 && typeof bHits[0].object.userData.ballId === 'number') {
      this.callbacks.onSelectBall(bHits[0].object.userData.ballId);
    }
  };

  private handleResize(): void {
    const w = this.container.clientWidth || 800;
    const h = Math.max(1, this.container.clientHeight || 600);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.forceRender = true;
  }

  public dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);

    this.table3D?.dispose();
    this.cue3D?.dispose();
    this.ballGeo.dispose();
    this.shadowGeo.dispose();
    this.shadowTex.dispose();
    for (const tex of this.ballTextures.values()) tex.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
