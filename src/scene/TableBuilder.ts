import * as THREE from 'three';
import { BALL_DIAMETER, TABLE_HEIGHT } from '../physics/constants';
import { PocketId, TableGeometry } from '../physics/geometry';
import {
  createBrushedNickelTexture,
  createBrunswickPlaqueTexture,
  createBrunswickWoodTextures,
  createClothTextures,
  createPebbledLeatherTexture,
  createPocketNetTextures,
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
 * - Sleek low-profile ergonomic beveled mahogany rails & brushed-nickel castings
 * - True carved 6-hole slate bed with real 3D woven drop-pocket nets & pebbled-leather hoods
 * - Authentic K-55 beveled overhanging cushions matching physics segments 1:1
 * - Recessed rounded-corner cabinet apron & sculpted tapered pedestals so pocket nets hang visibly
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

  const leatherTextures = createPebbledLeatherTexture();
  track(leatherTextures.map);
  track(leatherTextures.bumpMap);

  const pocketNetTextures = createPocketNetTextures();
  track(pocketNetTextures.map);
  track(pocketNetTextures.alphaMap);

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
      map: clothTextures.map,
      color: '#bfe6fb',
      bumpMap: clothTextures.bumpMap,
      bumpScale: 0.001,
      roughness: 0.86,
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
      bumpScale: 0.0007,
      roughness: 0.22,
      metalness: 0.06,
    })
  );

  const cabinetWoodMat = track(
    new THREE.MeshStandardMaterial({
      map: woodTextures.map,
      color: '#8f6c5b',
      roughness: 0.38,
      metalness: 0.05,
    })
  );

  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0c0e12',
      roughness: 0.65,
      metalness: 0.12,
    })
  );

  // Authentic satin gunmetal / dark brushed pewter tournament castings (zero glaring white bevel!)
  const brushedNickelMat = track(
    new THREE.MeshStandardMaterial({
      map: nickelTex,
      color: '#636b78',
      roughness: 0.34,
      metalness: 0.78,
      envMapIntensity: 0.68,
    })
  );

  // Molded matte-black vertically fluted tournament pocket boot / throat
  const pocketLeatherMat = track(
    new THREE.MeshStandardMaterial({
      map: leatherTextures.map,
      bumpMap: leatherTextures.bumpMap,
      bumpScale: 0.0016,
      color: '#cfd6e2',
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );

  const pocketShadowCoreMat = track(
    new THREE.MeshStandardMaterial({
      color: '#050608',
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );

  const pocketNetMat = track(
    new THREE.MeshStandardMaterial({
      map: pocketNetTextures.map,
      alphaMap: pocketNetTextures.alphaMap,
      alphaTest: 0.4,
      color: '#cfd6e4',
      emissive: '#181c24',
      emissiveIntensity: 0.42,
      roughness: 0.82,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );

  const pocketCordMat = track(
    new THREE.MeshStandardMaterial({
      color: '#14171e',
      roughness: 0.84,
      metalness: 0.04,
    })
  );

  const diamondMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f2ede2',
      roughness: 0.18,
      metalness: 0.28,
      emissive: '#3a352a',
      emissiveIntensity: 0.12,
    })
  );

  const plaqueMat = track(
    new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.26,
      metalness: 0.68,
    })
  );

  const { length, width, halfL, halfW } = table;
  const cushionDepth = 0.048;
  const cushionHeight = BALL_DIAMETER * 0.675; // ~38.6 mm above slate
  const railWidth = 0.114; // Sleek ~4.5 inch tournament rail profile
  const railTopY = cushionHeight + 0.0055; // ~44.1 mm above slate
  const railThickness = 0.044;

  const railInnerX = halfL + cushionDepth;
  const railInnerZ = halfW + cushionDepth;
  const outerX = railInnerX + railWidth;
  const outerZ = railInnerZ + railWidth;
  const outerCornerR = 0.060; // Sleek Brunswick Gold Crown outer corner radius

  // Flush casting span along the rails (meets mahogany rails with zero seam!)
  const cornerCastingSpan = 0.205;
  const sideCastingHalfSpan = 0.105;

  // Helper to punch all 6 pocket holes cleanly through any horizontal table layer
  // (slate bed, shadow reveal, cabinet apron, trim molding) so NOTHING ever blocks a pocket well!
  const addPocketCutoutHoles = (shape: THREE.Shape, radiusScale: number) => {
    for (const pocket of table.pockets) {
      const holeR = pocket.dropRadius * radiusScale;
      const hole = new THREE.Path();
      // Rx(-90°) maps shape +Y -> world -Z
      hole.absarc(pocket.dropX, -pocket.dropZ, holeR, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
  };

  // =========================================================================
  // 1. TRUE CARVED 6-HOLE SLATE BED (64-segment smooth pocket cutouts)
  // =========================================================================
  const bedHalfL = halfL + 0.125;
  const bedHalfW = halfW + 0.125;
  const slateShape = new THREE.Shape();
  slateShape.moveTo(-bedHalfL, -bedHalfW);
  slateShape.lineTo(bedHalfL, -bedHalfW);
  slateShape.lineTo(bedHalfL, bedHalfW);
  slateShape.lineTo(-bedHalfL, bedHalfW);
  slateShape.closePath();
  addPocketCutoutHoles(slateShape, 1.01);

  const slateDepth = 0.028;
  const slateGeo = track(
    new THREE.ExtrudeGeometry(slateShape, {
      depth: slateDepth,
      bevelEnabled: false,
      curveSegments: 64,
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

  // Group 0 = top/bottom cloth cap, Group 1 = dark slate cut walls inside pocket holes (NEVER blue!)
  const slateMesh = new THREE.Mesh(slateGeo, [clothMat, darkTrimMat]);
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
  // 2. SEAMLESS ONE-PIECE MITERED K-55 CUSHIONS (Smooth 5-ring rounded cloth nose!)
  // =========================================================================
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

    // Project every profile offset ALONG the exact jaw miter vectors (fl->bl and fr->br)
    // so every pocket jaw strip is 100% COPLANAR (zero twisted quads or diagonal slits!)
    const shiftAlongJaw = (
      front: [number, number],
      back: [number, number],
      perpDist: number
    ): [number, number] => {
      const vx = back[0] - front[0];
      const vz = back[1] - front[1];
      const perpDepth = -(vx * inx + vz * inz);
      if (perpDepth > 1e-4) {
        const t = Math.min(0.88, perpDist / perpDepth);
        return [front[0] + vx * t, front[1] + vz * t];
      }
      return [front[0] - inx * perpDist, front[1] - inz * perpDist];
    };

    // 5-level rounded K-55 cushion nose profile: [heightY, setbackFromNoseM]
    const profileLevels: ReadonlyArray<[number, number]> = [
      [0, 0.0115], // Lower K-55 shadow undercut
      [noseY - 0.0032, 0.0016], // Lower rounded nose roll
      [noseY, 0.0], // Exact physics contact apex
      [noseY + 0.0024, 0.0015], // Upper rounded nose roll
      [topY, 0.0082], // Upper cloth bevel meeting flat top lip
    ];

    const leftFrontPts: Array<[number, number, number]> = [];
    const rightFrontPts: Array<[number, number, number]> = [];
    const rightBackPts: Array<[number, number, number]> = [];
    const leftBackPts: Array<[number, number, number]> = [];

    for (const [py, setback] of profileLevels) {
      const lF = shiftAlongJaw(fl, bl, setback);
      const rF = shiftAlongJaw(fr, br, setback);
      leftFrontPts.push([lF[0], py, lF[1]]);
      rightFrontPts.push([rF[0], py, rF[1]]);
      rightBackPts.push([br[0], py, br[1]]);
      leftBackPts.push([bl[0], py, bl[1]]);
    }

    const cross2D =
      (fr[0] - fl[0]) * (bl[1] - fl[1]) - (fr[1] - fl[1]) * (bl[0] - fl[0]);
    const flip = cross2D < 0;

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const addVertex = (p: [number, number, number]): number => {
      const idx = positions.length / 3;
      positions.push(p[0], p[1], p[2]);
      uvs.push(p[0] + p[1] * 0.35, p[2] + p[1] * 0.35);
      return idx;
    };

    const emitQuadIndices = (a: number, b: number, c: number, d: number) => {
      if (flip) {
        indices.push(a, d, c, a, c, b);
      } else {
        indices.push(a, b, c, a, c, d);
      }
    };

    // Smooth-shaded vertical profile strip (shares vertices across the 5 profile levels
    // so the K-55 cloth nose rolls smoothly under overhead lighting!)
    const addSmoothProfileStrip = (
      colA: ReadonlyArray<[number, number, number]>,
      colB: ReadonlyArray<[number, number, number]>
    ) => {
      const rowIdx: Array<[number, number]> = [];
      for (let k = 0; k < profileLevels.length; k++) {
        rowIdx.push([addVertex(colA[k]), addVertex(colB[k])]);
      }
      for (let k = 0; k < profileLevels.length - 1; k++) {
        emitQuadIndices(
          rowIdx[k][0],
          rowIdx[k + 1][0],
          rowIdx[k + 1][1],
          rowIdx[k][1]
        );
      }
    };

    const addFlatQuad = (
      pa: [number, number, number],
      pb: [number, number, number],
      pc: [number, number, number],
      pd: [number, number, number]
    ) => {
      emitQuadIndices(addVertex(pa), addVertex(pb), addVertex(pc), addVertex(pd));
    };

    // 1. Smooth front K-55 cushion nose
    addSmoothProfileStrip(leftFrontPts, rightFrontPts);
    // 2. Smooth left mitered pocket jaw
    addSmoothProfileStrip(leftBackPts, leftFrontPts);
    // 3. Smooth right mitered pocket jaw
    addSmoothProfileStrip(rightFrontPts, rightBackPts);
    // 4. Flat top cloth cap
    const topIdx = profileLevels.length - 1;
    addFlatQuad(
      leftFrontPts[topIdx],
      leftBackPts[topIdx],
      rightBackPts[topIdx],
      rightFrontPts[topIdx]
    );
    // 5. Back vertical face (tucked against mahogany rail)
    addFlatQuad(
      rightBackPts[0],
      rightBackPts[topIdx],
      leftBackPts[topIdx],
      leftBackPts[0]
    );

    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, cushionClothMat);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  void jawFacingMat;

  // 4 Long-Rail Monolithic Cushions (flush from corner casting lip to side casting lip)
  addMonolithicCushion(
    [-halfL + dC, -halfW],
    [-halfS, -halfW],
    [-sChord, -railInnerZ],
    [-pAx, -railInnerZ],
    [0, 1]
  );
  addMonolithicCushion(
    [halfS, -halfW],
    [halfL - dC, -halfW],
    [pAx, -railInnerZ],
    [sChord, -railInnerZ],
    [0, 1]
  );
  addMonolithicCushion(
    [-halfS, halfW],
    [-halfL + dC, halfW],
    [-pAx, railInnerZ],
    [-sChord, railInnerZ],
    [0, -1]
  );
  addMonolithicCushion(
    [halfL - dC, halfW],
    [halfS, halfW],
    [sChord, railInnerZ],
    [pAx, railInnerZ],
    [0, -1]
  );

  // 2 Short-Rail Monolithic Cushions (Head Rail -X & Foot Rail +X)
  addMonolithicCushion(
    [-halfL, halfW - dC],
    [-halfL, -halfW + dC],
    [-railInnerX, -pBy],
    [-railInnerX, pBy],
    [1, 0]
  );
  addMonolithicCushion(
    [halfL, -halfW + dC],
    [halfL, halfW - dC],
    [railInnerX, pBy],
    [railInnerX, -pBy],
    [-1, 0]
  );

  // =========================================================================
  // 3. GLOSSY MAHOGANY TOP RAILS (100% collinear & flush with castings!)
  // =========================================================================
  const railBevel = 0.0022; // Crisp 2.2 mm precision tournament chamfer
  const railExtrudeDepth = railThickness - railBevel * 2;
  const railBaseY = railTopY - railThickness + railBevel;

  const addMahoganyRail = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    isHorizontal: boolean
  ) => {
    // Subtract railBevel * 2 from BOTH length and width so bevelSize expands to exact [x1..x2]
    const len = (isHorizontal ? Math.abs(x2 - x1) : Math.abs(z2 - z1)) - railBevel * 2;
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
        bevelSegments: 3,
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

  addMahoganyRail(-longStart, -longRailCenterZ, -sideCastingHalfSpan, -longRailCenterZ, true);
  addMahoganyRail(sideCastingHalfSpan, -longRailCenterZ, longStart, -longRailCenterZ, true);
  addMahoganyRail(-longStart, longRailCenterZ, -sideCastingHalfSpan, longRailCenterZ, true);
  addMahoganyRail(sideCastingHalfSpan, longRailCenterZ, longStart, longRailCenterZ, true);

  addMahoganyRail(-shortRailCenterX, -shortStart, -shortRailCenterX, shortStart, false);
  addMahoganyRail(shortRailCenterX, -shortStart, shortRailCenterX, shortStart, false);

  // =========================================================================
  // 4. INLAID MOTHER-OF-PEARL RAIL SIGHTS & BRUNSWICK GOLD CROWN NAMEPLATE
  // =========================================================================
  const diamondOuterGeo = track(new THREE.BoxGeometry(0.0135, 0.0011, 0.0135));
  const diamondInnerGeo = track(new THREE.BoxGeometry(0.0098, 0.0015, 0.0098));
  const addDiamondSight = (x: number, z: number) => {
    const border = new THREE.Mesh(diamondOuterGeo, darkTrimMat);
    border.rotation.y = Math.PI / 4;
    border.position.set(x, railTopY + 0.0004, z);
    group.add(border);

    const inlay = new THREE.Mesh(diamondInnerGeo, diamondMat);
    inlay.rotation.y = Math.PI / 4;
    inlay.position.set(x, railTopY + 0.0007, z);
    group.add(inlay);
  };

  for (const sz of [-1, 1]) {
    for (const frac of [-3 / 8, -2 / 8, -1 / 8, 1 / 8, 2 / 8, 3 / 8]) {
      addDiamondSight(frac * length, sz * (railInnerZ + railWidth * 0.45));
    }
  }
  for (const sx of [-1, 1]) {
    for (const frac of [-1 / 4, 0, 1 / 4]) {
      addDiamondSight(sx * (railInnerX + railWidth * 0.45), frac * width);
    }
  }

  const plaqueGeo = track(new THREE.BoxGeometry(0.030, 0.0016, 0.136));
  const headPlaque = new THREE.Mesh(plaqueGeo, plaqueMat);
  headPlaque.position.set(-railInnerX - railWidth * 0.72, railTopY + 0.0007, 0);
  group.add(headPlaque);

  const apronInset = 0.022;
  const apronPlaqueGeo = track(new THREE.BoxGeometry(0.004, 0.036, 0.165));
  const footApronPlaque = new THREE.Mesh(apronPlaqueGeo, plaqueMat);
  footApronPlaque.position.set(outerX - apronInset + 0.004, -0.085, 0);
  group.add(footApronPlaque);

  // =========================================================================
  // 5. EXACT FLUSH GUNMETAL CASTINGS + MOLDED FLUTED POCKET BOOTS & WOVEN NETS
  // =========================================================================
  // Offset concave pocket cutout radius by +railBevel so bevelSize shrinks it back to exact cHoleR/sHoleR,
  // and keep straight inner edges strictly at railInner + railBevel (0.00 mm step against mahogany rails!)
  const cShapeR = cHoleR + railBevel;
  const cDeltaShape = cDelta + railBevel;
  const cChordShape = Math.sqrt(
    Math.max(0.0001, cShapeR * cShapeR - cDeltaShape * cDeltaShape)
  );
  const pAxShape = cx - cChordShape;
  const pAyShape = railInnerZ + railBevel;
  const pBxShape = railInnerX + railBevel;
  const pByShape = cy - cChordShape;
  const angleAShape = Math.atan2(pAyShape - cy, pAxShape - cx);
  const angleBShape = Math.atan2(pByShape - cy, pBxShape - cx);

  const cornerCastingShape = new THREE.Shape();
  cornerCastingShape.moveTo(outerX - cornerCastingSpan + railBevel, railInnerZ + railBevel);
  cornerCastingShape.lineTo(pAxShape, pAyShape);
  cornerCastingShape.absarc(cx, cy, cShapeR, angleAShape, angleBShape, true);
  cornerCastingShape.lineTo(railInnerX + railBevel, outerZ - cornerCastingSpan + railBevel);
  cornerCastingShape.lineTo(outerX - railBevel, outerZ - cornerCastingSpan + railBevel);
  cornerCastingShape.lineTo(outerX - railBevel, outerZ - outerCornerR);
  cornerCastingShape.absarc(
    outerX - outerCornerR,
    outerZ - outerCornerR,
    outerCornerR - railBevel,
    0,
    Math.PI / 2,
    false
  );
  cornerCastingShape.lineTo(outerX - cornerCastingSpan + railBevel, outerZ - railBevel);
  cornerCastingShape.closePath();

  const cornerCastingGeo = track(
    new THREE.ExtrudeGeometry(cornerCastingShape, {
      depth: railExtrudeDepth,
      bevelEnabled: true,
      bevelThickness: railBevel,
      bevelSize: railBevel,
      bevelSegments: 3,
      curveSegments: 48,
    })
  );

  const sShapeR = sHoleR + railBevel;
  const sDeltaShape = sDelta + railBevel;
  const sChordShape = Math.sqrt(
    Math.max(0.0001, sShapeR * sShapeR - sDeltaShape * sDeltaShape)
  );
  const angleSLShape = Math.atan2(sDeltaShape, -sChordShape);
  const angleSRShape = Math.atan2(sDeltaShape, sChordShape);

  const sideCastingShape = new THREE.Shape();
  sideCastingShape.moveTo(-sideCastingHalfSpan + railBevel, railInnerZ + railBevel);
  sideCastingShape.lineTo(-sChordShape, railInnerZ + railBevel);
  sideCastingShape.absarc(0, sy, sShapeR, angleSLShape, angleSRShape, true);
  sideCastingShape.lineTo(sideCastingHalfSpan - railBevel, railInnerZ + railBevel);
  sideCastingShape.lineTo(sideCastingHalfSpan - railBevel, outerZ - railBevel);
  sideCastingShape.lineTo(-sideCastingHalfSpan + railBevel, outerZ - railBevel);
  sideCastingShape.closePath();

  const sideCastingGeo = track(
    new THREE.ExtrudeGeometry(sideCastingShape, {
      depth: railExtrudeDepth,
      bevelEnabled: true,
      bevelThickness: railBevel,
      bevelSize: railBevel,
      bevelSegments: 3,
      curveSegments: 48,
    })
  );

  // Exact angular span between left and right cushion backs on the pocket drop circle
  const cornerExactArc = 2 * Math.atan2(cChord + cDelta, cDelta - cChord);
  const sideExactArc = 2 * Math.atan2(sChord, sDelta);

  for (const pocket of table.pockets) {
    const holeR = pocket.dropRadius * 1.01;
    const ox = pocket.isCorner ? Math.sign(pocket.dropX) : 0;
    const oz = Math.sign(pocket.dropZ);
    const outTheta = Math.atan2(ox, oz);
    const exactArc = pocket.isCorner ? cornerExactArc : sideExactArc;

    // 5a. Delicate 3 mm rounded Simonis cloth roll over the front slate pocket shelf edge
    const frontArc = Math.max(0.08, Math.PI * 2 - exactArc);
    const frontStart = outTheta + exactArc / 2;
    const clothLipProfile = [
      new THREE.Vector2(holeR + 0.0024, 0.00012),
      new THREE.Vector2(holeR + 0.0008, -0.0004),
      new THREE.Vector2(holeR - 0.0001, -0.0018),
      new THREE.Vector2(holeR - 0.0003, -0.0034),
    ];
    const clothLipGeo = track(
      new THREE.LatheGeometry(clothLipProfile, 36, frontStart, frontArc)
    );
    const clothLipMesh = new THREE.Mesh(clothLipGeo, cushionClothMat);
    clothLipMesh.position.set(pocket.dropX, 0, pocket.dropZ);
    group.add(clothLipMesh);

    // 5b. Thick-walled (3.2 mm) molded matte-black vertically fluted upper pocket liner
    // Sits flush inside the casting cutout from cushion jaw to cushion jaw (ZERO protrusion!)
    const upperBootProfile = [
      new THREE.Vector2(holeR - 0.0002, -0.006),
      new THREE.Vector2(holeR - 0.0002, railTopY - 0.0014),
      new THREE.Vector2(holeR - 0.001, railTopY - 0.0004),
      new THREE.Vector2(holeR - 0.0024, railTopY - 0.0004),
      new THREE.Vector2(holeR - 0.0032, railTopY - 0.0016),
      new THREE.Vector2(holeR - 0.0032, -0.006),
    ];
    const upperBootGeo = track(
      new THREE.LatheGeometry(upperBootProfile, 48, outTheta - exactArc / 2, exactArc)
    );
    const upperBootMesh = new THREE.Mesh(upperBootGeo, pocketLeatherMat);
    upperBootMesh.position.set(pocket.dropX, 0, pocket.dropZ);
    group.add(upperBootMesh);

    // 5c. Full 360° molded fluted rubber/leather throat lining the slate cutout (-3 mm down to -34 mm)
    const throatProfile = [
      new THREE.Vector2(holeR - 0.0003, -0.0032),
      new THREE.Vector2(holeR - 0.0031, -0.0065),
      new THREE.Vector2(holeR * 0.95, -0.022),
      new THREE.Vector2(holeR * 0.92, -0.034),
    ];
    const throatGeo = track(new THREE.LatheGeometry(throatProfile, 48));
    const throatMesh = new THREE.Mesh(throatGeo, pocketLeatherMat);
    throatMesh.position.set(pocket.dropX, 0, pocket.dropZ);
    group.add(throatMesh);

    // 5d. Lower sculpted 3D braided diamond-cord drop-pocket basket (-33 mm down to -215 mm)
    const netProfile = [
      new THREE.Vector2(holeR * 0.92, -0.033),
      new THREE.Vector2(holeR * 0.88, -0.088),
      new THREE.Vector2(holeR * 0.82, -0.152),
      new THREE.Vector2(holeR * 0.67, -0.198),
      new THREE.Vector2(holeR * 0.36, -0.215),
    ];
    const netGeo = track(new THREE.LatheGeometry(netProfile, 36));
    const netMesh = new THREE.Mesh(netGeo, pocketNetMat);
    netMesh.position.set(pocket.dropX, 0, pocket.dropZ);
    group.add(netMesh);

    // Deep pitch-dark inner shadow core recessed 3.5 mm inside the braided net so looking down
    // into the pocket gives rich 3D cord relief fading into shadow (NEVER transparent floor/cloth!)
    const shadowCoreProfile = [
      new THREE.Vector2(holeR * 0.885, -0.035),
      new THREE.Vector2(holeR * 0.84, -0.092),
      new THREE.Vector2(holeR * 0.78, -0.155),
      new THREE.Vector2(holeR * 0.63, -0.196),
      new THREE.Vector2(0.0, -0.212),
    ];
    const shadowCoreGeo = track(new THREE.LatheGeometry(shadowCoreProfile, 28));
    const shadowCoreMesh = new THREE.Mesh(shadowCoreGeo, pocketShadowCoreMat);
    shadowCoreMesh.position.set(pocket.dropX, 0, pocket.dropZ);
    group.add(shadowCoreMesh);

    // Stitched leather collar & braided cord rings around the drop-pocket net basket
    for (const [ry, rr, tubeR] of [
      [-0.034, holeR * 0.922, 0.0028],
      [-0.112, holeR * 0.855, 0.0020],
      [-0.188, holeR * 0.71, 0.0026],
    ] as const) {
      const cordRingGeo = track(new THREE.TorusGeometry(rr, tubeR, 8, 32));
      const cordRing = new THREE.Mesh(cordRingGeo, pocketCordMat);
      cordRing.rotation.x = Math.PI / 2;
      cordRing.position.set(pocket.dropX, ry, pocket.dropZ);
      group.add(cordRing);
    }

    // Pebbled-leather drop-pocket bottom cup closing the lower basket
    const cupGeo = track(
      new THREE.SphereGeometry(
        holeR * 0.70,
        24,
        10,
        0,
        Math.PI * 2,
        Math.PI * 0.55,
        Math.PI * 0.45
      )
    );
    const cupMesh = new THREE.Mesh(cupGeo, pocketLeatherMat);
    cupMesh.position.set(pocket.dropX, -0.182, pocket.dropZ);
    group.add(cupMesh);

    // Mount the exact flush satin-gunmetal casting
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

    // Delicate hairline target indicator ring recessed deep inside the active target pocket
    const ringGeo = track(new THREE.RingGeometry(holeR * 0.87, holeR * 0.93, 48));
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
    ringMesh.position.set(pocket.dropX, -0.014, pocket.dropZ);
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

  brushedNickelMat.side = THREE.DoubleSide;

  // =========================================================================
  // 6. SLEEK ROUNDED CABINET APRON WITH CARVED POCKET WELL CUTOUTS & PEDESTALS
  // =========================================================================
  const makeRoundedRectWithPocketHoles = (
    halfX: number,
    halfY: number,
    r: number
  ): THREE.Shape => {
    const s = new THREE.Shape();
    s.moveTo(-halfX + r, -halfY);
    s.lineTo(halfX - r, -halfY);
    s.absarc(halfX - r, -halfY + r, r, -Math.PI / 2, 0, false);
    s.lineTo(halfX, halfY - r);
    s.absarc(halfX - r, halfY - r, r, 0, Math.PI / 2, false);
    s.lineTo(-halfX + r, halfY);
    s.absarc(-halfX + r, halfY - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(-halfX, -halfY + r);
    s.absarc(-halfX + r, -halfY + r, r, Math.PI, (3 * Math.PI) / 2, false);
    s.closePath();
    // Punch all 6 pocket wells cleanly through the under-table cabinet layers!
    addPocketCutoutHoles(s, 1.06);
    return s;
  };

  const apronHalfL = outerX - apronInset;
  const apronHalfW = outerZ - apronInset;
  const apronH = 0.115;
  const apronCornerR = 0.048;

  const apronGeo = track(
    new THREE.ExtrudeGeometry(
      makeRoundedRectWithPocketHoles(apronHalfL, apronHalfW, apronCornerR),
      {
        depth: apronH,
        bevelEnabled: false,
        curveSegments: 36,
      }
    )
  );
  const apronMesh = new THREE.Mesh(apronGeo, [darkTrimMat, cabinetWoodMat]);
  apronMesh.rotation.x = -Math.PI / 2;
  apronMesh.position.set(0, -0.028 - apronH, 0);
  group.add(apronMesh);

  const trimBandGeo = track(
    new THREE.ExtrudeGeometry(
      makeRoundedRectWithPocketHoles(apronHalfL + 0.004, apronHalfW + 0.004, apronCornerR + 0.003),
      {
        depth: 0.012,
        bevelEnabled: false,
        curveSegments: 36,
      }
    )
  );
  const trimBand = new THREE.Mesh(trimBandGeo, brushedNickelMat);
  trimBand.rotation.x = -Math.PI / 2;
  trimBand.position.set(0, -0.028 - apronH + 0.012, 0);
  group.add(trimBand);

  const shadowRevealGeo = track(
    new THREE.ExtrudeGeometry(
      makeRoundedRectWithPocketHoles(apronHalfL + 0.003, apronHalfW + 0.003, apronCornerR + 0.002),
      {
        depth: 0.012,
        bevelEnabled: false,
        curveSegments: 36,
      }
    )
  );
  const shadowReveal = new THREE.Mesh(shadowRevealGeo, darkTrimMat);
  shadowReveal.rotation.x = -Math.PI / 2;
  shadowReveal.position.set(0, -0.034, 0);
  group.add(shadowReveal);

  // Sculpted Dual Tapered Brunswick Gold Crown Pedestal Legs + Twin Slim Stretchers
  const pedHeight = TABLE_HEIGHT - 0.028 - apronH;
  const pedX = halfL * 0.60;
  const pedTopW = apronHalfW * 2 * 0.72;
  const pedBotW = apronHalfW * 2 * 0.80;

  const pedShape = new THREE.Shape();
  pedShape.moveTo(-pedBotW / 2, 0);
  pedShape.lineTo(pedBotW / 2, 0);
  pedShape.lineTo(pedTopW / 2, pedHeight);
  pedShape.lineTo(-pedTopW / 2, pedHeight);
  pedShape.closePath();

  const pedDepth = 0.16;
  const pedGeo = track(
    new THREE.ExtrudeGeometry(pedShape, {
      depth: pedDepth,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    })
  );

  for (const sx of [-1, 1]) {
    const ped = new THREE.Mesh(pedGeo, cabinetWoodMat);
    ped.rotation.y = Math.PI / 2;
    ped.position.set(sx * pedX - pedDepth / 2, -TABLE_HEIGHT + 0.022, 0);
    group.add(ped);

    for (const sz of [-1, 1]) {
      const footGeo = track(new THREE.CylinderGeometry(0.044, 0.056, 0.024, 20));
      const foot = new THREE.Mesh(footGeo, brushedNickelMat);
      foot.position.set(sx * pedX, -TABLE_HEIGHT + 0.012, sz * (pedBotW * 0.42));
      group.add(foot);
    }
  }

  const stretcherGeo = track(new THREE.BoxGeometry(pedX * 2, 0.085, 0.11));
  const stretcher = new THREE.Mesh(stretcherGeo, darkTrimMat);
  stretcher.position.set(0, -TABLE_HEIGHT + pedHeight * 0.44, 0);
  group.add(stretcher);

  const stretcherTrimGeo = track(new THREE.BoxGeometry(pedX * 2 - 0.08, 0.014, 0.118));
  const stretcherTrim = new THREE.Mesh(stretcherTrimGeo, brushedNickelMat);
  stretcherTrim.position.set(0, -TABLE_HEIGHT + pedHeight * 0.44, 0);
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
