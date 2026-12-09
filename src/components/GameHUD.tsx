import {
  AlertTriangle,
  Bus,
  Camera,
  ChevronDown,
  ChevronUp,
  Flag,
  Gamepad2,
  LogIn,
  MapPin,
  MessageSquare,
  Radio,
  Send,
  Star,
  Sun,
  Trophy,
  Truck,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type {
  CameraMode,
  ChatMessageItem,
  GameHUDSnapshot,
  RadioStation,
  TimeOfDay,
  VehicleKind,
} from '../types/game';
import { WEAPON_LABELS } from '../types/game';
import { MinimapCanvas } from './MinimapCanvas';
import { MobileControls } from './MobileControls';

interface GameHUDProps {
  hud: GameHUDSnapshot;
  cameraMode: CameraMode;
  onCameraChange: (mode: CameraMode) => void;
  timeOfDay: TimeOfDay;
  onTimeOfDayChange: (tod: TimeOfDay) => void;
  radio: RadioStation;
  onRadioChange: (station: RadioStation) => void;
  muted: boolean;
  onToggleMute: () => void;
  onStartMission: () => void;
  onSpawnRide: (kind: VehicleKind) => void;
  onRespawn: () => void;
  onOpenLeaderboard: () => void;
  onOpenKarachiMap: () => void;
  userEmail: string | null;
  onSignIn: () => void;
  roomId: string;
  onlineCount: number;
  chatMessages: ChatMessageItem[];
  onSendChat: (text: string) => void;
  onChatFocusChange: (focused: boolean) => void;
  onVirtualKey: (code: string, pressed: boolean) => void;
  onVirtualShoot: (pressed: boolean) => void;
  onToggleVehicle: () => void;
  onHorn: () => void;
  onCycleWeapon: () => void;
}

function detectTouchOrMobile(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.innerWidth < 1024 ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

export function GameHUD({
  hud,
  cameraMode,
  onCameraChange,
  timeOfDay,
  onTimeOfDayChange,
  radio,
  onRadioChange,
  muted,
  onToggleMute,
  onStartMission,
  onSpawnRide,
  onRespawn,
  onOpenLeaderboard,
  onOpenKarachiMap,
  userEmail,
  onSignIn,
  roomId,
  onlineCount,
  chatMessages,
  onSendChat,
  onChatFocusChange,
  onVirtualKey,
  onVirtualShoot,
  onToggleVehicle,
  onHorn,
  onCycleWeapon,
}: GameHUDProps) {
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [touchPadEnabled, setTouchPadEnabled] = useState<boolean>(detectTouchOrMobile);
  const [dockOpen, setDockOpen] = useState<boolean>(() => !detectTouchOrMobile());
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');

  useEffect(() => {
    const onResize = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim() || !userEmail) return;
    onSendChat(chatDraft);
    setChatDraft('');
  };

  const cycleCamera = () => {
    const order: CameraMode[] = ['chase', 'topdown', 'hood'];
    onCameraChange(order[(order.indexOf(cameraMode) + 1) % order.length]);
  };

  const cycleTime = () => {
    const order: TimeOfDay[] = ['golden', 'night', 'noon'];
    onTimeOfDayChange(order[(order.indexOf(timeOfDay) + 1) % order.length]);
  };

  const cycleRadio = () => {
    const order: RadioStation[] = ['off', 'sindh_beats', 'karachi_nights'];
    onRadioChange(order[(order.indexOf(radio) + 1) % order.length]);
  };

  const radioLabel =
    radio === 'sindh_beats'
      ? 'FM 101 Sindh'
      : radio === 'karachi_nights'
        ? 'Karachi FM'
        : 'Radio Off';

  const timeLabel =
    timeOfDay === 'golden' ? 'Golden Hour' : timeOfDay === 'night' ? 'Karachi Night' : 'Midday';

  const camLabel =
    cameraMode === 'chase' ? 'Chase Cam' : cameraMode === 'topdown' ? 'Classic Top' : 'Hood Cam';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* TOP-LEFT: Compact Brand + Account/Multiplayer State + Signal + Mission + Snatcher Alert */}
      <div
        className="pointer-events-none absolute left-3 top-3 flex flex-col gap-2 sm:left-4 sm:top-4"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="overflow-hidden rounded-xl border border-white/15 bg-[#0b0f19]/90 px-3 py-2 sm:px-4 sm:py-2.5">
          <div className="flex items-center gap-2 text-[11px] text-slate-300 sm:gap-3 sm:text-xs">
            <span className="font-display text-sm font-bold tracking-wide text-white sm:text-lg">
              SINDH &amp; PESHAWAR
            </span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            {userEmail ? (
              <span className="flex items-center gap-1 font-medium text-emerald-400">
                <Users className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                {onlineCount + 1}
                <span className="hidden sm:inline">in {roomId}</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="pointer-events-auto flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-200"
              >
                <LogIn className="h-3 w-3" />
                Solo · Sign in for MP
              </button>
            )}
          </div>
          <div className="ajrak-strip mt-1 h-1 w-full rounded-full sm:mt-1.5" />
        </div>

        {hud.trafficSignal && hud.phase === 'PLAYING' && (
          <div
            className={`flex max-w-[235px] items-center gap-2.5 rounded-xl border px-3 py-2 shadow-lg sm:max-w-xs ${
              hud.trafficSignal.color === 'red'
                ? 'border-rose-500/60 bg-[#1e0b10]/95'
                : hud.trafficSignal.color === 'amber'
                  ? 'border-amber-400/60 bg-[#1c1508]/95'
                  : 'border-emerald-500/50 bg-[#091c15]/95'
            }`}
          >
            <div className="flex flex-col gap-1 rounded-md border border-white/15 bg-[#090c14] p-1">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  hud.trafficSignal.color === 'red' ? 'bg-rose-500' : 'bg-rose-950'
                }`}
              />
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  hud.trafficSignal.color === 'amber' ? 'bg-amber-400' : 'bg-amber-950'
                }`}
              />
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  hud.trafficSignal.color === 'green' ? 'bg-emerald-400' : 'bg-emerald-950'
                }`}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-display text-xs font-bold tracking-wide sm:text-sm ${
                    hud.trafficSignal.color === 'red'
                      ? 'text-rose-300'
                      : hud.trafficSignal.color === 'amber'
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                  }`}
                >
                  {hud.trafficSignal.enforcedStop
                    ? 'STOPPED AT RED LIGHT'
                    : hud.trafficSignal.color === 'red'
                      ? 'RED SIGNAL AHEAD'
                      : hud.trafficSignal.color === 'amber'
                        ? 'AMBER · PREPARE TO STOP'
                        : 'GREEN SIGNAL · CLEAR'}
                </span>
                <span className="font-mono-num text-xs font-bold text-white">
                  {hud.trafficSignal.secondsLeft}s
                </span>
              </div>
              <div className="truncate text-[10px] text-slate-300 sm:text-[11px]">
                {hud.trafficSignal.intersectionName}
              </div>
            </div>
          </div>
        )}

        {hud.snatcherAlert && (
          <div className="flex max-w-[230px] items-start gap-2 rounded-xl border border-orange-500/50 bg-[#1f1008]/95 px-3 py-2 text-[11px] text-orange-200 shadow-lg sm:max-w-xs sm:text-xs">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-orange-400" />
            <span>{hud.snatcherAlert}</span>
          </div>
        )}

        {hud.activeMission && (
          <div className="max-w-[210px] rounded-xl border border-amber-400/40 bg-[#12101a]/92 px-3 py-2 sm:max-w-xs sm:px-4 sm:py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xs font-bold tracking-wide text-amber-300 sm:text-sm">
                {hud.activeMission.title}
              </span>
              <span className="font-mono-num text-[11px] font-bold text-amber-200 sm:text-xs">
                {hud.activeMission.timeLeft}s
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-200 sm:mt-1 sm:text-xs">
              {hud.activeMission.objective}
            </p>
            <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400 sm:mt-1.5 sm:text-[11px]">
              <span>{hud.activeMission.progressText}</span>
              <span className="font-mono-num font-semibold text-emerald-400">
                Rs. {hud.activeMission.reward.toLocaleString()}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* TOP-RIGHT: Real-Time 2D Top-Down Radar Minimap + Status Stack */}
      <div
        className="pointer-events-none absolute right-3 top-3 flex flex-col items-end gap-2 sm:right-4 sm:top-4 md:flex-row md:items-start md:gap-3"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="order-2 rounded-xl border border-white/15 bg-[#0b0f19]/90 px-3 py-2 text-right backdrop-blur-sm sm:px-4 sm:py-3 md:order-1">
          <div className="font-mono-num text-lg font-bold tracking-tight text-emerald-400 sm:text-2xl">
            Rs. {hud.cash.toLocaleString()}
          </div>

          <div
            className="mt-1 flex items-center justify-end gap-0.5 sm:mt-1.5 sm:gap-1"
            aria-label={`Wanted level ${hud.wantedStars} of 5`}
          >
            {[1, 2, 3, 4, 5].map((starIdx) => {
              const active = starIdx <= hud.wantedStars;
              return (
                <Star
                  key={starIdx}
                  className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${
                    active ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
                  }`}
                />
              );
            })}
          </div>

          <div className="mt-2 space-y-1 text-[10px] sm:mt-2.5 sm:space-y-1.5 sm:text-[11px]">
            <div className="flex items-center justify-end gap-1.5 sm:gap-2">
              <span className="font-mono-num text-slate-300">HP {hud.health}</span>
              <div className="h-2 w-20 overflow-hidden rounded-sm bg-slate-800 sm:w-28">
                <div
                  className="h-full origin-left bg-rose-500 transition-transform"
                  style={{ width: `${Math.max(0, Math.min(100, hud.health))}%` }}
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-1.5 sm:gap-2">
              <span className="font-mono-num text-slate-300">ARM {hud.armor}</span>
              <div className="h-2 w-20 overflow-hidden rounded-sm bg-slate-800 sm:w-28">
                <div
                  className="h-full origin-left bg-sky-500 transition-transform"
                  style={{ width: `${Math.max(0, Math.min(100, hud.armor))}%` }}
                />
              </div>
            </div>
          </div>

          <div className="mt-1.5 border-t border-white/10 pt-1.5 text-[11px] text-slate-300 sm:mt-2 sm:pt-2 sm:text-xs">
            {hud.inVehicle ? (
              <div className="flex items-center justify-end gap-1.5 sm:gap-2">
                <span className="max-w-[105px] truncate font-semibold text-white sm:max-w-none">
                  {hud.vehicleName}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {hud.speedKmh} KM/H
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-end gap-0.5">
                <button
                  type="button"
                  onClick={onCycleWeapon}
                  title="Switch weapon (Keys 1, 2, 3 or Q)"
                  className="pointer-events-auto flex items-center justify-end gap-1.5 text-right transition-colors hover:text-amber-200 sm:gap-2"
                >
                  <span className="font-semibold text-white">{WEAPON_LABELS[hud.weapon]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-amber-300">
                    {hud.weapon === 'pistol' ? 'INF' : hud.ammo}
                  </span>
                </button>
                <div className="hidden items-center justify-end gap-1.5 text-[10px] text-slate-400 sm:flex">
                  <span>
                    Gun:{' '}
                    <kbd className="rounded border border-white/15 bg-white/10 px-1 py-px font-mono text-[9px] text-slate-200">
                      1-3
                    </kbd>
                    {' / '}
                    <kbd className="rounded border border-white/15 bg-white/10 px-1 py-px font-mono text-[9px] text-slate-200">
                      Q
                    </kbd>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Fire:{' '}
                    <kbd className="rounded border border-white/15 bg-white/10 px-1 py-px font-mono text-[9px] text-slate-200">
                      Click
                    </kbd>
                    {' / '}
                    <kbd className="rounded border border-white/15 bg-white/10 px-1 py-px font-mono text-[9px] text-slate-200">
                      J
                    </kbd>
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Docked Menu, FM Radio & Audio Toggle inside Top-Right HUD Card (zero overlap on small screens) */}
          <div className="pointer-events-auto mt-2 flex items-center justify-end gap-1 border-t border-white/10 pt-2">
            <button
              type="button"
              onClick={cycleRadio}
              aria-label={`Switch radio station, currently ${radioLabel}`}
              className={`flex min-h-[30px] items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap transition-colors sm:text-[11px] ${
                radio !== 'off' && !muted
                  ? 'border-emerald-500/45 bg-emerald-950/50 text-emerald-300'
                  : 'border-white/15 bg-[#141a2b] text-slate-300 hover:text-white'
              }`}
            >
              <Radio className="h-3 w-3" />
              <span>{radio === 'off' ? 'Off' : radio === 'sindh_beats' ? 'FM 101' : 'Night FM'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute music and voices' : 'Mute music and voices'}
              className="flex min-h-[30px] min-w-[30px] items-center justify-center rounded-md border border-white/15 bg-[#141a2b] text-slate-200 hover:text-white"
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setDockOpen((v) => !v)}
              className={`flex min-h-[30px] items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap transition-colors sm:text-[11px] ${
                dockOpen
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                  : 'border-white/15 bg-[#141a2b] text-slate-200 hover:text-white'
              }`}
            >
              {dockOpen ? (
                <>
                  <ChevronUp className="h-3 w-3" />
                  Menu
                </>
              ) : (
                <>
                  <ChevronDown className="h-3 w-3" />
                  Menu
                </>
              )}
            </button>
          </div>
        </div>

        <div className="order-1 md:order-2">
          <MinimapCanvas
            playerX={hud.playerX}
            playerZ={hud.playerZ}
            playerRotY={hud.playerRotY}
            blips={hud.blips}
            signalDots={hud.signalDots}
            district={hud.district}
            compact={isMobileViewport}
            onOpenMap={onOpenKarachiMap}
          />
        </div>
      </div>

      {/* CENTER-TOP NOTIFICATION BANNER (unobstructed on all viewports) */}
      {hud.bannerText && hud.phase === 'PLAYING' && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-30 w-[84vw] max-w-md -translate-x-1/2 text-center sm:top-4">
          <div
            className={`rounded-xl border px-4 py-2 shadow-xl sm:px-5 sm:py-2.5 ${
              hud.bannerTone === 'crimson'
                ? 'border-rose-500/50 bg-[#1c0d12]/95 text-rose-200'
                : hud.bannerTone === 'emerald'
                  ? 'border-emerald-500/50 bg-[#0b1b15]/95 text-emerald-200'
                  : 'border-amber-400/50 bg-[#1a150b]/95 text-amber-200'
            }`}
          >
            <div className="font-display text-base font-bold tracking-wide sm:text-lg">
              {hud.bannerText}
            </div>
            {hud.bannerSubtext && (
              <div className="text-[11px] text-slate-200 sm:text-xs">{hud.bannerSubtext}</div>
            )}
          </div>
        </div>
      )}

      {/* VEHICLE ENTRY PROMPT */}
      {hud.nearVehiclePrompt && hud.phase === 'PLAYING' && !touchPadEnabled && (
        <div className="pointer-events-none absolute bottom-28 left-1/2 -translate-x-1/2 rounded-lg border border-emerald-400/40 bg-[#0b131d]/92 px-4 py-2 text-xs font-semibold text-emerald-300">
          {hud.nearVehiclePrompt}
        </div>
      )}

      {/* LIVE MULTIPLAYER CITY CHAT DRAWER */}
      {chatOpen && (
        <div className="pointer-events-auto absolute bottom-24 left-1/2 z-40 flex w-[calc(100vw-1.5rem)] max-w-sm -translate-x-1/2 flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0c101b]/95 shadow-2xl sm:bottom-20 sm:left-auto sm:right-4 sm:w-80 sm:translate-x-0">
          <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5 text-xs font-semibold text-slate-200">
            <span>Karachi Radio Chat · {roomId}</span>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              className="min-h-[32px] px-2 text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>
          {!userEmail ? (
            <div className="p-4 text-center text-xs text-slate-300">
              <p>Sign in with your own Google account to join multiplayer chat &amp; live players.</p>
              <button
                type="button"
                onClick={onSignIn}
                className="mt-3 min-h-[38px] rounded-lg bg-emerald-600 px-4 py-1.5 font-semibold text-white hover:bg-emerald-500"
              >
                Sign In with Google
              </button>
            </div>
          ) : (
            <>
              <div className="h-40 space-y-1.5 overflow-y-auto px-3.5 py-2.5 text-xs sm:h-44">
                {chatMessages.length === 0 ? (
                  <p className="text-slate-500">Say salaam to drivers in your room.</p>
                ) : (
                  chatMessages.map((msg) => (
                    <div key={msg.id} className="leading-snug text-slate-200">
                      <span className="font-semibold" style={{ color: msg.accentColor }}>
                        {msg.callsign}:{' '}
                      </span>
                      <span>{msg.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleChatSubmit} className="flex gap-1.5 border-t border-white/10 p-2">
                <input
                  type="text"
                  maxLength={140}
                  value={chatDraft}
                  onFocus={() => onChatFocusChange(true)}
                  onBlur={() => onChatFocusChange(false)}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder="Message room..."
                  className="min-h-[40px] flex-1 rounded-md border border-white/15 bg-[#141a2b] px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md bg-emerald-600 text-white hover:bg-emerald-500"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {/* COLLAPSIBLE ACTION MENU DRAWER (triggered from Top-Right HUD Card) */}
      {dockOpen && (
        <div
          className={`pointer-events-auto absolute z-30 ${
            touchPadEnabled
              ? 'right-3 top-[17.5rem] sm:right-4 md:top-44'
              : 'bottom-4 left-1/2 -translate-x-1/2'
          }`}
        >
          <div className="flex max-w-[92vw] flex-wrap items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#0c101b]/95 px-3 py-2 shadow-2xl sm:max-w-2xl">
            <button
              type="button"
              onClick={onStartMission}
              className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              <Flag className="h-3.5 w-3.5" />
              Mission
            </button>

            <button
              type="button"
              onClick={onOpenKarachiMap}
              className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 whitespace-nowrap shrink-0"
            >
              <MapPin className="h-3.5 w-3.5" />
              Karachi Map
            </button>

            <button
              type="button"
              onClick={() => onSpawnRide('w11_bus')}
              className="flex min-h-[38px] items-center gap-1 rounded-lg bg-[#161d2f] px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              <Bus className="h-3.5 w-3.5" />
              W-11 Bus
            </button>

            <button
              type="button"
              onClick={() => onSpawnRide('peoples_bus')}
              className="min-h-[38px] rounded-lg bg-[#161d2f] px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              Red Bus
            </button>

            <button
              type="button"
              onClick={() => onSpawnRide('cd70')}
              className="min-h-[38px] rounded-lg bg-[#161d2f] px-2.5 py-1.5 text-xs font-semibold text-orange-300 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              CD-70 Bike
            </button>

            <button
              type="button"
              onClick={() => onSpawnRide('jingle_truck')}
              className="flex min-h-[38px] items-center gap-1 rounded-lg bg-[#161d2f] px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              <Truck className="h-3.5 w-3.5" />
              Jingle Truck
            </button>

            <button
              type="button"
              onClick={() => onSpawnRide('rickshaw')}
              className="min-h-[38px] rounded-lg bg-[#161d2f] px-2.5 py-1.5 text-xs font-semibold text-yellow-300 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              Rickshaw
            </button>

            <button
              type="button"
              onClick={cycleCamera}
              className="flex min-h-[38px] items-center gap-1 rounded-lg bg-[#161d2f] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              <Camera className="h-3.5 w-3.5 text-slate-400" />
              {camLabel}
            </button>

            <button
              type="button"
              onClick={cycleTime}
              className="flex min-h-[38px] items-center gap-1 rounded-lg bg-[#161d2f] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              <Sun className="h-3.5 w-3.5 text-amber-400" />
              {timeLabel}
            </button>

            <button
              type="button"
              onClick={cycleRadio}
              className="flex min-h-[38px] items-center gap-1 rounded-lg bg-[#161d2f] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              <Radio className="h-3.5 w-3.5 text-emerald-400" />
              {radioLabel}
            </button>

            <button
              type="button"
              onClick={() => setChatOpen((v) => !v)}
              className={`flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                chatOpen
                  ? 'bg-emerald-700 text-white'
                  : 'bg-[#161d2f] text-slate-200 hover:bg-[#1f2942]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Chat
            </button>

            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="flex min-h-[38px] items-center gap-1 rounded-lg bg-[#161d2f] px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              <Trophy className="h-3.5 w-3.5" />
              Ranks
            </button>

            <button
              type="button"
              onClick={() => setTouchPadEnabled((v) => !v)}
              className={`flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                touchPadEnabled
                  ? 'bg-sky-700 text-white'
                  : 'bg-[#161d2f] text-slate-200 hover:bg-[#1f2942]'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              Touch Pad
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg bg-[#161d2f] text-slate-200 hover:bg-[#1f2942]"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              )}
            </button>
          </div>
        </div>
      )}

      {/* MOBILE / TOUCH MULTI-TOUCH GAMEPAD */}
      {touchPadEnabled && hud.phase === 'PLAYING' && (
        <MobileControls
          inVehicle={hud.inVehicle}
          nearVehicle={Boolean(hud.nearVehiclePrompt)}
          onVirtualKey={onVirtualKey}
          onVirtualShoot={onVirtualShoot}
          onToggleVehicle={onToggleVehicle}
          onHorn={onHorn}
          onCycleWeapon={onCycleWeapon}
        />
      )}

      {/* WASTED / BUSTED RECOVERY OVERLAY */}
      {(hud.phase === 'WASTED' || hud.phase === 'BUSTED') && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 sm:p-6">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-rose-500/40 bg-[#120d12] p-6 text-center shadow-2xl sm:p-8">
            <h2 className="font-display text-5xl font-bold tracking-wider text-rose-500 sm:text-6xl">
              {hud.phase}
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              {hud.phase === 'BUSTED'
                ? 'Sindh Police Mobile boxed you in.'
                : 'You were taken out on the streets of Karachi.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-4 text-xs text-slate-400 sm:gap-6">
              <span>Missions: {hud.missionsCompleted}</span>
              <span>·</span>
              <span>Snatchers Stopped: {hud.snatchersStopped}</span>
              <span>·</span>
              <span className="font-mono-num text-emerald-400">
                Rs. {hud.cash.toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onClick={onRespawn}
              className="mt-6 min-h-[48px] w-full rounded-xl bg-emerald-600 px-6 py-3 font-display text-lg font-bold tracking-wide text-white hover:bg-emerald-500 sm:w-auto whitespace-nowrap"
            >
              RESPAWN IN KARACHI
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
