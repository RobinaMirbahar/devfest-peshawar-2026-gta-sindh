import { useEffect, useRef } from 'react';
import { ROAD_COORDS } from '../game/cityBuilder';
import type { MinimapBlip } from '../types/game';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerRotY: number;
  blips: MinimapBlip[];
  district: string;
}

export function MinimapCanvas({
  playerX,
  playerZ,
  playerRotY,
  blips,
  district,
}: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 164;
    const half = size / 2;
    const scale = 0.56;

    ctx.clearRect(0, 0, size, size);

    // Background Arabian Sea & landmass
    ctx.fillStyle = '#0c3948';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(half, half);

    // Draw Karachi city deck relative to player
    const toX = (wx: number) => (wx - playerX) * scale;
    const toY = (wz: number) => (wz - playerZ) * scale;

    ctx.fillStyle = '#1e2433';
    ctx.fillRect(toX(-142), toY(-142), 284 * scale, 284 * scale);

    // Sandy Clifton Seaview beach strip
    ctx.fillStyle = '#9c835d';
    ctx.fillRect(toX(-142), toY(126), 284 * scale, 18 * scale);

    // Mazar Park green square
    ctx.fillStyle = '#1b5e43';
    ctx.fillRect(toX(-50), toY(-50), 40 * scale, 40 * scale);

    // Saddar Ajrak Plaza crimson square
    ctx.fillStyle = '#7f1d24';
    ctx.fillRect(toX(10), toY(-50), 40 * scale, 40 * scale);

    // Paved avenues
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 7;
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

    // Blips (clamp near edge so objectives are always findable!)
    for (const b of blips) {
      let bx = toX(b.x);
      let by = toY(b.z);
      const dist = Math.hypot(bx, by);
      const maxR = half - 10;
      if (dist > maxR && (b.kind === 'mission' || b.kind === 'workshop' || b.kind === 'target')) {
        bx = (bx / dist) * maxR;
        by = (by / dist) * maxR;
      } else if (dist > maxR) {
        continue;
      }

      if (b.kind === 'mission') {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(bx, by, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0b0d14';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (b.kind === 'workshop') {
        ctx.fillStyle = '#10b981';
        ctx.fillRect(bx - 4, by - 4, 8, 8);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx - 4, by - 4, 8, 8);
      } else if (b.kind === 'police') {
        ctx.fillStyle = '#3b82f6';
        ctx.beginPath();
        ctx.arc(bx - 1.5, by, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(bx + 1.5, by, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'target') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'remote') {
        ctx.fillStyle = b.color || '#38bdf8';
        ctx.beginPath();
        ctx.arc(bx, by, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // Local Player Arrow at center
    ctx.rotate(-playerRotY + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Subtle compass N marker
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', half, 12);
  }, [playerX, playerZ, playerRotY, blips]);

  return (
    <div className="pointer-events-none select-none overflow-hidden rounded-xl border border-white/20 bg-[#0b0f19]/90 shadow-lg">
      <div className="ajrak-strip h-1 w-full" />
      <div className="p-1.5">
        <canvas
          ref={canvasRef}
          width={164}
          height={164}
          className="block h-[164px] w-[164px] rounded-lg"
        />
        <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] font-medium text-slate-300">
          <span className="truncate max-w-[115px]">{district}</span>
          <span className="text-emerald-400">GPS</span>
        </div>
      </div>
    </div>
  );
}
