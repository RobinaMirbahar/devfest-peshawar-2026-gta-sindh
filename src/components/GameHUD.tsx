import {
  Camera,
  ChevronDown,
  ChevronUp,
  Flag,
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
import { useState, type FormEvent } from 'react';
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
  roomId: string;
  onlineCount: number;
  chatMessages: ChatMessageItem[];
  onSendChat: (text: string) => void;
  onChatFocusChange: (focused: boolean) => void;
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
  roomId,
  onlineCount,
  chatMessages,
  onSendChat,
  onChatFocusChange,
}: GameHUDProps) {
  const [dockOpen, setDockOpen] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim()) return;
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
      {/* TOP-LEFT: Compact Brand + Active Mission Objective */}
      <div className="pointer-events-none absolute left-4 top-4 flex flex-col gap-2">
        <div className="overflow-hidden rounded-xl border border-white/15 bg-[#0b0f19]/90 px-4 py-2.5">
          <div className="flex items-center gap-3 text-xs text-slate-300">
            <span className="font-display text-lg font-bold tracking-wide text-white">
              VICE BAY · SINDH
            </span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="flex items-center gap-1 text-emerald-400 font-medium">
              <Users className="h-3.5 w-3.5" />
              {onlineCount + 1} in {roomId}
            </span>
          </div>
          <div className="ajrak-strip mt-1.5 h-1 w-full rounded-full" />
        </div>

        {hud.activeMission && (
          <div className="max-w-xs rounded-xl border border-amber-400/40 bg-[#12101a]/92 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-bold tracking-wide text-amber-300">
                {hud.activeMission.title}
              </span>
              <span className="font-mono-num text-xs font-bold text-amber-200">
                {hud.activeMission.timeLeft}s
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-200">{hud.activeMission.objective}</p>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>{hud.activeMission.progressText}</span>
              <span className="font-mono-num font-semibold text-emerald-400">
                Rs. {hud.activeMission.reward.toLocaleString()}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* TOP-RIGHT: Classic Crisp GTA Status Stack */}
      <div className="pointer-events-none absolute right-4 top-4 flex flex-col items-end gap-2">
        <div className="rounded-xl border border-white/15 bg-[#0b0f19]/90 px-4 py-3 text-right">
          <div className="font-mono-num text-2xl font-bold tracking-tight text-emerald-400">
            Rs. {hud.cash.toLocaleString()}
          </div>

          {/* 5 Sindh Police Wanted Stars */}
          <div className="mt-1.5 flex items-center justify-end gap-1" aria-label={`Wanted level ${hud.wantedStars} of 5`}>
            {[1, 2, 3, 4, 5].map((starIdx) => {
              const active = starIdx <= hud.wantedStars;
              return (
                <Star
                  key={starIdx}
                  className={`h-4 w-4 ${
                    active ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
                  }`}
                />
              );
            })}
          </div>

          {/* Health & Armor Bars with Explicit Numeric Labels */}
          <div className="mt-2.5 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-end gap-2">
              <span className="font-mono-num text-slate-300">HP {hud.health}</span>
              <div className="h-2 w-28 overflow-hidden rounded-sm bg-slate-800">
                <div
                  className="h-full bg-rose-500 transition-transform origin-left"
                  style={{ width: `${Math.max(0, Math.min(100, hud.health))}%` }}
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <span className="font-mono-num text-slate-300">ARM {hud.armor}</span>
              <div className="h-2 w-28 overflow-hidden rounded-sm bg-slate-800">
                <div
                  className="h-full bg-sky-500 transition-transform origin-left"
                  style={{ width: `${Math.max(0, Math.min(100, hud.armor))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Active Weapon / Vehicle Speed */}
          <div className="mt-2 border-t border-white/10 pt-2 text-xs text-slate-300">
            {hud.inVehicle ? (
              <div className="flex items-center justify-end gap-2">
                <span className="font-semibold text-white">{hud.vehicleName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {hud.speedKmh} KM/H
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2">
                <span className="font-semibold text-white">{WEAPON_LABELS[hud.weapon]}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-amber-300">
                  {hud.weapon === 'pistol' ? 'INF' : hud.ammo}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CENTER-TOP NOTIFICATION BANNER */}
      {hud.bannerText && hud.phase === 'PLAYING' && (
        <div className="pointer-events-none absolute left-1/2 top-5 -translate-x-1/2 text-center">
          <div
            className={`rounded-xl border px-5 py-2.5 shadow-xl ${
              hud.bannerTone === 'crimson'
                ? 'border-rose-500/50 bg-[#1c0d12]/95 text-rose-200'
                : hud.bannerTone === 'emerald'
                  ? 'border-emerald-500/50 bg-[#0b1b15]/95 text-emerald-200'
                  : 'border-amber-400/50 bg-[#1a150b]/95 text-amber-200'
            }`}
          >
            <div className="font-display text-lg font-bold tracking-wide">{hud.bannerText}</div>
            {hud.bannerSubtext && (
              <div className="text-xs text-slate-200">{hud.bannerSubtext}</div>
            )}
          </div>
        </div>
      )}

      {/* VEHICLE ENTRY PROMPT */}
      {hud.nearVehiclePrompt && hud.phase === 'PLAYING' && (
        <div className="pointer-events-none absolute bottom-28 left-1/2 -translate-x-1/2 rounded-lg border border-emerald-400/40 bg-[#0b131d]/92 px-4 py-2 text-xs font-semibold text-emerald-300">
          {hud.nearVehiclePrompt}
        </div>
      )}

      {/* BOTTOM-LEFT: Live Radar Minimap */}
      <div className="absolute bottom-4 left-4">
        <MinimapCanvas
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          playerRotY={hud.playerRotY}
          blips={hud.blips}
          district={hud.district}
        />
      </div>

      {/* LIVE MULTIPLAYER CITY CHAT DRAWER (Bottom-Right when toggled open) */}
      {chatOpen && (
        <div className="pointer-events-auto absolute bottom-20 right-4 flex w-80 flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0c101b]/95 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2 text-xs font-semibold text-slate-200">
            <span>Karachi Radio Chat · {roomId}</span>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              className="text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>
          <div className="h-44 space-y-1.5 overflow-y-auto px-3.5 py-2.5 text-xs">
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
          <form onSubmit={handleChatSubmit} className="flex border-t border-white/10 p-2 gap-1.5">
            <input
              type="text"
              maxLength={140}
              value={chatDraft}
              onFocus={() => onChatFocusChange(true)}
              onBlur={() => onChatFocusChange(false)}
              onChange={(e) => setChatDraft(e.target.value)}
              placeholder="Message room..."
              className="flex-1 rounded-md border border-white/15 bg-[#141a2b] px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="rounded-md bg-emerald-600 px-2.5 py-1.5 text-white hover:bg-emerald-500"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* COLLAPSIBLE BOTTOM-CENTER CONTROL DOCK (Zero Viewport Occlusion) */}
      <div className="pointer-events-auto absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="mb-1 flex items-center gap-1 rounded-t-lg border border-b-0 border-white/15 bg-[#0c101b]/92 px-3 py-1 text-[11px] font-semibold text-slate-300 hover:text-white whitespace-nowrap"
        >
          {dockOpen ? (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Hide Controls
            </>
          ) : (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Show Controls
            </>
          )}
        </button>

        {dockOpen && (
          <div className="flex max-w-[92vw] flex-wrap items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#0c101b]/92 px-3 py-2 shadow-2xl">
            <button
              type="button"
              onClick={onStartMission}
              className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              <Flag className="h-3.5 w-3.5" />
              Mission
            </button>

            <button
              type="button"
              onClick={() => onSpawnRide('jingle_truck')}
              className="flex items-center gap-1.5 rounded-lg bg-[#161d2f] px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              <Truck className="h-3.5 w-3.5" />
              Jingle Truck
            </button>

            <button
              type="button"
              onClick={() => onSpawnRide('rickshaw')}
              className="rounded-lg bg-[#161d2f] px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              Rickshaw
            </button>

            <button
              type="button"
              onClick={() => onSpawnRide('indus_gt')}
              className="rounded-lg bg-[#161d2f] px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              Indus GT
            </button>

            <button
              type="button"
              onClick={cycleCamera}
              className="flex items-center gap-1.5 rounded-lg bg-[#161d2f] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              <Camera className="h-3.5 w-3.5 text-slate-400" />
              {camLabel}
            </button>

            <button
              type="button"
              onClick={cycleTime}
              className="flex items-center gap-1.5 rounded-lg bg-[#161d2f] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              <Sun className="h-3.5 w-3.5 text-amber-400" />
              {timeLabel}
            </button>

            <button
              type="button"
              onClick={cycleRadio}
              className="flex items-center gap-1.5 rounded-lg bg-[#161d2f] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              <Radio className="h-3.5 w-3.5 text-emerald-400" />
              {radioLabel}
            </button>

            <button
              type="button"
              onClick={() => setChatOpen((v) => !v)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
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
              className="flex items-center gap-1.5 rounded-lg bg-[#161d2f] px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-[#1f2942] whitespace-nowrap shrink-0"
            >
              <Trophy className="h-3.5 w-3.5" />
              Ranks
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="rounded-lg bg-[#161d2f] p-1.5 text-slate-200 hover:bg-[#1f2942]"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
            </button>
          </div>
        )}
      </div>

      {/* WASTED / BUSTED RECOVERY OVERLAY */}
      {(hud.phase === 'WASTED' || hud.phase === 'BUSTED') && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-6">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-rose-500/40 bg-[#120d12] p-8 text-center shadow-2xl">
            <h2 className="font-display text-6xl font-bold tracking-wider text-rose-500">
              {hud.phase}
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              {hud.phase === 'BUSTED'
                ? 'Sindh Police Mobile boxed you in.'
                : 'You were taken out on the streets of Karachi.'}
            </p>
            <div className="mt-5 flex justify-center gap-6 text-xs text-slate-400">
              <span>Missions: {hud.missionsCompleted}</span>
              <span>·</span>
              <span>Takedowns: {hud.takedowns}</span>
              <span>·</span>
              <span className="font-mono-num text-emerald-400">Rs. {hud.cash.toLocaleString()}</span>
            </div>
            <button
              type="button"
              onClick={onRespawn}
              className="mt-6 rounded-xl bg-emerald-600 px-8 py-3 font-display text-lg font-bold tracking-wide text-white hover:bg-emerald-500 whitespace-nowrap"
            >
              RESPAWN AT SHAHRAH-E-FAISAL
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
