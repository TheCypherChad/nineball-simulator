import * as THREE from 'three';
import { BALL_COLORS } from '../physics/constants';

/**
 * Generates crisp equirectangular textures for cue ball (with optional Aramith measles dots)
 * and 9-ball object balls (1-8 solid, 9 striped).
 */
export function createBallTexture(
  ballId: number,
  showMeaslesDots: boolean
): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const info = BALL_COLORS[ballId] ?? { color: '#f8fafc', stripe: false, name: '' };

  if (ballId === 0) {
    // Ivory cue ball (Aramith Pro-Cup phenolic resin tone)
    ctx.fillStyle = '#f5f1e4';
    ctx.fillRect(0, 0, width, height);

    if (showMeaslesDots) {
      ctx.fillStyle = '#c81d25';
      const eqRadius = 14;
      const eqPositions = [0.0, 0.25, 0.5, 0.75, 1.0];
      for (const u of eqPositions) {
        ctx.beginPath();
        ctx.arc(u * width, height / 2, eqRadius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillRect(0, 0, width, 15);
      ctx.fillRect(0, height - 15, width, 15);
    }
  } else {
    if (info.stripe) {
      ctx.fillStyle = '#f5f1e4';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = info.color;
      ctx.fillRect(0, height * 0.23, width, height * 0.54);
    } else {
      ctx.fillStyle = info.color;
      ctx.fillRect(0, 0, width, height);
    }

    const centers = [width * 0.25, width * 0.75];
    for (const cx of centers) {
      const cy = height * 0.5;
      ctx.fillStyle = '#faf7ef';
      ctx.beginPath();
      ctx.arc(cx, cy, 40, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = '800 46px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(ballId), cx, cy + 2);

      if (ballId === 6 || ballId === 9) {
        ctx.fillRect(cx - 12, cy + 22, 24, 4);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-detail Simonis 860 Tournament Blue worsted cloth diffuse + bump textures.
 */
export function createClothTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dCtx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Authentic Simonis 860 Tournament Blue base
  dCtx.fillStyle = '#0f6a96';
  dCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const dImg = dCtx.getImageData(0, 0, size, size);
  const bImg = bCtx.getImageData(0, 0, size, size);
  const dData = dImg.data;
  const bData = bImg.data;

  let seed = 9187;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      seed = (seed * 16807) % 2147483647;
      const rand = seed / 2147483647 - 0.5;
      // Fine diagonal worsted twill weave
      const weave = Math.sin((x + y) * 1.15) * 3.5 + Math.cos((x - y) * 1.15) * 2.0;
      const delta = rand * 9 + weave;

      const idx = (y * size + x) * 4;
      dData[idx] = Math.max(0, Math.min(255, dData[idx] + delta * 0.7));
      dData[idx + 1] = Math.max(0, Math.min(255, dData[idx + 1] + delta * 0.95));
      dData[idx + 2] = Math.max(0, Math.min(255, dData[idx + 2] + delta * 1.05));

      const bVal = Math.max(0, Math.min(255, 128 + delta * 3.2));
      bData[idx] = bVal;
      bData[idx + 1] = bVal;
      bData[idx + 2] = bVal;
    }
  }
  dCtx.putImageData(dImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(diffCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3.2, 3.2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3.2, 3.2);
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

/**
 * Generates rich glossy Brunswick Gold Crown Mahogany hardwood diffuse + grain bump textures.
 */
export function createBrunswickWoodTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Rich Brazilian Mahogany base (classic Brunswick Gold Crown finish)
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#3a180e');
  grad.addColorStop(0.35, '#4c2113');
  grad.addColorStop(0.65, '#34150c');
  grad.addColorStop(1, '#451d10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, width, height);

  // Realistic organic hardwood grain streaks
  for (let y = 0; y < height; y++) {
    const f1 = Math.sin(y * 0.14) * 0.5;
    const f2 = Math.sin(y * 0.43 + 1.3) * 0.35;
    const f3 = Math.sin(y * 0.05) * 0.4;
    const g = f1 + f2 + f3;

    ctx.fillStyle =
      g > 0
        ? `rgba(118, 56, 28, ${0.06 + g * 0.09})`
        : `rgba(14, 5, 2, ${0.08 + Math.abs(g) * 0.14})`;
    ctx.fillRect(0, y, width, 1.5);

    const bShade = Math.round(128 + g * 22);
    bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bCtx.fillRect(0, y, width, 1.5);
  }

  // Subtle dark pore flecks
  let seed = 1337;
  for (let i = 0; i < 650; i++) {
    seed = (seed * 16807) % 2147483647;
    const x = (seed / 2147483647) * width;
    seed = (seed * 16807) % 2147483647;
    const y = (seed / 2147483647) * height;
    const len = 8 + (seed % 26);
    ctx.fillStyle = 'rgba(18, 6, 3, 0.25)';
    ctx.fillRect(x, y, len, 1);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 1);

  return { map, bumpMap };
}

/**
 * Generates brushed-nickel texture for authentic Brunswick Gold Crown corner/side castings.
 */
export function createBrushedNickelTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c2c8d1';
  ctx.fillRect(0, 0, width, height);

  let seed = 7711;
  for (let y = 0; y < height; y++) {
    seed = (seed * 16807) % 2147483647;
    const delta = ((seed / 2147483647) - 0.5) * 26;
    const c = Math.max(150, Math.min(235, Math.round(196 + delta)));
    ctx.fillStyle = `rgb(${c},${c + 2},${c + 5})`;
    ctx.fillRect(0, y, width, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates the iconic brushed-nickel & ebony "BRUNSWICK · GOLD CROWN" head-rail nameplate.
 */
export function createBrunswickPlaqueTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Satin brushed nickel border
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, width, height);

  // Recessed black enamel interior
  ctx.fillStyle = '#0f131a';
  ctx.fillRect(8, 8, width - 16, height - 16);

  // Subtle thin metallic inner pinstripe
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.strokeRect(15, 15, width - 30, height - 30);

  // Iconic serif wordmark
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 44px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BRUNSWICK', width / 2, height * 0.45);

  ctx.fillStyle = '#d4af37';
  ctx.font = '600 17px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('G O L D   C R O W N   T O U R N A M E N T', width / 2, height * 0.77);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Soft radial contact-shadow disc placed directly under each ball for authentic 3D depth.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.06,
    size / 2,
    size / 2,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(2, 8, 16, 0.76)');
  grad.addColorStop(0.55, 'rgba(2, 8, 16, 0.34)');
  grad.addColorStop(1, 'rgba(2, 8, 16, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a fine, tight braided diamond-lattice drop-pocket net texture (diffuse + alpha)
 * for the lower drop-pocket basket hanging underneath the slate bed.
 */
export function createPocketNetTextures(): {
  map: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
} {
  const size = 256;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dCtx = diffCanvas.getContext('2d')!;

  const alphaCanvas = document.createElement('canvas');
  alphaCanvas.width = size;
  alphaCanvas.height = size;
  const aCtx = alphaCanvas.getContext('2d')!;

  dCtx.fillStyle = '#101217';
  dCtx.fillRect(0, 0, size, size);

  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);

  // Fine tileable 6x6 braided cord grid
  const cells = 6;
  const step = size / cells;

  const drawCordLine = (
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    width: number
  ) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  for (let i = -cells; i <= cells * 2; i++) {
    const offset = i * step;
    drawCordLine(aCtx, offset, 0, offset + size, size, '#ffffff', 6.8);
    drawCordLine(aCtx, offset, size, offset + size, 0, '#ffffff', 6.8);

    drawCordLine(dCtx, offset, 0, offset + size, size, '#151820', 7.4);
    drawCordLine(dCtx, offset, 0, offset + size, size, '#464e5e', 3.4);
    drawCordLine(dCtx, offset, size, offset + size, 0, '#151820', 7.4);
    drawCordLine(dCtx, offset, size, offset + size, 0, '#3c4352', 3.4);
  }

  for (let gy = 0; gy <= cells * 2; gy++) {
    for (let gx = 0; gx <= cells * 2; gx++) {
      if ((gx + gy) % 2 !== 0) continue;
      const kx = (gx * step) / 2;
      const ky = (gy * step) / 2;
      aCtx.fillStyle = '#ffffff';
      aCtx.beginPath();
      aCtx.arc(kx, ky, 4.4, 0, Math.PI * 2);
      aCtx.fill();

      dCtx.fillStyle = '#525b6e';
      dCtx.beginPath();
      dCtx.arc(kx, ky, 3.5, 0, Math.PI * 2);
      dCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4.5, 2.0);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const alphaMap = new THREE.CanvasTexture(alphaCanvas);
  alphaMap.wrapS = THREE.RepeatWrapping;
  alphaMap.wrapT = THREE.RepeatWrapping;
  alphaMap.repeat.set(4.5, 2.0);
  alphaMap.anisotropy = 8;

  return { map, alphaMap };
}

/**
 * Generates authentic molded matte-black tournament pocket boot textures (subtle vertical
 * shock-absorbing fluting + fine pebbled rubber/leather grain + vertical depth occlusion).
 */
export function createPebbledLeatherTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const dCanvas = document.createElement('canvas');
  dCanvas.width = size;
  dCanvas.height = size;
  const dCtx = dCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  // Smooth vertical ambient-occlusion gradient (top of pocket liner slightly lighter, deep throat pitch-dark)
  const vGrad = dCtx.createLinearGradient(0, 0, 0, size);
  vGrad.addColorStop(0, '#1e2128');
  vGrad.addColorStop(0.45, '#13151a');
  vGrad.addColorStop(1, '#07080b');
  dCtx.fillStyle = vGrad;
  dCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle vertical shock-absorbing ribs (32 fine flutes around circumference)
  const flutes = 32;
  for (let x = 0; x < size; x++) {
    const wave = Math.cos((x / size) * Math.PI * 2 * flutes);
    const ribAlpha = wave > 0 ? wave * 0.08 : wave * 0.12;
    if (ribAlpha > 0) {
      dCtx.fillStyle = `rgba(210, 220, 235, ${ribAlpha.toFixed(3)})`;
    } else {
      dCtx.fillStyle = `rgba(0, 0, 0, ${Math.abs(ribAlpha).toFixed(3)})`;
    }
    dCtx.fillRect(x, 0, 1, size);

    const bVal = Math.round(128 + wave * 34);
    bCtx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
    bCtx.fillRect(x, 0, 1, size);
  }

  // Fine micro-pebbled leather/rubber grain overlay
  let seed = 4321;
  for (let i = 0; i < 1800; i++) {
    seed = (seed * 16807) % 2147483647;
    const x = seed % size;
    seed = (seed * 16807) % 2147483647;
    const y = seed % size;
    seed = (seed * 16807) % 2147483647;
    const r = 1.0 + (seed % 16) / 10;
    const bShade = 115 + (seed % 45);
    bCtx.fillStyle = `rgba(${bShade}, ${bShade}, ${bShade}, 0.45)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  const map = new THREE.CanvasTexture(dCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}


