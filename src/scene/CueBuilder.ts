import * as THREE from 'three';
import { ShaftType } from '../physics/constants';

export interface BuiltCue3D {
  group: THREE.Group;
  dispose: () => void;
}

function createHardrockMapleTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Authentic light creamy North American Grade-A Hardrock Maple
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#ebd4ad');
  grad.addColorStop(0.5, '#e2c596');
  grad.addColorStop(1, '#ecd6b0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle straight maple grain lines running lengthwise along shaft
  for (let y = 0; y < height; y += 2) {
    const wave = Math.sin(y * 0.25) * 0.5 + Math.sin(y * 0.09) * 0.5;
    ctx.fillStyle =
      wave > 0 ? 'rgba(175, 130, 74, 0.14)' : 'rgba(255, 246, 226, 0.12)';
    ctx.fillRect(0, y, width, 1.4);
  }

  // Subtle blue chalk seasoning right near the ferrule end (x near 0)
  const chalkGrad = ctx.createLinearGradient(0, 0, 72, 0);
  chalkGrad.addColorStop(0, 'rgba(30, 90, 168, 0.20)');
  chalkGrad.addColorStop(1, 'rgba(30, 90, 168, 0)');
  ctx.fillStyle = chalkGrad;
  ctx.fillRect(0, 0, 72, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createIrishLinenTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#15171c';
  ctx.fillRect(0, 0, size, size);

  // Fine tightly wound black/charcoal Irish linen cord lines with subtle grey flecks
  let seed = 5281;
  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? '#1f222a' : '#0f1116';
    ctx.fillRect(0, y, size, 1.5);
    for (let x = 0; x < size; x += 6) {
      seed = (seed * 16807) % 2147483647;
      if ((seed % 19) === 0) {
        ctx.fillStyle = 'rgba(180, 188, 200, 0.28)';
        ctx.fillRect(x, y, 3, 1.2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createIndexRingTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 32;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // McDermott Lucky L10 signature index collar: black band with alternating silver squares & dots
  ctx.fillStyle = '#0f1115';
  ctx.fillRect(0, 0, width, height);

  // Thin silver border pinstripes
  ctx.fillStyle = '#d1d5db';
  ctx.fillRect(0, 2, width, 2);
  ctx.fillRect(0, height - 4, width, 2);

  // Alternating silver squares and dots
  ctx.fillStyle = '#e5e7eb';
  for (let i = 0; i < 16; i++) {
    const cx = i * 16 + 8;
    if (i % 2 === 0) {
      ctx.fillRect(cx - 3.5, height / 2 - 4, 7, 8);
    } else {
      ctx.beginPath();
      ctx.arc(cx, height / 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds an exact 1:1 scale 58" (147.3 cm) 3D pool cue extending along -X (tip at x = 0):
 * - 'wood': Authentic McDermott Lucky L10 (13 mm Medium tip, 26 mm ferrule, 29" Pro-Taper
 *           Hardrock Maple shaft, 3/8"-10 overlay index rings, Metallic Red forearm & butt sleeve,
 *           Black Irish Linen wrap, 32 mm butt cap & rubber bumper)
 * - 'low-deflection': 12.0 mm Carbon Fiber Low-Deflection shaft with slim 14 mm ferrule
 */
export function buildCue3D(shaftType: ShaftType): BuiltCue3D {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const isL10 = shaftType === 'wood';
  const tipR = isL10 ? 0.0065 : 0.006; // 13.0 mm (L10) vs 12.0 mm (Carbon LD)
  const ferruleLen = isL10 ? 0.026 : 0.014; // Exact 26 mm L10 ferrule
  const tipLen = 0.0065;
  const shaftTotalLen = 0.735; // Exact 29" shaft
  const jointR = isL10 ? 0.011 : 0.01065; // Exact 22 mm joint diameter on L10
  const buttEndR = 0.016; // Exact 32 mm lower butt collar on L10

  // Helper: lathe mesh rotated so axis runs from x = 0 toward -X
  const makeLatheSection = (
    profile: Array<[number, number]>, // [distanceFromTipM, radiusM]
    material: THREE.Material,
    segments = 20
  ): THREE.Mesh => {
    const pts = profile.map(([dist, r]) => new THREE.Vector2(r, dist));
    const geo = track(new THREE.LatheGeometry(pts, segments));
    // Lathe builds along +Y; rotateZ(PI/2) maps +Y -> -X!
    geo.rotateZ(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
  };

  // --- Materials ---
  const leatherSideMat = track(
    new THREE.MeshStandardMaterial({ color: '#4a2e1d', roughness: 0.85 })
  );
  const chalkDomeMat = track(
    new THREE.MeshStandardMaterial({ color: '#1b55a6', roughness: 0.92 })
  );
  const ferruleMat = track(
    new THREE.MeshStandardMaterial({
      color: isL10 ? '#f7f4ec' : '#181b22',
      roughness: 0.22,
      metalness: 0.05,
    })
  );

  const mapleTex = isL10 ? track(createHardrockMapleTexture()) : null;
  const shaftMat = track(
    isL10
      ? new THREE.MeshStandardMaterial({
          map: mapleTex,
          roughness: 0.34,
          metalness: 0.03,
        })
      : new THREE.MeshStandardMaterial({
          color: '#1b1f27',
          roughness: 0.26,
          metalness: 0.22,
        })
  );

  const indexRingTex = track(createIndexRingTexture());
  const indexRingMat = track(
    new THREE.MeshStandardMaterial({
      map: indexRingTex,
      roughness: 0.28,
      metalness: 0.45,
    })
  );

  // McDermott Lucky L10 Signature High-Luster Metallic Red Paint!
  const metallicRedMat = track(
    new THREE.MeshStandardMaterial({
      color: isL10 ? '#9f1220' : '#1e2430',
      roughness: 0.18,
      metalness: isL10 ? 0.42 : 0.25,
    })
  );

  const silverRingMat = track(
    new THREE.MeshStandardMaterial({
      color: '#d8dee9',
      roughness: 0.22,
      metalness: 0.88,
    })
  );

  const linenTex = track(createIrishLinenTexture());
  const linenMat = track(
    new THREE.MeshStandardMaterial({
      map: linenTex,
      roughness: 0.84,
      metalness: 0.02,
    })
  );

  const blackCapMat = track(
    new THREE.MeshStandardMaterial({ color: '#111318', roughness: 0.32, metalness: 0.08 })
  );
  const bumperMat = track(
    new THREE.MeshStandardMaterial({ color: '#090a0d', roughness: 0.92 })
  );

  // 1. Nickel-radius domed blue-chalked leather tip (0 .. 6.5 mm)
  group.add(
    makeLatheSection(
      [
        [0.0, 0.0001],
        [0.0008, tipR * 0.55],
        [0.0022, tipR * 0.92],
        [0.0032, tipR * 0.99],
      ],
      chalkDomeMat,
      18
    )
  );
  group.add(
    makeLatheSection(
      [
        [0.0032, tipR * 0.99],
        [tipLen, tipR],
      ],
      leatherSideMat,
      18
    )
  );

  // 2. Impact-resistant 26 mm ivory ferrule (L10) or 14 mm carbon vault plate
  const ferruleEnd = tipLen + ferruleLen;
  group.add(
    makeLatheSection(
      [
        [tipLen, tipR],
        [ferruleEnd, tipR * 1.005],
      ],
      ferruleMat,
      20
    )
  );

  // 3. Exact 29" (735 mm) Pro-Taper Hardrock Maple Shaft (flat cylindrical pro taper for first 33 cm!)
  const collarLen = 0.016;
  const shaftWoodEnd = shaftTotalLen - collarLen;
  group.add(
    makeLatheSection(
      [
        [ferruleEnd, tipR * 1.005],
        [0.18, tipR * 1.018], // True Pro Taper: stays nearly constant ~13.1 mm across bridge zone!
        [0.34, tipR * 1.038], // ~13.5 mm at 34 cm
        [0.52, tipR * 1.24], // Smooth flare toward joint
        [shaftWoodEnd, jointR],
      ],
      shaftMat,
      20
    )
  );

  // 4. Matching Shaft & Butt Joint Collars with McDermott L10 Index Rings (3/8"-10 joint)
  group.add(
    makeLatheSection(
      [
        [shaftWoodEnd, jointR],
        [shaftTotalLen, jointR],
        [shaftTotalLen + 0.002, jointR * 1.002],
        [shaftTotalLen + collarLen + 0.002, jointR * 1.015],
      ],
      indexRingMat,
      20
    )
  );

  // Thin silver joint accent ring
  group.add(
    makeLatheSection(
      [
        [shaftTotalLen - 0.0012, jointR * 1.006],
        [shaftTotalLen + 0.0012, jointR * 1.006],
      ],
      silverRingMat,
      20
    )
  );

  // Helper for linear butt radius along 29" butt (735 mm -> 1470 mm)
  const buttRadiusAt = (d: number): number => {
    const t = Math.max(0, Math.min(1, (d - shaftTotalLen) / 0.735));
    return jointR + (buttEndR - jointR) * t;
  };

  // 5. Metallic Red Hardrock Maple Forearm (753 mm -> 1015 mm)
  const forearmStart = shaftTotalLen + collarLen + 0.002;
  const wrapStart = 1.015;
  group.add(
    makeLatheSection(
      [
        [forearmStart, buttRadiusAt(forearmStart)],
        [wrapStart - 0.01, buttRadiusAt(wrapStart - 0.01)],
      ],
      metallicRedMat,
      20
    )
  );

  // Decorative index ring above wrap
  group.add(
    makeLatheSection(
      [
        [wrapStart - 0.01, buttRadiusAt(wrapStart - 0.01)],
        [wrapStart, buttRadiusAt(wrapStart)],
      ],
      indexRingMat,
      20
    )
  );

  // 6. Black Irish Linen Wrap (1015 mm -> 1320 mm)
  const wrapEnd = 1.32;
  group.add(
    makeLatheSection(
      [
        [wrapStart, buttRadiusAt(wrapStart)],
        [wrapEnd, buttRadiusAt(wrapEnd)],
      ],
      linenMat,
      20
    )
  );

  // Decorative index ring below wrap
  group.add(
    makeLatheSection(
      [
        [wrapEnd, buttRadiusAt(wrapEnd)],
        [wrapEnd + 0.01, buttRadiusAt(wrapEnd + 0.01)],
      ],
      indexRingMat,
      20
    )
  );

  // 7. Metallic Red Butt Sleeve (1330 mm -> 1435 mm)
  const capStart = 1.435;
  group.add(
    makeLatheSection(
      [
        [wrapEnd + 0.01, buttRadiusAt(wrapEnd + 0.01)],
        [capStart, buttRadiusAt(capStart)],
      ],
      metallicRedMat,
      20
    )
  );

  // 8. Black Butt Cap & Rubber Bumper (1435 mm -> 1473 mm = exact 58")
  const bumperStart = 1.458;
  const totalLen = 1.473;
  group.add(
    makeLatheSection(
      [
        [capStart, buttRadiusAt(capStart)],
        [bumperStart, buttEndR],
      ],
      blackCapMat,
      20
    )
  );
  group.add(
    makeLatheSection(
      [
        [bumperStart, buttEndR * 0.94],
        [totalLen - 0.004, buttEndR * 0.88],
        [totalLen, 0.0001],
      ],
      bumperMat,
      16
    )
  );

  return {
    group,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
