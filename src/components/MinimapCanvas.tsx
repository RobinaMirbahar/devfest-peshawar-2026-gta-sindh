import { useEffect, useRef } from 'react';
import { ROAD_COORDS } from '../game/cityBuilder';
import type { MinimapBlip, MinimapSignalDot } from '../types/game';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerRotY: number;
  blips: MinimapBlip[];
  signalDots?: MinimapSignalDot[];
  district: string;
  compact?: boolean;
  onOpenMap?: () => void;
}

export function MinimapCanvas({
  playerX,
  playerZ,
  playerRotY,
  blips,
  signalDots = [],
  district,
  compact = false,
  onOpenMap,
}: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const size = compact ? 116 : 168;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelSize = Math.round(size * dpr);
    if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
      canvas.width = pixelSize;
      canvas.height = pixelSize;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    const half = size / 2;
    const scale = compact ? 0.44 : 0.62;

    ctx.clearRect(0, 0, size, size);

    // Deep Arabian Sea radar backdrop
    ctx.fillStyle = '#092735';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(half, half);

    const toX = (wx: number) => (wx - playerX) * scale;
    const toY = (wz: number) => (wz - playerZ) * scale;

    // Urban landmass footprint
    ctx.fillStyle = '#181e2c';
    ctx.fillRect(toX(-142), toY(-142), 284 * scale, 284 * scale);

    // Clifton Seaview beach strip
    ctx.fillStyle = '#8b7352';
    ctx.fillRect(toX(-142), toY(126), 284 * scale, 18 * scale);

    // Peshawar Qissa Khwani & Bala Hisar citadel (-90, -90)
    ctx.fillStyle = '#6d3726';
    ctx.fillRect(toX(-110), toY(-110), 40 * scale, 40 * scale);

    // Mazar-e-Quaid Park (-30, -30)
    ctx.fillStyle = '#16503a';
    ctx.fillRect(toX(-50), toY(-50), 40 * scale, 40 * scale);

    // Saddar Ajrak Plaza (30, -30)
    ctx.fillStyle = '#6f1a22';
    ctx.fillRect(toX(10), toY(-50), 40 * scale, 40 * scale);

    // Keamari Harbor dock yard (90, 90)
    ctx.fillStyle = '#2d3a4e';
    ctx.fillRect(toX(70), toY(70), 40 * scale, 40 * scale);

    // Paved street grid
    ctx.strokeStyle = '#3b485e';
    ctx.lineWidth = compact ? 4.8 : 7.2;
    for (const r of ROAD_COORDS) {
      ctx.beginPath();
      ctx.moveTo(toX(r), toY(-136));
      ctx.lineTo(toX(r), toY(136));
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(toX(-136), toY(r));
      ctx.lineTo(toX(136), toY(r));
      ctx.stroke();
    }

    // Teen Talwar roundabout at (0, 60)
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(toX(0), toY(60), compact ? 2.8 : 4, 0, Math.PI * 2);
    ctx.fill();

    // Subtle concentric radar range rings & crosshairs
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 1;
    for (const ringMeters of [45, 90]) {
      ctx.beginPath();
      ctx.arc(0, 0, ringMeters * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-half, 0);
    ctx.lineTo(half, 0);
    ctx.moveTo(0, -half);
    ctx.lineTo(0, half);
    ctx.stroke();

    // Live synchronized traffic signal ticks at major intersections
    const colorFor = (c: 'red' | 'amber' | 'green') =>
      c === 'green' ? '#10b981' : c === 'amber' ? '#f59e0b' : '#ef4444';
    const barHalf = compact ? 2.1 : 3;
    const barThick = compact ? 1.4 : 2;

    for (const sig of signalDots) {
      const sx = toX(sig.x);
      const sy = toY(sig.z);
      if (Math.abs(sx) > half + 8 || Math.abs(sy) > half + 8) continue;

      ctx.fillStyle = colorFor(sig.ns);
      ctx.fillRect(sx - barThick / 2, sy - barHalf - 1.5, barThick, barHalf * 2 + 3);

      ctx.fillStyle = colorFor(sig.ew);
      ctx.fillRect(sx - barHalf - 1.5, sy - barThick / 2, barHalf * 2 + 3, barThick);
    }

    const maxR = half - 8;

    // Pass 1: Nearby civilian vehicles (oriented top-down vehicle markers)
    for (const b of blips) {
      if (b.kind !== 'vehicle') continue;
      const bx = toX(b.x);
      const by = toY(b.z);
      if (Math.abs(bx) > half - 3 || Math.abs(by) > half - 3) continue;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(-(b.rotY ?? 0) + Math.PI);
      const w = b.isLarge ? (compact ? 3.2 : 4.2) : compact ? 2.4 : 3.1;
      const l = b.isLarge ? (compact ? 6.2 : 8.2) : compact ? 4.2 : 5.4;
      ctx.fillStyle = b.isLarge ? '#cbd5e1' : '#94a3b8';
      ctx.fillRect(-w / 2, -l / 2, w, l);
      ctx.strokeStyle = '#0b0f19';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(-w / 2, -l / 2, w, l);
      ctx.restore();
    }

    // Pass 2: Priority blips (workshop, mission, remote players, police, enemies, snatchers)
    for (const b of blips) {
      if (b.kind === 'vehicle') continue;
      let bx = toX(b.x);
      let by = toY(b.z);
      const dist = Math.hypot(bx, by);
      const clampEdge =
        b.kind === 'mission' ||
        b.kind === 'workshop' ||
        b.kind === 'target' ||
        b.kind === 'snatcher';

      if (dist > maxR) {
        if (clampEdge) {
          bx = (bx / dist) * maxR;
          by = (by / dist) * maxR;
        } else {
          continue;
        }
      }

      if (b.kind === 'workshop') {
        ctx.fillStyle = '#10b981';
        ctx.fillRect(bx - 3.2, by - 3.2, 6.4, 6.4);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(bx - 3.2, by - 3.2, 6.4, 6.4);
      } else if (b.kind === 'mission') {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(bx, by, compact ? 3.8 : 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0b0d14';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (b.kind === 'remote') {
        ctx.fillStyle = b.color || '#38bdf8';
        ctx.beginPath();
        ctx.arc(bx, by, compact ? 3.2 : 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      } else if (b.kind === 'police') {
        ctx.fillStyle = '#3b82f6';
        ctx.beginPath();
        ctx.arc(bx - 1.6, by, compact ? 2.4 : 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(bx + 1.6, by, compact ? 2.4 : 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'target') {
        // Hostile enemy blip (crimson dot with crisp outline)
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(bx, by, compact ? 3.4 : 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef2f2';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (b.kind === 'snatcher') {
        // Hostile CD-70 Snatcher diamond blip
        const r = compact ? 4.4 : 5.2;
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(bx, by - r);
        ctx.lineTo(bx + r, by);
        ctx.lineTo(bx, by + r);
        ctx.lineTo(bx - r, by);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // Player heading cone + directional arrow at radar center
    ctx.rotate(-playerRotY + Math.PI);
    const coneGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, compact ? 22 : 30);
    coneGrad.addColorStop(0, 'rgba(16, 185, 129, 0.34)');
    coneGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, compact ? 22 : 30, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0b0f19';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, compact ? -5.8 : -7.5);
    ctx.lineTo(compact ? 4.2 : 5.2, compact ? 4.6 : 6);
    ctx.lineTo(0, compact ? 2.1 : 3);
    ctx.lineTo(compact ? -4.2 : -5.2, compact ? 4.6 : 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    // Cardinal compass North marker
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', half, 11);

    ctx.restore();
  }, [playerX, playerZ, playerRotY, blips, signalDots, compact, size]);

  return (
    <div className="pointer-events-auto select-none overflow-hidden rounded-xl border border-white/20 bg-[#0b0f19]/92 shadow-xl backdrop-blur-sm">
      <div className="ajrak-strip h-1 w-full" />
      <div className={compact ? 'p-1.5' : 'p-2'}>
        <button
          type="button"
          onClick={onOpenMap}
          aria-label="Open full Sindh and Peshawar map"
          className="block rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400"
        >
          <canvas
            ref={canvasRef}
            style={{ width: size, height: size }}
            className="block rounded-lg"
          />
        </button>
        <div className="mt-1.5 flex items-center justify-between gap-2 px-0.5 text-[10px] font-medium text-slate-300">
          <span className={compact ? 'max-w-[78px] truncate' : 'max-w-[112px] truncate'}>
            {district}
          </span>
          <span className="font-mono-num text-[9px] text-slate-400">
            <span className="text-rose-400">Enemy</span> ·{' '}
            <span className="text-slate-200">Cars</span>
          </span>
        </div>
      </div>
    </div>
  );
}
