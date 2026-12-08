import * as THREE from 'three';

export interface ProceduralTextureSet {
  road: THREE.CanvasTexture;
  ajrak: THREE.CanvasTexture;
  truckArt: THREE.CanvasTexture;
  sandstoneFacade: THREE.CanvasTexture;
  modernFacade: THREE.CanvasTexture;
  coastalFacade: THREE.CanvasTexture;
  highwaySign: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(maxAnisotropy, 16));
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function createRoadCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Dark weathered Karachi asphalt
  ctx.fillStyle = '#242730';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle aggregate grain
  for (let i = 0; i < 3600; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197 + Math.floor(i / 7) * 19) % 512;
    const shade = 30 + (i % 24);
    ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle tire wear tracks
  ctx.fillStyle = 'rgba(12, 14, 18, 0.25)';
  ctx.fillRect(96, 0, 48, 512);
  ctx.fillRect(368, 0, 48, 512);

  // Outer white road shoulders
  ctx.fillStyle = '#d6d9e0';
  ctx.fillRect(18, 0, 8, 512);
  ctx.fillRect(486, 0, 8, 512);

  // Center double marigold-yellow Pakistani highway line
  ctx.fillStyle = '#eab308';
  ctx.fillRect(247, 0, 6, 512);
  ctx.fillRect(259, 0, 6, 512);

  // Dashed lane lines
  ctx.fillStyle = 'rgba(230, 234, 242, 0.78)';
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(132, y, 5, 48);
    ctx.fillRect(375, y, 5, 48);
  }

  return canvas;
}

function createAjrakCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Authentic Sindhi Ajrak palette: crimson, indigo, ivory, charcoal
  ctx.fillStyle = '#7f1d24';
  ctx.fillRect(0, 0, 512, 512);

  const tile = 64;
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      const cx = gx * tile + tile / 2;
      const cy = gy * tile + tile / 2;

      // Indigo diamond backing
      ctx.fillStyle = '#172e54';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 28);
      ctx.lineTo(cx + 28, cy);
      ctx.lineTo(cx, cy + 28);
      ctx.lineTo(cx - 28, cy);
      ctx.closePath();
      ctx.fill();

      // Ivory geometric outline
      ctx.strokeStyle = '#f5ead6';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner crimson star
      ctx.fillStyle = '#9b222a';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 16);
      ctx.lineTo(cx + 16, cy);
      ctx.lineTo(cx, cy + 16);
      ctx.lineTo(cx - 16, cy);
      ctx.closePath();
      ctx.fill();

      // White rosette center & corner dots
      ctx.fillStyle = '#f5ead6';
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#10141c';
      ctx.beginPath();
      ctx.arc(cx, cy, 2, 0, Math.PI * 2);
      ctx.fill();

      // Corner pearl dots
      ctx.fillStyle = '#f5ead6';
      ctx.fillRect(gx * tile + 4, gy * tile + 4, 4, 4);
      ctx.fillRect(gx * tile + tile - 8, gy * tile + tile - 8, 4, 4);
    }
  }

  // Border frame
  ctx.strokeStyle = '#f5ead6';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 496);

  return canvas;
}

function createTruckArtCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Rich Pakistani emerald & gold base
  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#046a38');
  grad.addColorStop(0.5, '#0b5c4d');
  grad.addColorStop(1, '#991b1b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Top & bottom chamak-patti (mirror/gold chevron) strips
  const drawChevronStrip = (y: number) => {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, y, 512, 26);
    for (let x = 0; x < 512; x += 24) {
      ctx.fillStyle = x % 48 === 0 ? '#dc2626' : '#0284c7';
      ctx.beginPath();
      ctx.moveTo(x, y + 26);
      ctx.lineTo(x + 12, y + 3);
      ctx.lineTo(x + 24, y + 26);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(x + 12, y + 17, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  drawChevronStrip(0);
  drawChevronStrip(230);

  // Decorative central arch panels
  const panelColors = ['#be123c', '#0f766e', '#1d4ed8'];
  for (let i = 0; i < 3; i++) {
    const px = 22 + i * 162;
    const py = 40;
    const pw = 144;
    const ph = 176;

    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(px - 4, py - 4, pw + 8, ph + 8);
    ctx.fillStyle = panelColors[i];
    ctx.fillRect(px, py, pw, ph);

    // Floral rosette medallion
    const cx = px + pw / 2;
    const cy = py + ph / 2;
    for (let p = 0; p < 12; p++) {
      const a = (p / 12) * Math.PI * 2;
      ctx.fillStyle = p % 2 === 0 ? '#fbbf24' : '#fb7185';
      ctx.beginPath();
      ctx.ellipse(
        cx + Math.cos(a) * 28,
        cy + Math.sin(a) * 28,
        12,
        6,
        a,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    // Center crescent & star emblem in middle panel
    ctx.fillStyle = '#046a38';
    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 2, cy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#046a38';
    ctx.beginPath();
    ctx.arc(cx + 3, cy - 2, 9.5, 0, Math.PI * 2);
    ctx.fill();

    // Small star
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(cx + 8, cy - 4, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bold banner stripe
  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.fillRect(140, 194, 232, 26);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAKISTAN ZINDABAD · SINDH', 256, 212);

  return canvas;
}

function createFacadeCanvas(
  baseColor: string,
  trimColor: string,
  windowLit: string,
  windowDark: string,
  arched: boolean,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 512);

  // Horizontal masonry / floor ledges
  ctx.fillStyle = trimColor;
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(0, y, 256, 7);
  }

  // Windows grid
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 18 + col * 58;
      const wy = 16 + row * 64;
      const lit = (row * 7 + col * 13) % 5 !== 0;

      ctx.fillStyle = lit ? windowLit : windowDark;
      if (arched) {
        ctx.beginPath();
        ctx.roundRect(wx, wy, 36, 38, [16, 16, 2, 2]);
        ctx.fill();
      } else {
        ctx.fillRect(wx, wy, 38, 36);
      }

      // Mullion crossbars
      ctx.strokeStyle = trimColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, arched ? 36 : 38, arched ? 38 : 36);
    }
  }

  // Subtle vertical pilasters
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 0, 8, 512);
  ctx.fillRect(248, 0, 8, 512);

  return canvas;
}

function createHighwaySignCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Iconic Pakistani National Highway emerald green
  ctx.fillStyle = '#046a38';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  // Subtle Ajrak crimson accent line at bottom
  ctx.fillStyle = '#9b222a';
  ctx.fillRect(12, 102, 488, 12);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHAHRAH-E-FAISAL · SINDH', 256, 48);

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('← SADDAR   |   CLIFTON SEAVIEW ↑   |   KEAMARI →', 256, 84);

  return canvas;
}

function createContactShadowCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return canvas;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const road = finalizeColorTexture(createRoadCanvas(), maxAnisotropy, 1, 1);
  const ajrak = finalizeColorTexture(createAjrakCanvas(), maxAnisotropy, 2, 2);
  const truckArt = finalizeColorTexture(createTruckArtCanvas(), maxAnisotropy, 1, 1);
  const sandstoneFacade = finalizeColorTexture(
    createFacadeCanvas('#c7a77b', '#8c6d46', '#fde68a', '#2b241d', true),
    maxAnisotropy,
    1,
    2,
  );
  const modernFacade = finalizeColorTexture(
    createFacadeCanvas('#2c384a', '#1e293b', '#93c5fd', '#0f172a', false),
    maxAnisotropy,
    1,
    2,
  );
  const coastalFacade = finalizeColorTexture(
    createFacadeCanvas('#d9cfc1', '#9c8b75', '#fed7aa', '#334155', false),
    maxAnisotropy,
    1,
    2,
  );
  const highwaySign = finalizeColorTexture(createHighwaySignCanvas(), maxAnisotropy, 1, 1);

  const contactShadow = new THREE.CanvasTexture(createContactShadowCanvas());
  contactShadow.needsUpdate = true;

  return {
    road,
    ajrak,
    truckArt,
    sandstoneFacade,
    modernFacade,
    coastalFacade,
    highwaySign,
    contactShadow,
    dispose: () => {
      road.dispose();
      ajrak.dispose();
      truckArt.dispose();
      sandstoneFacade.dispose();
      modernFacade.dispose();
      coastalFacade.dispose();
      highwaySign.dispose();
      contactShadow.dispose();
    },
  };
}
