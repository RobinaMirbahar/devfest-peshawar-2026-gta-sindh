import * as THREE from 'three';

export interface ProceduralTextureSet {
  road: THREE.CanvasTexture;
  ajrak: THREE.CanvasTexture;
  sindhiTopi: THREE.CanvasTexture;
  truckArt: THREE.CanvasTexture;
  w11BusArt: THREE.CanvasTexture;
  peoplesBusArt: THREE.CanvasTexture;
  greenLineArt: THREE.CanvasTexture;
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

  ctx.fillStyle = '#232630';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 3800; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197 + Math.floor(i / 7) * 19) % 512;
    const shade = 28 + (i % 24);
    ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.fillStyle = 'rgba(12, 14, 18, 0.28)';
  ctx.fillRect(96, 0, 48, 512);
  ctx.fillRect(368, 0, 48, 512);

  ctx.fillStyle = '#d6d9e0';
  ctx.fillRect(18, 0, 8, 512);
  ctx.fillRect(486, 0, 8, 512);

  ctx.fillStyle = '#eab308';
  ctx.fillRect(247, 0, 6, 512);
  ctx.fillRect(259, 0, 6, 512);

  ctx.fillStyle = 'rgba(230, 234, 242, 0.8)';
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

  ctx.fillStyle = '#7f1d24';
  ctx.fillRect(0, 0, 512, 512);

  const tile = 64;
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      const cx = gx * tile + tile / 2;
      const cy = gy * tile + tile / 2;

      ctx.fillStyle = '#172e54';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 28);
      ctx.lineTo(cx + 28, cy);
      ctx.lineTo(cx, cy + 28);
      ctx.lineTo(cx - 28, cy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#f5ead6';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#9b222a';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 16);
      ctx.lineTo(cx + 16, cy);
      ctx.lineTo(cx, cy + 16);
      ctx.lineTo(cx - 16, cy);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f5ead6';
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#10141c';
      ctx.beginPath();
      ctx.arc(cx, cy, 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f5ead6';
      ctx.fillRect(gx * tile + 4, gy * tile + 4, 4, 4);
      ctx.fillRect(gx * tile + tile - 8, gy * tile + tile - 8, 4, 4);
    }
  }

  ctx.strokeStyle = '#f5ead6';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 496);

  return canvas;
}

function createSindhiTopiCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(0, 0, 256, 128);

  // Golden & emerald embroidered Sindhi Topi bands + mirror-work (sheesha) dots
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 256, 14);
  ctx.fillRect(0, 114, 256, 14);

  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = '#046a38';
    ctx.beginPath();
    ctx.moveTo(x + 16, 18);
    ctx.lineTo(x + 30, 64);
    ctx.lineTo(x + 16, 110);
    ctx.lineTo(x + 2, 64);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Mirror-work silver sparkle in center
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(x + 16, 64, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function createTruckArtCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#046a38');
  grad.addColorStop(0.5, '#0b5c4d');
  grad.addColorStop(1, '#991b1b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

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

    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(cx + 8, cy - 4, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(128, 194, 256, 26);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAKISTAN ZINDABAD · SINDH', 256, 212);

  return canvas;
}

function createW11BusCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Iconic Karachi W-11 Minibus: vibrant teal, gold, crimson chamak-patti art!
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(0, 0, 512, 256);

  // Upper sky-cream band with passenger windows
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(0, 18, 512, 108);

  // Decorative top chamak-patti strip
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 512, 18);
  for (let x = 0; x < 512; x += 20) {
    ctx.fillStyle = x % 40 === 0 ? '#dc2626' : '#059669';
    ctx.fillRect(x, 3, 12, 12);
  }

  // Row of 6 rounded Karachi minibus windows
  for (let i = 0; i < 6; i++) {
    const wx = 18 + i * 80;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(wx, 30, 66, 72, 10);
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Specular window sheen
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.fillRect(wx + 8, 36, 16, 56);
  }

  // Bold crimson & gold route stripe
  ctx.fillStyle = '#be123c';
  ctx.fillRect(0, 126, 512, 44);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(0, 124, 512, 5);
  ctx.fillRect(0, 168, 512, 5);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('W-11  ★  SADDAR — CLIFTON — KARACHI', 256, 157);

  // Lower floral chamak-patti art medallions
  for (let i = 0; i < 6; i++) {
    const cx = 42 + i * 85;
    const cy = 212;
    ctx.fillStyle = i % 2 === 0 ? '#f59e0b' : '#10b981';
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

function createPeoplesBusCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Iconic Karachi Peoples Bus Service (Red Bus) livery
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 512, 256);

  // Clean modern white roof fascia & mid wave stripe
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 22);
  ctx.fillRect(0, 140, 512, 26);

  // Sleek panoramic dark-tinted AC windows
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(14, 28, 484, 104, 10);
  ctx.fill();
  for (let x = 94; x < 480; x += 82) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, 28, 6, 104);
  }

  // Sindh Red Bus Branding
  ctx.fillStyle = '#991b1b';
  ctx.font = 'bold 19px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PEOPLES BUS SERVICE · KARACHI', 256, 160);

  // Subtle Ajrak crimson/gold accent trim along skirt
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(0, 214, 512, 8);
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 222, 512, 34);

  return canvas;
}

function createGreenLineCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Karachi Green Line BRT sleek emerald & snow-white modern transit livery
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#047857';
  ctx.fillRect(0, 0, 512, 24);
  ctx.fillRect(0, 146, 512, 110);

  // Diagonal emerald accent ribbon
  ctx.fillStyle = '#10b981';
  ctx.fillRect(0, 134, 512, 14);

  // Panoramic BRT windows
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(14, 30, 484, 96, 10);
  ctx.fill();
  for (let x = 96; x < 480; x += 84) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, 30, 6, 96);
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GREEN LINE BRT · KARACHI', 256, 198);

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

  // Smooth horizontal balcony/cornice slabs with soft drop shadow
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, y + 7, 256, 5);
    ctx.fillStyle = trimColor;
    ctx.fillRect(0, y, 256, 7);
  }

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 18 + col * 58;
      const wy = 16 + row * 64;
      const lit = (row * 7 + col * 13) % 5 !== 0;

      ctx.fillStyle = lit ? windowLit : windowDark;
      if (arched) {
        ctx.beginPath();
        ctx.roundRect(wx, wy, 36, 38, [16, 16, 4, 4]);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.roundRect(wx, wy, 38, 36, 5);
        ctx.fill();
      }

      // Soft reflection streak
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(wx + 4, wy + 4, 8, 28);

      ctx.strokeStyle = trimColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, arched ? 36 : 38, arched ? 38 : 36);
    }
  }

  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ctx.fillRect(0, 0, 8, 512);
  ctx.fillRect(248, 0, 8, 512);

  return canvas;
}

function createHighwaySignCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#046a38';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#9b222a';
  ctx.fillRect(12, 102, 488, 12);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHAHRAH-E-FAISAL · KARACHI', 256, 48);

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('← SADDAR   |   TEEN TALWAR & CLIFTON ↑   |   KEAMARI →', 256, 84);

  return canvas;
}

function createContactShadowCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return canvas;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const road = finalizeColorTexture(createRoadCanvas(), maxAnisotropy, 1, 1);
  const ajrak = finalizeColorTexture(createAjrakCanvas(), maxAnisotropy, 2, 2);
  const sindhiTopi = finalizeColorTexture(createSindhiTopiCanvas(), maxAnisotropy, 1, 1);
  const truckArt = finalizeColorTexture(createTruckArtCanvas(), maxAnisotropy, 1, 1);
  const w11BusArt = finalizeColorTexture(createW11BusCanvas(), maxAnisotropy, 1, 1);
  const peoplesBusArt = finalizeColorTexture(createPeoplesBusCanvas(), maxAnisotropy, 1, 1);
  const greenLineArt = finalizeColorTexture(createGreenLineCanvas(), maxAnisotropy, 1, 1);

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
    sindhiTopi,
    truckArt,
    w11BusArt,
    peoplesBusArt,
    greenLineArt,
    sandstoneFacade,
    modernFacade,
    coastalFacade,
    highwaySign,
    contactShadow,
    dispose: () => {
      road.dispose();
      ajrak.dispose();
      sindhiTopi.dispose();
      truckArt.dispose();
      w11BusArt.dispose();
      peoplesBusArt.dispose();
      greenLineArt.dispose();
      sandstoneFacade.dispose();
      modernFacade.dispose();
      coastalFacade.dispose();
      highwaySign.dispose();
      contactShadow.dispose();
    },
  };
}
