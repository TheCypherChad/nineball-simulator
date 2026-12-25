import * as THREE from 'three';
import { BALL_DIAMETER, TABLE_HEIGHT } from '../physics/constants';
import { PocketId, TableGeometry } from '../physics/geometry';
import { createClothTexture, createWoodTexture } from './textures';

export interface BuiltTable3D {
  group: THREE.Group;
  lightFixtureGroup: THREE.Group;
  pocketClickMeshes: Array<{ pocketId: PocketId; mesh: THREE.Mesh }>;
  pocketHighlightRings: Map<PocketId, THREE.Mesh>;
  dispose: () => void;
}

/**
 * Constructs a true-to-scale (SI meters) 3D 7ft or 9ft pool table whose visual
 * cushions, angled jaws, and pocket wells match TableGeometry 1:1.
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

  const clothTex = track(createClothTexture());
  const woodTex = track(createWoodTexture());

  const clothMat = track(
    new THREE.MeshStandardMaterial({
      map: clothTex,
      roughness: 0.86,
      metalness: 0.02,
    })
  );

  const cushionClothMat = track(
    new THREE.MeshStandardMaterial({
      color: '#11587c',
      roughness: 0.82,
      metalness: 0.02,
    })
  );

  const jawFacingMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0e4766',
      roughness: 0.8,
      metalness: 0.04,
    })
  );

  const woodMat = track(
    new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.36,
      metalness: 0.08,
    })
  );

  const cabinetMat = track(
    new THREE.MeshStandardMaterial({
      color: '#171311',
      roughness: 0.55,
      metalness: 0.12,
    })
  );

  const metalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#2d333d',
      roughness: 0.32,
      metalness: 0.72,
    })
  );

  const diamondMat = track(
    new THREE.MeshStandardMaterial({
      color: '#e8e2d5',
      roughness: 0.25,
      metalness: 0.2,
      emissive: '#3b362d',
      emissiveIntensity: 0.15,
    })
  );

  const pocketWellMat = track(
    new THREE.MeshStandardMaterial({
      color: '#05070a',
      roughness: 0.95,
      metalness: 0.0,
    })
  );

  const { length, width, halfL, halfW } = table;
  const railWidth = 0.125; // Authentic ~5 inch wooden top rail
  const cushionHeight = BALL_DIAMETER * 0.67; // ~38.3 mm above slate
  const cushionThickness = 0.046;
  const railTopY = cushionHeight + 0.008;

  // 1. Playing surface slate bed (extended slightly under cushions/pockets)
  const bedGeo = track(new THREE.BoxGeometry(length + 0.08, 0.04, width + 0.08));
  const bedMesh = new THREE.Mesh(bedGeo, clothMat);
  bedMesh.position.set(0, -0.02, 0);
  bedMesh.receiveShadow = true;
  group.add(bedMesh);

  // Subtle cloth markings: head string line (-L/4), foot spot (+L/4, 0), center spot (0, 0)
  const lineMat = track(
    new THREE.MeshBasicMaterial({
      color: '#93c5fd',
      transparent: true,
      opacity: 0.22,
    })
  );
  const headStringGeo = track(new THREE.PlaneGeometry(0.0025, width - 0.04));
  const headString = new THREE.Mesh(headStringGeo, lineMat);
  headString.rotation.x = -Math.PI / 2;
  headString.position.set(-halfL * 0.5, 0.0005, 0);
  group.add(headString);

  const spotGeo = track(new THREE.CircleGeometry(0.007, 24));
  const footSpotMat = track(
    new THREE.MeshBasicMaterial({ color: '#0b1120', transparent: true, opacity: 0.65 })
  );
  const footSpot = new THREE.Mesh(spotGeo, footSpotMat);
  footSpot.rotation.x = -Math.PI / 2;
  footSpot.position.set(halfL * 0.5, 0.0006, 0);
  group.add(footSpot);

  const centerSpot = new THREE.Mesh(spotGeo, lineMat);
  centerSpot.rotation.x = -Math.PI / 2;
  centerSpot.position.set(0, 0.0006, 0);
  group.add(centerSpot);

  // 2. Build 3D Cushions & Jaws directly from exact physics CushionSegments
  for (const seg of table.segments) {
    const dx = seg.bx - seg.ax;
    const dz = seg.bz - seg.az;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 1e-4) continue;

    // Outward normal away from table center
    let nx = -dz / segLen;
    let nz = dx / segLen;
    const midX = (seg.ax + seg.bx) * 0.5;
    const midZ = (seg.az + seg.bz) * 0.5;
    // Ensure normal points OUTWARD from table center (away from origin)
    if (midX * nx + midZ * nz < 0) {
      nx = -nx;
      nz = -nz;
    }

    const depth = seg.isJaw ? 0.018 : cushionThickness;
    const h = seg.isJaw ? cushionHeight * 0.96 : cushionHeight;
    const cGeo = track(new THREE.BoxGeometry(segLen, h, depth));
    const cMesh = new THREE.Mesh(cGeo, seg.isJaw ? jawFacingMat : cushionClothMat);

    const angle = Math.atan2(dz, dx);
    cMesh.rotation.y = -angle;
    cMesh.position.set(
      midX + nx * (depth * 0.5),
      h * 0.5,
      midZ + nz * (depth * 0.5)
    );
    cMesh.castShadow = true;
    cMesh.receiveShadow = true;
    group.add(cMesh);
  }

  // 3. Outer Wooden Top Rails (leaving pocket openings clear!)
  const dC = table.cornerMouth / Math.SQRT2;
  const halfS = table.sideMouth / 2;
  const railH = railTopY + 0.04;
  const railY = railTopY - railH / 2;

  const addWoodRail = (x1: number, z1: number, x2: number, z2: number, thick: number) => {
    const rx = Math.abs(x2 - x1);
    const rz = Math.abs(z2 - z1);
    const w = rx > rz ? rx : thick;
    const d = rz > rx ? rz : thick;
    const geo = track(new THREE.BoxGeometry(w, railH, d));
    const mesh = new THREE.Mesh(geo, woodMat);
    mesh.position.set((x1 + x2) * 0.5, railY, (z1 + z2) * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // Top wooden rails (-Z)
  const outerZ = halfW + cushionThickness + railWidth / 2;
  const outerX = halfL + cushionThickness + railWidth / 2;
  addWoodRail(-halfL + dC * 0.65, -outerZ, -halfS - 0.01, -outerZ, railWidth);
  addWoodRail(halfS + 0.01, -outerZ, halfL - dC * 0.65, -outerZ, railWidth);
  // Bottom wooden rails (+Z)
  addWoodRail(-halfL + dC * 0.65, outerZ, -halfS - 0.01, outerZ, railWidth);
  addWoodRail(halfS + 0.01, outerZ, halfL - dC * 0.65, outerZ, railWidth);
  // Left & Right wooden rails (-X, +X)
  addWoodRail(-outerX, -halfW + dC * 0.65, -outerX, halfW - dC * 0.65, railWidth);
  addWoodRail(outerX, -halfW + dC * 0.65, outerX, halfW - dC * 0.65, railWidth);

  // 4. Authentic Aiming Diamonds (18 inlaid diamonds along top rails)
  const diamondGeo = track(new THREE.BoxGeometry(0.013, 0.002, 0.013));
  const addDiamond = (x: number, z: number) => {
    const dMesh = new THREE.Mesh(diamondGeo, diamondMat);
    dMesh.rotation.y = Math.PI / 4;
    dMesh.position.set(x, railTopY + 0.001, z);
    group.add(dMesh);
  };

  // Long rails: 3 diamonds per half (1/8, 2/8, 3/8 from center on each side)
  for (const sz of [-1, 1]) {
    for (const frac of [-3 / 8, -2 / 8, -1 / 8, 1 / 8, 2 / 8, 3 / 8]) {
      addDiamond(frac * length, sz * (halfW + cushionThickness + railWidth * 0.42));
    }
  }
  // Short rails: 3 diamonds (at -1/4, 0, +1/4 of width)
  for (const sx of [-1, 1]) {
    for (const frac of [-1 / 4, 0, 1 / 4]) {
      addDiamond(sx * (halfL + cushionThickness + railWidth * 0.42), frac * width);
    }
  }

  // 5. 6 Pockets: Deep recessed wells, solid 3D outer rail castings (no floating rings!), clickable targets
  for (const pocket of table.pockets) {
    const wellRadius = pocket.dropRadius * 1.02;

    // Deep dark pocket cup below the slate bed
    const wellGeo = track(
      new THREE.CylinderGeometry(wellRadius, wellRadius * 0.85, 0.14, 28)
    );
    const wellMesh = new THREE.Mesh(wellGeo, pocketWellMat);
    wellMesh.position.set(pocket.dropX, -0.072, pocket.dropZ);
    group.add(wellMesh);

    // Flush dark pocket hole cutout directly on the slate bed (y = 0.0007)
    const mouthDiscGeo = track(new THREE.CircleGeometry(wellRadius * 0.96, 28));
    const mouthDisc = new THREE.Mesh(mouthDiscGeo, pocketWellMat);
    mouthDisc.rotation.x = -Math.PI / 2;
    mouthDisc.position.set(pocket.dropX, 0.0007, pocket.dropZ);
    group.add(mouthDisc);

    // Solid 3D curved outer pocket casting wrapping ONLY the outer rim flush with the wooden rails
    const ox = pocket.isCorner ? Math.sign(pocket.dropX) : 0;
    const oz = Math.sign(pocket.dropZ);
    const shapeAngle = Math.atan2(-oz, ox); // Maps world (ox, oz) into XY shape rotated by Rx(-90°)
    const arcHalf = pocket.isCorner ? Math.PI * 0.56 : Math.PI * 0.48;
    const innerR = wellRadius * 0.96;
    const outerR = wellRadius + (pocket.isCorner ? 0.062 : 0.052);

    const castingShape = new THREE.Shape();
    castingShape.absarc(0, 0, outerR, shapeAngle - arcHalf, shapeAngle + arcHalf, false);
    castingShape.absarc(0, 0, innerR, shapeAngle + arcHalf, shapeAngle - arcHalf, true);
    castingShape.closePath();

    const castingGeo = track(
      new THREE.ExtrudeGeometry(castingShape, {
        depth: railH,
        bevelEnabled: true,
        bevelThickness: 0.003,
        bevelSize: 0.003,
        bevelSegments: 2,
        curveSegments: 20,
      })
    );
    const castingMesh = new THREE.Mesh(castingGeo, metalMat);
    castingMesh.rotation.x = -Math.PI / 2;
    castingMesh.position.set(pocket.dropX, railTopY - railH, pocket.dropZ);
    castingMesh.castShadow = true;
    castingMesh.receiveShadow = true;
    group.add(castingMesh);

    // Subtle target pocket indicator ring flush inside pocket mouth (only visible on active target pocket)
    const ringGeo = track(
      new THREE.RingGeometry(wellRadius * 0.68, wellRadius * 0.9, 32)
    );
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
    ringMesh.position.set(pocket.dropX, 0.0018, pocket.dropZ);
    group.add(ringMesh);
    pocketHighlightRings.set(pocket.id, ringMesh);

    // Clickable invisible cylinder for easy pocket selection on MacBook & Smartphone
    const hitGeo = track(
      new THREE.CylinderGeometry(wellRadius * 1.5, wellRadius * 1.5, 0.06, 16)
    );
    const hitMat = track(new THREE.MeshBasicMaterial({ visible: false }));
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(pocket.dropX, 0.015, pocket.dropZ);
    hitMesh.userData = { pocketId: pocket.id };
    group.add(hitMesh);
    pocketClickMeshes.push({ pocketId: pocket.id, mesh: hitMesh });
  }

  // 6. Table Cabinet Apron & 4 Sturdy Legs down to Floor (-TABLE_HEIGHT)
  const totalOuterL = length + (cushionThickness + railWidth) * 2;
  const totalOuterW = width + (cushionThickness + railWidth) * 2;
  const apronHeight = 0.24;
  const apronGeo = track(
    new THREE.BoxGeometry(totalOuterL - 0.08, apronHeight, totalOuterW - 0.08)
  );
  const apronMesh = new THREE.Mesh(apronGeo, cabinetMat);
  apronMesh.position.set(0, -0.04 - apronHeight / 2, 0);
  apronMesh.castShadow = true;
  group.add(apronMesh);

  const legHeight = TABLE_HEIGHT - 0.04 - apronHeight;
  const legGeo = track(new THREE.BoxGeometry(0.11, legHeight, 0.11));
  const legOffsetX = totalOuterL * 0.5 - 0.22;
  const legOffsetZ = totalOuterW * 0.5 - 0.2;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, cabinetMat);
      leg.position.set(sx * legOffsetX, -TABLE_HEIGHT + legHeight / 2, sz * legOffsetZ);
      group.add(leg);
    }
  }

  // 7. Subtle Pool Hall Floor Plane & Overhead Light Bar for authentic spatial framing
  const floorGeo = track(new THREE.PlaneGeometry(14, 14));
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0c1118',
      roughness: 0.92,
      metalness: 0.05,
    })
  );
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -TABLE_HEIGHT, 0);
  floor.receiveShadow = true;
  group.add(floor);

  // Subtle glowing overhead tournament light panel above the table (hidden in Top-Down view)
  const lightFixtureGroup = new THREE.Group();
  const fixtureGeo = track(new THREE.BoxGeometry(length * 0.72, 0.04, 0.34));
  const fixtureMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.4,
      metalness: 0.6,
    })
  );
  const fixture = new THREE.Mesh(fixtureGeo, fixtureMat);
  fixture.position.set(0, 1.48, 0);
  lightFixtureGroup.add(fixture);

  const diffuserGeo = track(new THREE.PlaneGeometry(length * 0.68, 0.28));
  const diffuserMat = track(
    new THREE.MeshBasicMaterial({ color: '#f8fafc' })
  );
  const diffuser = new THREE.Mesh(diffuserGeo, diffuserMat);
  diffuser.rotation.x = Math.PI / 2;
  diffuser.position.set(0, 1.458, 0);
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
