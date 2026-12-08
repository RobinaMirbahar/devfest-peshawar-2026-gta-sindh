import { LogIn, LogOut, Trophy, Users } from 'lucide-react';
import type { RoomSummary } from '../types/game';

interface TitleOverlayProps {
  callsign: string;
  onCallsignChange: (value: string) => void;
  accentColor: string;
  onAccentColorChange: (hex: string) => void;
  roomId: string;
  onRoomChange: (roomId: string) => void;
  rooms: RoomSummary[];
  userEmail: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenLeaderboard: () => void;
  onStartGame: () => void;
  wsConnected: boolean;
  onlineCount: number;
}

const ACCENT_SWATCHES = [
  { hex: '#059669', name: 'Pakistan Emerald' },
  { hex: '#9b222a', name: 'Sindh Ajrak Red' },
  { hex: '#d97706', name: 'Marigold Truck Gold' },
  { hex: '#0284c7', name: 'Arabian Sea Blue' },
  { hex: '#e11d48', name: 'Clifton Sunset' },
];

export function TitleOverlay({
  callsign,
  onCallsignChange,
  accentColor,
  onAccentColorChange,
  roomId,
  onRoomChange,
  rooms,
  userEmail,
  onSignIn,
  onSignOut,
  onOpenLeaderboard,
  onStartGame,
  wsConnected,
  onlineCount,
}: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-gradient-to-t from-[#07090f]/95 via-[#07090f]/55 to-[#07090f]/35 p-6">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-white/15 bg-[#0c101b]/95 shadow-2xl">
        <div className="ajrak-strip h-2 w-full" />

        <div className="p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-wider text-amber-400">
                Sindh &amp; Karachi Open-World Multiplayer
              </p>
              <h1
                className="font-display mt-1 text-5xl font-bold tracking-tight text-white"
                style={{ textWrap: 'balance' }}
              >
                VICE BAY: SINDH EDITION
              </h1>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-300">
                Drive Pakistani Jingle Trucks, Chingchi Rickshaws, and Indus GT supercars from
                Saddar Empress Clock Tower and Mazar Park down to Clifton Seaview with live players.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#141a2b] px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-[#1c243b] whitespace-nowrap"
              >
                <Trophy className="h-4 w-4" />
                Leaderboard
              </button>
              {userEmail ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#141a2b] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-[#1c243b] whitespace-nowrap"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/70 whitespace-nowrap"
                >
                  <LogIn className="h-4 w-4" />
                  Google Save
                </button>
              )}
            </div>
          </div>

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="callsign-input"
                className="block text-xs font-semibold text-slate-300"
              >
                Driver Callsign
              </label>
              <input
                id="callsign-input"
                type="text"
                maxLength={24}
                value={callsign}
                onChange={(e) => onCallsignChange(e.target.value)}
                placeholder="KarachiAce"
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#141928] px-3.5 py-2.5 text-sm font-medium text-white outline-none focus:border-emerald-500"
              />

              <div className="mt-3">
                <span className="block text-xs font-semibold text-slate-300">
                  Jacket &amp; Radar Accent
                </span>
                <div className="mt-2 flex items-center gap-2.5">
                  {ACCENT_SWATCHES.map((swatch) => (
                    <button
                      key={swatch.hex}
                      type="button"
                      title={swatch.name}
                      onClick={() => onAccentColorChange(swatch.hex)}
                      className={`h-7 w-7 rounded-md border-2 transition-transform ${
                        accentColor === swatch.hex
                          ? 'scale-110 border-white'
                          : 'border-transparent opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="room-select"
                className="block text-xs font-semibold text-slate-300"
              >
                Multiplayer Server Room
              </label>
              <select
                id="room-select"
                value={roomId}
                onChange={(e) => onRoomChange(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#141928] px-3.5 py-2.5 text-sm font-medium text-white outline-none focus:border-emerald-500"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label} ({r.playerCount} online)
                  </option>
                ))}
              </select>

              <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
                <Users className="h-3.5 w-3.5 text-emerald-400" />
                <span>{wsConnected ? 'Multiplayer Ready' : 'Connecting to Karachi server'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-slate-200">{onlineCount + 1} in room</span>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-1.5 border-t border-white/10 pt-5 text-xs text-slate-300 sm:grid-cols-4">
            <div>
              <span className="font-mono-num font-bold text-amber-300">WASD</span> Move / Drive
            </div>
            <div>
              <span className="font-mono-num font-bold text-amber-300">F / E</span> Hijack / Exit
            </div>
            <div>
              <span className="font-mono-num font-bold text-amber-300">SPACE</span> Drift / Jump
            </div>
            <div>
              <span className="font-mono-num font-bold text-amber-300">G</span> Desi Truck Horn
            </div>
            <div>
              <span className="font-mono-num font-bold text-amber-300">CLICK / J</span> Shoot
            </div>
            <div>
              <span className="font-mono-num font-bold text-amber-300">1 / 2 / 3</span> Weapons
            </div>
            <div>
              <span className="font-mono-num font-bold text-amber-300">C</span> Camera View
            </div>
            <div>
              <span className="font-mono-num font-bold text-amber-300">M</span> Start Mission
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-400">
              {userEmail
                ? `Cloud save active (${userEmail})`
                : 'Playing as guest · Sign in anytime to save to leaderboard'}
            </div>
            <button
              type="button"
              onClick={onStartGame}
              className="rounded-xl bg-emerald-600 px-8 py-3 font-display text-xl font-bold tracking-wide text-white shadow-lg transition-colors hover:bg-emerald-500 whitespace-nowrap"
            >
              PLAY KARACHI MULTIPLAYER
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
