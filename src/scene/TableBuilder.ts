import * as THREE from 'three';
import { BALL_DIAMETER, TABLE_HEIGHT } from '../physics/constants';
import { PocketId, TableGeometry } from '../physics/geometry';
import {
  createBrushedNickelTexture,
  createBrunswickPlaqueTexture,
  createBrunswickWoodTextures,
  createClothTextures,
} from './textures';

export interface BuiltTable3D {
  group: THREE.Group;
  lightFixtureGroup: THREE.Group;
  pocketClickMeshes: Array<{ pocketId: PocketId; mesh: THREE.Mesh }>;
  pocketHighlightRings: Map<PocketId, THREE.Mesh>;
  dispose: () => void;
}

/**
 * Constructs an authentic, true-to-scale (SI meters) Brunswick Gold Crown V / VI
 * tournament pool table (7ft or 9ft):
 * - Sleek continuous rounded-rectangle outer silhouette (ZERO protruding plates or floating discs!)
 * - True carved 6-hole slate bed with recessed black leather drop pockets below
 * - Authentic K-55 beveled overhanging cushions matching physics segments 1:1
 * - Glossy Mahogany top rails seamlessly joined with flush mitered brushed-nickel corner & side castings
 * - Inlaid mother-of-pearl diamond sights, Brunswick Gold Crown nameplate & dual pedestal base
 */
export function buildTable3D(table: TableGeometry): BuiltTable3D {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const pocketClickMeshes: Array<{ pocketId: PocketId; mesh: THREE.Mesh }> = [];
  const pocketHighlightRings = new Map<PocketId, THREE.Mesh>();

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- Materials ---
  const clothTextures = createClothTextures();
  track(clothTextures.map);
  track(clothTextures.bumpMap);

  const woodTextures = createBrunswickWoodTextures();
  track(woodTextures.map);
  track(woodTextures.bumpMap);

  const nickelTex = track(createBrushedNickelTexture());
  const plaqueTex = track(createBrunswickPlaqueTexture());

  const clothMat = track(
    new THREE.MeshStandardMaterial({
      map: clothTextures.map,
      bumpMap: clothTextures.bumpMap,
      bumpScale: 0.0012,
      roughness: 0.88,
      metalness: 0.02,
    })
  );

  const cushionClothMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0c5c84',
      bumpMap: clothTextures.bumpMap,
      bumpScale: 0.001,
      roughness: 0.84,
      metalness: 0.02,
    })
  );

  const jawFacingMat = track(
    new THREE.MeshStandardMaterial({
      color: '#094a6b',
      roughness: 0.82,
      metalness: 0.03,
    })
  );

  const mahoganyRailMat = track(
    new THREE.MeshStandardMaterial({
      map: woodTextures.map,
      bumpMap: woodTextures.bumpMap,
      bumpScale: 0.0008,
      roughness: 0.22,
      metalness: 0.06,
    })
  );

  const cabinetWoodMat = track(
    new THREE.MeshStandardMaterial({
      map: woodTextures.map,
      color: '#b08c7a',
      roughness: 0.38,
      metalness: 0.05,
    })
  );

  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#121010',
      roughness: 0.55,
      metalness: 0.14,
    })
  );

  // Subtle satin brushed-nickel / gunmetal Brunswick Gold Crown castings
  const brushedNickelMat = track(
    new THREE.MeshStandardMaterial({
      map: nickelTex,
      color: '#959ca8',
      roughness: 0.3,
      metalness: 0.84,
      envMapIntensity: 0.85,
    })
  );

  const pocketLeatherMat = track(
    new THREE.MeshStandardMaterial({
      color: '#040507',
      roughness: 0.96,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );

  const diamondMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f2ede2',
      roughness: 0.2,
      metalness: 0.25,
      emissive: '#3a352a',
      emissiveIntensity: 0.12,
    })
  );

  const plaqueMat = track(
    new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.28,
      metalness: 0.65,
    })
  );

  const { length, width, halfL, halfW } = table;
  const cushionDepth = 0.048;
  const cushionHeight = BALL_DIAMETER * 0.675; // ~38.6 mm above slate
  const railWidth = 0.132; // Authentic ~5.2 inch Brunswick top rail
  const railTopY = cushionHeight + 0.008; // ~46.6 mm above slate
  const railThickness = 0.056;

  const railInnerX = halfL + cushionDepth;
  const railInnerZ = halfW + cushionDepth;
  const outerX = railInnerX + railWidth;
  const outerZ = railInnerZ + railWidth;
  const outerCornerR = 0.055; // Sleek Brunswick Gold Crown outer corner radius

  // Flush casting span along the rails (meets mahogany rails with zero seam!)
  const cornerCastingSpan = 0.235;
  const sideCastingHalfSpan = 0.12;

  // =========================================================================
  // 1. TRUE CARVED 6-HOLE SLATE BED (Real sunken pocket cutouts)
  // =========================================================================
  const bedHalfL = halfL + 0.145;
  const bedHalfW = halfW + 0.145;
  const slateShape = new THREE.Shape();
  slateShape.moveTo(-bedHalfL, -bedHalfW);
  slateShape.lineTo(bedHalfL, -bedHalfW);
  slateShape.lineTo(bedHalfL, bedHalfW);
  slateShape.lineTo(-bedHalfL, bedHalfW);
  slateShape.closePath();

  for (const pocket of table.pockets) {
    const holeR = pocket.dropRadius * 1.01;
    const hole = new THREE.Path();
    // Rx(-90°) maps shape +Y -> world -Z
    hole.absarc(pocket.dropX, -pocket.dropZ, holeR, 0, Math.PI * 2, true);
    slateShape.holes.push(hole);
  }

  const slateDepth = 0.028;
  const slateGeo = track(
    new THREE.ExtrudeGeometry(slateShape, {
      depth: slateDepth,
      bevelEnabled: false,
      curveSegments: 32,
    })
  );

  const posAttr = slateGeo.attributes.position;
  const uvAttr = slateGeo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    uvAttr.setXY(
      i,
      (posAttr.getX(i) + bedHalfL) / 1.0,
      (posAttr.getY(i) + bedHalfW) / 1.0
    );
  }
  uvAttr.needsUpdate = true;

  const slateMesh = new THREE.Mesh(slateGeo, clothMat);
  slateMesh.rotation.x = -Math.PI / 2;
  slateMesh.position.y = -slateDepth;
  slateMesh.receiveShadow = true;
  group.add(slateMesh);

  // Subtle Tournament Cloth Markings: Head String (-L/4) & Aramith Foot Spot (+L/4)
  const chalkLineMat = track(
    new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.2 })
  );
  const headStringGeo = track(new THREE.PlaneGeometry(0.0022, width - 0.02));
  const headString = new THREE.Mesh(headStringGeo, chalkLineMat);
  headString.rotation.x = -Math.PI / 2;
  headString.position.set(-halfL * 0.5, 0.0004, 0);
  group.add(headString);

  const footSpotOuterGeo = track(new THREE.CircleGeometry(0.0095, 20));
  const footSpotOuterMat = track(
    new THREE.MeshBasicMaterial({ color: '#0a0f18', transparent: true, opacity: 0.82 })
  );
  const footSpotOuter = new THREE.Mesh(footSpotOuterGeo, footSpotOuterMat);
  footSpotOuter.rotation.x = -Math.PI / 2;
  footSpotOuter.position.set(halfL * 0.5, 0.0005, 0);
  group.add(footSpotOuter);

  const footSpotInnerGeo = track(new THREE.CircleGeometry(0.0032, 14));
  const footSpotInnerMat = track(
    new THREE.MeshBasicMaterial({ color: '#f1f5f9', transparent: true, opacity: 0.85 })
  );
  const footSpotInner = new THREE.Mesh(footSpotInnerGeo, footSpotInnerMat);
  footSpotInner.rotation.x = -Math.PI / 2;
  footSpotInner.position.set(halfL * 0.5, 0.0006, 0);
  group.add(footSpotInner);

  // Precompute exact pocket-casting inner rail intersection points so every monolithic
  // K-55 cushion miter terminates flush against the brushed-nickel Brunswick castings (ZERO gap!)
  const dC = table.cornerMouth / Math.SQRT2;
  const halfS = table.sideMouth / 2;

  const cornerSample = table.pockets.find((p) => p.id === 'TR')!;
  const cHoleR = cornerSample.dropRadius * 1.01;
  const cx = Math.abs(cornerSample.dropX);
  const cy = Math.abs(cornerSample.dropZ);
  const cDelta = railInnerX - cx;
  const cChord = Math.sqrt(Math.max(0.0001, cHoleR * cHoleR - cDelta * cDelta));
  const pAx = cx - cChord; // X where corner pocket circle meets long rail inner face
  const pBy = cy - cChord; // Z where corner pocket circle meets short rail inner face

  const sideSample = table.pockets.find((p) => p.id === 'TM')!;
  const sHoleR = sideSample.dropRadius * 1.01;
  const sy = Math.abs(sideSample.dropZ);
  const sDelta = railInnerZ - sy;
  const sChord = Math.sqrt(Math.max(0.0001, sHoleR * sHoleR - sDelta * sDelta));

  // =========================================================================
  // 2. SEAMLESS ONE-PIECE MITERED K-55 CUSHIONS (ZERO detached jaw blocks!)
  // =========================================================================
  // Builds a single continuous watertight 3D cushion trapezoid whose ends are cleanly
  // mitered from the exact physics pocket knuckles straight to the pocket casting lip!
  const addMonolithicCushion = (
    fl: [number, number], // Front-left knuckle (at nose line)
    fr: [number, number], // Front-right knuckle (at nose line)
    br: [number, number], // Back-right (at mahogany rail / casting junction)
    bl: [number, number], // Back-left (at mahogany rail / casting junction)
    inwardNormal: [number, number] // Unit vector pointing INTO the playing surface
  ) => {
    const [inx, inz] = inwardNormal;
    const noseY = BALL_DIAMETER * 0.635;
    const topY = cushionHeight;
    const undercut = 0.011; // Real K-55 lower shadow undercut (11 mm back from nose)
    const topBevel = 0.007; // Upper cloth bevel from nose back to flat rail lip

    // Project undercut & topBevel ALONG the exact jaw miter vectors (fl->bl and fr->br)
    // so that every pocket jaw face is 100% COPLANAR (zero twisted quads or diagonal slits!)
    const shiftAlongJaw = (
      front: [number, number],
      back: [number, number],
      perpDist: number
    ): [number, number] => {
      const vx = back[0] - front[0];
      const vz = back[1] - front[1];
      const perpDepth = -(vx * inx + vz * inz);
      if (perpDepth > 1e-4) {
        const t = Math.min(0.85, perpDist / perpDepth);
        return [front[0] + vx * t, front[1] + vz * t];
      }
      return [front[0] - inx * perpDist, front[1] - inz * perpDist];
    };

    // 3 stacked quadrilateral rings (Bottom y=0, Nose y=noseY, Top y=topY)
    const bFL = shiftAlongJaw(fl, bl, undercut);
    const bFR = shiftAlongJaw(fr, br, undercut);
    const tFL = shiftAlongJaw(fl, bl, topBevel);
    const tFR = shiftAlongJaw(fr, br, topBevel);

    // 12 vertices: 0..3 bottom, 4..7 nose, 8..11 top
    const pts: Array<[number, number, number]> = [
      // Bottom ring (y = 0)
      [bFL[0], 0, bFL[1]],
      [bFR[0], 0, bFR[1]],
      [br[0], 0, br[1]],
      [bl[0], 0, bl[1]],
      // Nose ring (y = noseY) — exact physics contact line!
      [fl[0], noseY, fl[1]],
      [fr[0], noseY, fr[1]],
      [br[0], noseY, br[1]],
      [bl[0], noseY, bl[1]],
      // Top ring (y = topY) — flush with mahogany rail inner face!
      [tFL[0], topY, tFL[1]],
      [tFR[0], topY, tFR[1]],
      [br[0], topY, br[1]],
      [bl[0], topY, bl[1]],
    ];

    const positions: number[] = [];
    const uvs: number[] = [];

    // Helper to push a quad (a, b, c, d) with flat-shaded crisp cushion facets
    const pushQuad = (a: number, b: number, c: number, d: number) => {
      const pa = pts[a];
      const pb = pts[b];
      const pc = pts[c];
      const pd = pts[d];
      positions.push(
        pa[0], pa[1], pa[2],
        pb[0], pb[1], pb[2],
        pc[0], pc[1], pc[2],
        pa[0], pa[1], pa[2],
        pc[0], pc[1], pc[2],
        pd[0], pd[1], pd[2]
      );
      uvs.push(
        pa[0], pa[2],
        pb[0], pb[2],
        pc[0], pc[2],
        pa[0], pa[2],
        pc[0], pc[2],
        pd[0], pd[2]
      );
    };

    // Check 2D winding of (fl -> fr -> br -> bl) in XZ so outward faces have correct normals
    const cross2D =
      (fr[0] - fl[0]) * (bl[1] - fl[1]) - (fr[1] - fl[1]) * (bl[0] - fl[0]);
    const flip = cross2D < 0;

    const addFace = (a: number, b: number, c: number, d: number) => {
      if (flip) pushQuad(a, d, c, b);
      else pushQuad(a, b, c, d);
    };

    // Top cloth surface (flush cap)
    addFace(8, 11, 10, 9);
    // Upper front bevel (nose -> top)
    addFace(4, 8, 9, 5);
    // Lower front undercut (bottom -> nose)
    addFace(0, 4, 5, 1);
    // Left mitered pocket jaw (smooth continuous cloth-covered jaw!)
    addFace(3, 7, 4, 0);
    addFace(7, 11, 8, 4);
    // Right mitered pocket jaw (smooth continuous cloth-covered jaw!)
    addFace(1, 5, 6, 2);
    addFace(5, 9, 10, 6);
    // Back vertical face (tucked against mahogany rail)
    addFace(2, 6, 7, 3);
    addFace(6, 10, 11, 7);

    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, cushionClothMat);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // Suppress unused warning on jawFacingMat while keeping uniform tournament cloth look
  void jawFacingMat;

  // 4 Long-Rail Monolithic Cushions (flush from corner casting lip to side casting lip)
  // Top-Left (-Z, x < 0)
  addMonolithicCushion(
    [-halfL + dC, -halfW],
    [-halfS, -halfW],
    [-sChord, -railInnerZ],
    [-pAx, -railInnerZ],
    [0, 1]
  );
  // Top-Right (-Z, x > 0)
  addMonolithicCushion(
    [halfS, -halfW],
    [halfL - dC, -halfW],
    [pAx, -railInnerZ],
    [sChord, -railInnerZ],
    [0, 1]
  );
  // Bottom-Left (+Z, x < 0)
  addMonolithicCushion(
    [-halfS, halfW],
    [-halfL + dC, halfW],
    [-pAx, railInnerZ],
    [-sChord, railInnerZ],
    [0, -1]
  );
  // Bottom-Right (+Z, x > 0)
  addMonolithicCushion(
    [halfL - dC, halfW],
    [halfS, halfW],
    [sChord, railInnerZ],
    [pAx, railInnerZ],
    [0, -1]
  );

  // 2 Short-Rail Monolithic Cushions (Head Rail -X & Foot Rail +X)
  // Left Head Rail (-X)
  addMonolithicCushion(
    [-halfL, halfW - dC],
    [-halfL, -halfW + dC],
    [-railInnerX, -pBy],
    [-railInnerX, pBy],
    [1, 0]
  );
  // Right Foot Rail (+X)
  addMonolithicCushion(
    [halfL, -halfW + dC],
    [halfL, halfW - dC],
    [railInnerX, pBy],
    [railInnerX, -pBy],
    [-1, 0]
  );

  // =========================================================================
  // 3. GLOSSY MAHOGANY TOP RAILS (Exact flush join with Brunswick castings!)
  // =========================================================================
  const railBevel = 0.003;
  const railExtrudeDepth = railThickness - railBevel * 2;
  const railBaseY = railTopY - railThickness + railBevel;

  const addMahoganyRail = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    isHorizontal: boolean
  ) => {
    const len = isHorizontal ? Math.abs(x2 - x1) : Math.abs(z2 - z1);
    const w = railWidth - railBevel * 2;
    const shape = new THREE.Shape();
    shape.moveTo(-len / 2, -w / 2);
    shape.lineTo(len / 2, -w / 2);
    shape.lineTo(len / 2, w / 2);
    shape.lineTo(-len / 2, w / 2);
    shape.closePath();

    const geo = track(
      new THREE.ExtrudeGeometry(shape, {
        depth: railExtrudeDepth,
        bevelEnabled: true,
        bevelThickness: railBevel,
        bevelSize: railBevel,
        bevelSegments: 1,
      })
    );
    const mesh = new THREE.Mesh(geo, mahoganyRailMat);
    mesh.rotation.x = -Math.PI / 2;
    if (!isHorizontal) mesh.rotation.z = Math.PI / 2;
    mesh.position.set((x1 + x2) * 0.5, railBaseY, (z1 + z2) * 0.5);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  const longRailCenterZ = railInnerZ + railWidth / 2;
  const shortRailCenterX = railInnerX + railWidth / 2;
  const longStart = outerX - cornerCastingSpan;
  const shortStart = outerZ - cornerCastingSpan;

  // 4 Long mahogany rail sections (flush against corner & side castings)
  addMahoganyRail(-longStart, -longRailCenterZ, -sideCastingHalfSpan, -longRailCenterZ, true);
  addMahoganyRail(sideCastingHalfSpan, -longRailCenterZ, longStart, -longRailCenterZ, true);
  addMahoganyRail(-longStart, longRailCenterZ, -sideCastingHalfSpan, longRailCenterZ, true);
  addMahoganyRail(sideCastingHalfSpan, longRailCenterZ, longStart, longRailCenterZ, true);

  // 2 Short mahogany rail sections (flush against corner castings)
  addMahoganyRail(-shortRailCenterX, -shortStart, -shortRailCenterX, shortStart, false);
  addMahoganyRail(shortRailCenterX, -shortStart, shortRailCenterX, shortStart, false);

  // =========================================================================
  // 4. INLAID MOTHER-OF-PEARL RAIL SIGHTS & BRUNSWICK GOLD CROWN NAMEPLATE
  // =========================================================================
  const diamondOuterGeo = track(new THREE.BoxGeometry(0.015, 0.0012, 0.015));
  const diamondInnerGeo = track(new THREE.BoxGeometry(0.011, 0.0016, 0.011));
  const addDiamondSight = (x: number, z: number) => {
    const border = new THREE.Mesh(diamondOuterGeo, darkTrimMat);
    border.rotation.y = Math.PI / 4;
    border.position.set(x, railTopY + 0.0005, z);
    group.add(border);

    const inlay = new THREE.Mesh(diamondInnerGeo, diamondMat);
    inlay.rotation.y = Math.PI / 4;
    inlay.position.set(x, railTopY + 0.0008, z);
    group.add(inlay);
  };

  for (const sz of [-1, 1]) {
    for (const frac of [-3 / 8, -2 / 8, -1 / 8, 1 / 8, 2 / 8, 3 / 8]) {
      addDiamondSight(frac * length, sz * (railInnerZ + railWidth * 0.44));
    }
  }
  for (const sx of [-1, 1]) {
    for (const frac of [-1 / 4, 0, 1 / 4]) {
      addDiamondSight(sx * (railInnerX + railWidth * 0.44), frac * width);
    }
  }

  // Authentic flush "BRUNSWICK GOLD CROWN" nameplate on head rail & foot apron
  const plaqueGeo = track(new THREE.BoxGeometry(0.034, 0.0018, 0.145));
  const headPlaque = new THREE.Mesh(plaqueGeo, plaqueMat);
  headPlaque.position.set(-railInnerX - railWidth * 0.72, railTopY + 0.0009, 0);
  group.add(headPlaque);

  const apronPlaqueGeo = track(new THREE.BoxGeometry(0.004, 0.044, 0.175));
  const footApronPlaque = new THREE.Mesh(apronPlaqueGeo, plaqueMat);
  footApronPlaque.position.set(outerX - 0.025, -0.09, 0);
  group.add(footApronPlaque);

  // =========================================================================
  // 5. FLUSH MITERED BRUNSWICK CORNER & SIDE CASTINGS + REAL DROP POCKETS
  // =========================================================================
  // 5a. Build ONE canonical Top-Right corner casting (+X, +Y in XY shape => +X, -Z in world)
  // and mirror it cleanly into all 4 corners! Outer contour matches the table rectangle + rounded corner 1:1.
  const pAy = railInnerZ;
  const pBx = railInnerX;
  const angleA = Math.atan2(pAy - cy, pAx - cx);
  const angleB = Math.atan2(pBy - cy, pBx - cx);

  const cornerCastingShape = new THREE.Shape();
  cornerCastingShape.moveTo(outerX - cornerCastingSpan, railInnerZ + railBevel);
  cornerCastingShape.lineTo(pAx, pAy);
  // Concave circular pocket mouth carved cleanly into the flush metal corner casting
  cornerCastingShape.absarc(cx, cy, cHoleR, angleA, angleB, true);
  cornerCastingShape.lineTo(railInnerX + railBevel, outerZ - cornerCastingSpan);
  cornerCastingShape.lineTo(outerX - railBevel, outerZ - cornerCastingSpan);
  cornerCastingShape.lineTo(outerX - railBevel, outerZ - outerCornerR);
  // Sleek Brunswick rounded outer table corner (flush with mahogany rails!)
  cornerCastingShape.absarc(
    outerX - outerCornerR,
    outerZ - outerCornerR,
    outerCornerR - railBevel,
    0,
    Math.PI / 2,
    false
  );
  cornerCastingShape.lineTo(outerX - cornerCastingSpan, outerZ - railBevel);
  cornerCastingShape.closePath();

  const cornerCastingGeo = track(
    new THREE.ExtrudeGeometry(cornerCastingShape, {
      depth: railExtrudeDepth + 0.0006,
      bevelEnabled: true,
      bevelThickness: railBevel,
      bevelSize: railBevel,
      bevelSegments: 2,
      curveSegments: 32,
    })
  );

  // 5b. Build ONE canonical Top-Middle side pocket casting (+Y in XY shape => -Z in world)
  // Straight flush outer edge at y = outerZ - railBevel (ZERO bulging metal plate!)
  const angleSL = Math.atan2(railInnerZ - sy, -sChord);
  const angleSR = Math.atan2(railInnerZ - sy, sChord);

  const sideCastingShape = new THREE.Shape();
  sideCastingShape.moveTo(-sideCastingHalfSpan, railInnerZ + railBevel);
  sideCastingShape.lineTo(-sChord, railInnerZ);
  // Concave circular pocket mouth carved cleanly out of the flush side casting
  sideCastingShape.absarc(0, sy, sHoleR, angleSL, angleSR, true);
  sideCastingShape.lineTo(sideCastingHalfSpan, railInnerZ + railBevel);
  sideCastingShape.lineTo(sideCastingHalfSpan, outerZ - railBevel);
  sideCastingShape.lineTo(-sideCastingHalfSpan, outerZ - railBevel);
  sideCastingShape.closePath();

  const sideCastingGeo = track(
    new THREE.ExtrudeGeometry(sideCastingShape, {
      depth: railExtrudeDepth + 0.0006,
      bevelEnabled: true,
      bevelThickness: railBevel,
      bevelSize: railBevel,
      bevelSegments: 2,
      curveSegments: 32,
    })
  );

  // Place all 4 corner castings & 2 side castings + sunken 3D leather drop pockets
  for (const pocket of table.pockets) {
    const holeR = pocket.dropRadius * 1.01;

    // Deep dark leather pocket sleeve extending DOWN through the carved slate hole
    const linerHeight = 0.145;
    const linerWallGeo = track(
      new THREE.CylinderGeometry(holeR - 0.0006, holeR * 0.88, linerHeight, 36, 1, true)
    );
    const linerWall = new THREE.Mesh(linerWallGeo, pocketLeatherMat);
    linerWall.position.set(pocket.dropX, -linerHeight / 2 + 0.0005, pocket.dropZ);
    group.add(linerWall);

    const linerFloorGeo = track(new THREE.CircleGeometry(holeR * 0.89, 32));
    const linerFloor = new THREE.Mesh(linerFloorGeo, pocketLeatherMat);
    linerFloor.rotation.x = -Math.PI / 2;
    linerFloor.position.set(pocket.dropX, -linerHeight + 0.002, pocket.dropZ);
    group.add(linerFloor);

    // Subtle recessed black rubber pocket liner lip cleanly inside the outer metal casting opening (no z-fighting)
    const ox = pocket.isCorner ? Math.sign(pocket.dropX) : 0;
    const oz = Math.sign(pocket.dropZ);
    const outTheta = Math.atan2(ox, oz);
    const arcLen = pocket.isCorner ? Math.PI * 1.15 : Math.PI * 1.05;
    const partialLipGeo = track(
      new THREE.CylinderGeometry(
        holeR - 0.0008,
        holeR - 0.0008,
        railTopY + 0.001,
        36,
        1,
        true,
        outTheta - arcLen / 2,
        arcLen
      )
    );
    const partialLip = new THREE.Mesh(partialLipGeo, pocketLeatherMat);
    partialLip.position.set(pocket.dropX, (railTopY + 0.001) / 2 - 0.002, pocket.dropZ);
    group.add(partialLip);

    // Mount the exact flush Brunswick brushed-nickel casting (zero floating/protruding plates!)
    if (pocket.isCorner) {
      const sx = Math.sign(pocket.dropX);
      const sz = Math.sign(pocket.dropZ);
      const castMesh = new THREE.Mesh(cornerCastingGeo, brushedNickelMat);
      castMesh.rotation.x = -Math.PI / 2;
      castMesh.scale.set(sx, -sz, 1);
      castMesh.position.set(0, railBaseY, 0);
      castMesh.receiveShadow = true;
      group.add(castMesh);
    } else {
      const sz = Math.sign(pocket.dropZ);
      const castMesh = new THREE.Mesh(sideCastingGeo, brushedNickelMat);
      castMesh.rotation.x = -Math.PI / 2;
      castMesh.scale.set(1, -sz, 1);
      castMesh.position.set(0, railBaseY, 0);
      castMesh.receiveShadow = true;
      group.add(castMesh);
    }

    // Delicate hairline target indicator ring recessed inside the active target pocket
    const ringGeo = track(new THREE.RingGeometry(holeR * 0.89, holeR * 0.96, 36));
    const ringMat = track(
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
      })
    );
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(pocket.dropX, -0.006, pocket.dropZ);
    group.add(ringMesh);
    pocketHighlightRings.set(pocket.id, ringMesh);

    // Invisible click target for selecting pocket
    const hitGeo = track(
      new THREE.CylinderGeometry(holeR * 1.45, holeR * 1.45, 0.06, 12)
    );
    const hitMat = track(new THREE.MeshBasicMaterial({ visible: false }));
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(pocket.dropX, 0.015, pocket.dropZ);
    hitMesh.userData = { pocketId: pocket.id };
    group.add(hitMesh);
    pocketClickMeshes.push({ pocketId: pocket.id, mesh: hitMesh });
  }

  // Ensure mirrored corner/side castings render both faces cleanly without inverted normals
  brushedNickelMat.side = THREE.DoubleSide;

  // =========================================================================
  // 6. BRUNSWICK GOLD CROWN APRON, BRUSHED-NICKEL TRIM & DUAL PEDESTALS
  // =========================================================================
  const apronL = outerX * 2 - 0.06;
  const apronW = outerZ * 2 - 0.06;
  const apronH = 0.23;

  const apronGeo = track(new THREE.BoxGeometry(apronL, apronH, apronW));
  const apronMesh = new THREE.Mesh(apronGeo, cabinetWoodMat);
  apronMesh.position.set(0, -0.025 - apronH / 2, 0);
  group.add(apronMesh);

  // Iconic horizontal brushed-nickel Gold Crown lower apron molding
  const trimBandGeo = track(new THREE.BoxGeometry(apronL + 0.012, 0.022, apronW + 0.012));
  const trimBand = new THREE.Mesh(trimBandGeo, brushedNickelMat);
  trimBand.position.set(0, -0.025 - apronH + 0.024, 0);
  group.add(trimBand);

  const shadowRevealGeo = track(new THREE.BoxGeometry(apronL + 0.008, 0.016, apronW + 0.008));
  const shadowReveal = new THREE.Mesh(shadowRevealGeo, darkTrimMat);
  shadowReveal.position.set(0, -0.022, 0);
  group.add(shadowReveal);

  // Dual Flared Brunswick Gold Crown Pedestal Legs + Center Stretcher
  const pedHeight = TABLE_HEIGHT - 0.025 - apronH;
  const pedX = halfL * 0.62;
  const pedTopW = apronW * 0.72;
  const pedBotW = apronW * 0.84;

  const pedShape = new THREE.Shape();
  pedShape.moveTo(-pedBotW / 2, 0);
  pedShape.lineTo(pedBotW / 2, 0);
  pedShape.lineTo(pedTopW / 2, pedHeight);
  pedShape.lineTo(-pedTopW / 2, pedHeight);
  pedShape.closePath();

  const pedDepth = 0.22;
  const pedGeo = track(
    new THREE.ExtrudeGeometry(pedShape, {
      depth: pedDepth,
      bevelEnabled: false,
    })
  );

  for (const sx of [-1, 1]) {
    const ped = new THREE.Mesh(pedGeo, cabinetWoodMat);
    ped.rotation.y = Math.PI / 2;
    ped.position.set(sx * pedX - pedDepth / 2, -TABLE_HEIGHT + 0.02, 0);
    group.add(ped);

    for (const sz of [-1, 1]) {
      const footGeo = track(new THREE.CylinderGeometry(0.055, 0.068, 0.028, 16));
      const foot = new THREE.Mesh(footGeo, brushedNickelMat);
      foot.position.set(sx * pedX, -TABLE_HEIGHT + 0.014, sz * (pedBotW * 0.42));
      group.add(foot);
    }
  }

  const stretcherGeo = track(new THREE.BoxGeometry(pedX * 2, 0.13, 0.14));
  const stretcher = new THREE.Mesh(stretcherGeo, darkTrimMat);
  stretcher.position.set(0, -TABLE_HEIGHT + pedHeight * 0.42, 0);
  group.add(stretcher);

  const stretcherTrimGeo = track(new THREE.BoxGeometry(pedX * 2 - 0.1, 0.018, 0.148));
  const stretcherTrim = new THREE.Mesh(stretcherTrimGeo, brushedNickelMat);
  stretcherTrim.position.set(0, -TABLE_HEIGHT + pedHeight * 0.42, 0);
  group.add(stretcherTrim);

  // =========================================================================
  // 7. BILLIARD HALL FLOOR & SUSPENDED TOURNAMENT LIGHT CANOPY
  // =========================================================================
  const floorGeo = track(new THREE.PlaneGeometry(16, 16));
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: '#11161f',
      roughness: 0.85,
      metalness: 0.08,
    })
  );
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -TABLE_HEIGHT, 0);
  floor.receiveShadow = true;
  group.add(floor);

  const lightFixtureGroup = new THREE.Group();
  const fixtureGeo = track(new THREE.BoxGeometry(length * 0.78, 0.045, 0.38));
  const fixtureMat = track(
    new THREE.MeshStandardMaterial({
      color: '#181e28',
      roughness: 0.35,
      metalness: 0.72,
    })
  );
  const fixture = new THREE.Mesh(fixtureGeo, fixtureMat);
  fixture.position.set(0, 1.52, 0);
  lightFixtureGroup.add(fixture);

  const diffuserGeo = track(new THREE.PlaneGeometry(length * 0.74, 0.32));
  const diffuserMat = track(new THREE.MeshBasicMaterial({ color: '#fffcf5' }));
  const diffuser = new THREE.Mesh(diffuserGeo, diffuserMat);
  diffuser.rotation.x = Math.PI / 2;
  diffuser.position.set(0, 1.495, 0);
  lightFixtureGroup.add(diffuser);
  group.add(lightFixtureGroup);

  return {
    group,
    lightFixtureGroup,
    pocketClickMeshes,
    pocketHighlightRings,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
