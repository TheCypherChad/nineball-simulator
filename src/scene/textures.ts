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
    // Ivory cue ball
    ctx.fillStyle = '#f5f2e6';
    ctx.fillRect(0, 0, width, height);

    if (showMeaslesDots) {
      // 6 Aramith Pro-Cup red dots on orthogonal axes (+X, -X, +Z, -Z on equator; +Y, -Y poles)
      ctx.fillStyle = '#cc1f2b';
      const eqRadius = 15;
      const eqPositions = [0.0, 0.25, 0.5, 0.75, 1.0];
      for (const u of eqPositions) {
        ctx.beginPath();
        ctx.arc(u * width, height / 2, eqRadius, 0, Math.PI * 2);
        ctx.fill();
      }
      // Top and bottom pole caps (stretched horizontally in equirectangular projection)
      ctx.fillRect(0, 0, width, 16);
      ctx.fillRect(0, height - 16, width, 16);
    }
  } else {
    if (info.stripe) {
      // Ivory body + wide colored equator stripe (9-Ball!)
      ctx.fillStyle = '#f5f2e6';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = info.color;
      ctx.fillRect(0, height * 0.23, width, height * 0.54);
    } else {
      // Solid color ball (1-8)
      ctx.fillStyle = info.color;
      ctx.fillRect(0, 0, width, height);
    }

    // Crisp white number circles on both opposite sides of the ball
    const centers = [width * 0.25, width * 0.75];
    for (const cx of centers) {
      const cy = height * 0.5;
      ctx.fillStyle = '#faf8f2';
      ctx.beginPath();
      ctx.arc(cx, cy, 40, 0, Math.PI * 2);
      ctx.fill();

      // Subtle inner ring
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.12)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Crisp number
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 46px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(ballId), cx, cy + 2);

      // Authentic underline beneath 6 and 9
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
 * Generates realistic Simonis 860 Tournament Blue worsted cloth texture with subtle weave.
 */
export function createClothTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#14648c';
  ctx.fillRect(0, 0, size, size);

  // Fine worsted cloth micro-texture
  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  let seed = 4219;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const noise = ((seed / 2147483647) - 0.5) * 10;
    data[i] = Math.max(0, Math.min(255, data[i] + noise));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise * 1.1));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise * 1.2));
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates rich dark walnut / Diamond-table wood grain texture for rails.
 */
export function createWoodTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d1c14';
  ctx.fillRect(0, 0, width, height);

  for (let y = 0; y < height; y++) {
    const wave = Math.sin(y * 0.22) * 0.5 + Math.sin(y * 0.07) * 0.5;
    const alpha = 0.05 + Math.abs(wave) * 0.08;
    ctx.fillStyle = wave > 0 ? `rgba(110, 68, 38, ${alpha})` : `rgba(16, 8, 4, ${alpha})`;
    ctx.fillRect(0, y, width, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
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
  grad.addColorStop(0, 'rgba(3, 10, 18, 0.72)');
  grad.addColorStop(0.55, 'rgba(3, 10, 18, 0.32)');
  grad.addColorStop(1, 'rgba(3, 10, 18, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
