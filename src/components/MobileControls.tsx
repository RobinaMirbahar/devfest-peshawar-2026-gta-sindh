import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Car,
  Crosshair,
  Megaphone,
  RefreshCw,
} from 'lucide-react';
import type { PointerEvent, ReactNode } from 'react';

interface MobileControlsProps {
  inVehicle: boolean;
  nearVehicle: boolean;
  onVirtualKey: (code: string, pressed: boolean) => void;
  onVirtualShoot: (pressed: boolean) => void;
  onToggleVehicle: () => void;
  onHorn: () => void;
  onCycleWeapon: () => void;
}

interface HoldButtonProps {
  label: string;
  onHoldChange: (pressed: boolean) => void;
  className: string;
  children: ReactNode;
}

const TOUCH_LOCK_STYLE = {
  touchAction: 'none',
  WebkitUserSelect: 'none',
  userSelect: 'none',
  WebkitTouchCallout: 'none',
} as const;

function HoldButton({ label, onHoldChange, className, children }: HoldButtonProps) {
  const handleDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Safari / synthetic pointer fallback
    }
    onHoldChange(true);
  };

  const handleUp = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    onHoldChange(false);
  };

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onLostPointerCapture={() => onHoldChange(false)}
      onContextMenu={(e) => e.preventDefault()}
      style={TOUCH_LOCK_STYLE}
      className={`select-none flex items-center justify-center active:scale-95 transition-transform ${className}`}
    >
      {children}
    </button>
  );
}

export function MobileControls({
  inVehicle,
  nearVehicle,
  onVirtualKey,
  onVirtualShoot,
  onToggleVehicle,
  onHorn,
  onCycleWeapon,
}: MobileControlsProps) {
  const tapAction = (fn: () => void) => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    fn();
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between px-4 pb-5 sm:px-6"
      style={{ ...TOUCH_LOCK_STYLE, paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
    >
      {/* BOTTOM-LEFT THUMB ZONE: Steering / Movement Pad */}
      <div className="pointer-events-auto flex flex-col items-center gap-2" style={TOUCH_LOCK_STYLE}>
        {!inVehicle && (
          <HoldButton
            label="Move forward"
            onHoldChange={(p) => onVirtualKey('KeyW', p)}
            className="h-14 w-14 rounded-2xl border border-white/25 bg-[#0c101b]/85 text-white shadow-lg"
          >
            <ArrowUp className="h-6 w-6" />
          </HoldButton>
        )}

        <div className="flex items-center gap-2.5">
          <HoldButton
            label="Turn left"
            onHoldChange={(p) => onVirtualKey('KeyA', p)}
            className="h-16 w-16 rounded-2xl border border-white/25 bg-[#0c101b]/85 text-white shadow-lg"
          >
            <ArrowLeft className="h-7 w-7" />
          </HoldButton>

          {!inVehicle && (
            <HoldButton
              label="Move backward"
              onHoldChange={(p) => onVirtualKey('KeyS', p)}
              className="h-14 w-14 rounded-2xl border border-white/25 bg-[#0c101b]/85 text-white shadow-lg"
            >
              <ArrowDown className="h-6 w-6" />
            </HoldButton>
          )}

          <HoldButton
            label="Turn right"
            onHoldChange={(p) => onVirtualKey('KeyD', p)}
            className="h-16 w-16 rounded-2xl border border-white/25 bg-[#0c101b]/85 text-white shadow-lg"
          >
            <ArrowRight className="h-7 w-7" />
          </HoldButton>
        </div>
      </div>

      {/* BOTTOM-RIGHT THUMB ZONE: Contextual Pedals or Combat Actions */}
      <div className="pointer-events-auto flex flex-col items-end gap-2.5" style={TOUCH_LOCK_STYLE}>
        {/* Secondary utility row */}
        <div className="flex items-center gap-2">
          {inVehicle ? (
            <>
              <button
                type="button"
                aria-label="Desi Truck Horn"
                onPointerDown={tapAction(onHorn)}
                onContextMenu={(e) => e.preventDefault()}
                style={TOUCH_LOCK_STYLE}
                className="select-none flex h-12 min-w-[68px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/70 bg-amber-600/90 px-3.5 text-xs font-bold text-white shadow-lg active:scale-95"
              >
                <Megaphone className="h-4 w-4" />
                HORN
              </button>
              <HoldButton
                label="Handbrake Drift"
                onHoldChange={(p) => onVirtualKey('Space', p)}
                className="h-12 min-w-[58px] rounded-xl border border-white/25 bg-[#141928]/90 px-3 text-xs font-bold text-slate-200"
              >
                DRIFT
              </HoldButton>
              <button
                type="button"
                aria-label="Exit vehicle"
                onPointerDown={tapAction(onToggleVehicle)}
                onContextMenu={(e) => e.preventDefault()}
                style={TOUCH_LOCK_STYLE}
                className="select-none flex h-12 min-w-[52px] items-center justify-center gap-1 rounded-xl border border-rose-400/45 bg-[#201016]/90 px-3 text-xs font-bold text-rose-200 active:scale-95"
              >
                <Car className="h-4 w-4" />
                EXIT
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                aria-label="Switch weapon"
                onPointerDown={tapAction(onCycleWeapon)}
                onContextMenu={(e) => e.preventDefault()}
                style={TOUCH_LOCK_STYLE}
                className="select-none flex h-12 min-w-[56px] items-center justify-center gap-1 rounded-xl border border-white/25 bg-[#141928]/90 px-3 text-xs font-bold text-slate-200 active:scale-95"
              >
                <RefreshCw className="h-4 w-4" />
                GUN
              </button>
              <HoldButton
                label="Jump"
                onHoldChange={(p) => onVirtualKey('Space', p)}
                className="h-12 min-w-[56px] rounded-xl border border-white/25 bg-[#141928]/90 px-3 text-xs font-bold text-slate-200"
              >
                JUMP
              </HoldButton>
              <button
                type="button"
                aria-label="Enter nearest vehicle"
                onPointerDown={tapAction(onToggleVehicle)}
                onContextMenu={(e) => e.preventDefault()}
                style={TOUCH_LOCK_STYLE}
                className={`select-none flex h-12 min-w-[60px] items-center justify-center gap-1 rounded-xl border px-3 text-xs font-bold active:scale-95 ${
                  nearVehicle
                    ? 'border-emerald-400 bg-emerald-600 text-white shadow-lg'
                    : 'border-white/20 bg-[#141928]/85 text-slate-300'
                }`}
              >
                <Car className="h-4 w-4" />
                DRIVE
              </button>
            </>
          )}
        </div>

        {/* Primary thumb pedals / fire trigger */}
        {inVehicle ? (
          <div className="flex items-center gap-2.5">
            <HoldButton
              label="Brake or Reverse"
              onHoldChange={(p) => onVirtualKey('KeyS', p)}
              className="h-16 w-16 rounded-2xl border border-rose-400/50 bg-[#2b1017]/90 font-display text-sm font-bold tracking-wide text-rose-200 shadow-lg"
            >
              REV
            </HoldButton>
            <HoldButton
              label="Accelerate"
              onHoldChange={(p) => onVirtualKey('KeyW', p)}
              className="h-16 w-20 rounded-2xl border border-emerald-400/60 bg-emerald-700/90 font-display text-base font-bold tracking-wider text-white shadow-lg"
            >
              GAS
            </HoldButton>
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <HoldButton
              label="Sprint"
              onHoldChange={(p) => onVirtualKey('ShiftLeft', p)}
              className="h-14 w-16 rounded-2xl border border-amber-400/45 bg-[#1f190c]/90 font-display text-xs font-bold tracking-wide text-amber-200 shadow-lg"
            >
              RUN
            </HoldButton>
            <HoldButton
              label="Shoot weapon"
              onHoldChange={onVirtualShoot}
              className="h-16 w-20 gap-1.5 rounded-2xl border border-rose-400/60 bg-rose-700/90 font-display text-base font-bold tracking-wider text-white shadow-lg"
            >
              <Crosshair className="h-5 w-5" />
              FIRE
            </HoldButton>
          </div>
        )}
      </div>
    </div>
  );
}
