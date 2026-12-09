import { Check, LogIn, LogOut, MapPin, Share2, ShieldCheck, Trophy, Users } from 'lucide-react';
import { useState } from 'react';
import { KARACHI_ZONES, type KarachiZoneId, type RoomSummary } from '../types/game';
import { KarachiGoogleMap } from './KarachiGoogleMap';

interface TitleOverlayProps {
  callsign: string;
  onCallsignChange: (value: string) => void;
  accentColor: string;
  onAccentColorChange: (hex: string) => void;
  roomId: string;
  onRoomChange: (roomId: string) => void;
  rooms: RoomSummary[];
  selectedZoneId: KarachiZoneId;
  onSelectZone: (zoneId: KarachiZoneId) => void;
  onDeployAtZone: (zoneId: KarachiZoneId, customLandmark?: string) => void;
  userEmail: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenLeaderboard: () => void;
  onStartMultiplayer: () => void;
  onStartSolo: () => void;
  wsConnected: boolean;
  onlineCount: number;
  authNotice?: string | null;
}

const ACCENT_SWATCHES = [
  { hex: '#059669', name: 'Pakistan Emerald' },
  { hex: '#9b222a', name: 'Sindh Ajrak Red' },
  { hex: '#d97706', name: 'Marigold Truck Gold' },
  { hex: '#0284c7', name: 'Arabian Sea Blue' },
  { hex: '#f1ede4', name: 'Classic Ivory Kameez' },
];

export function TitleOverlay({
  callsign,
  onCallsignChange,
  accentColor,
  onAccentColorChange,
  roomId,
  onRoomChange,
  rooms,
  selectedZoneId,
  onSelectZone,
  onDeployAtZone,
  userEmail,
  onSignIn,
  onSignOut,
  onOpenLeaderboard,
  onStartMultiplayer,
  onStartSolo,
  wsConnected,
  onlineCount,
  authNotice,
}: TitleOverlayProps) {
  const [mapExpanded, setMapExpanded] = useState(false);
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied' | 'shared'>('idle');
  const selectedZone = KARACHI_ZONES.find((z) => z.id === selectedZoneId) ?? KARACHI_ZONES[0];

  const handleShareRoom = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomId)}`;
    const activeRoom = rooms.find((r) => r.id === roomId);
    const shareText = `Join me in Vice Bay: Sindh & Peshawar (${activeRoom?.label ?? roomId})!`;

    // Prefer native share sheet on mobile touch devices when available
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (isTouch && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Vice Bay: Sindh & Peshawar',
          text: shareText,
          url: shareUrl,
        });
        setShareStatus('shared');
        window.setTimeout(() => setShareStatus('idle'), 2400);
        return;
      } catch {
        // User cancelled or share blocked in iframe; fall back to clipboard copy
      }
    }

    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        copied = true;
      } catch {
        // ignore
      }
    }

    if (copied) {
      setShareStatus('copied');
      window.setTimeout(() => setShareStatus('idle'), 2400);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-gradient-to-t from-[#07090f]/95 via-[#07090f]/60 to-[#07090f]/35 p-3 sm:p-5">
      <div className="max-h-[94dvh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/15 bg-[#0c101b]/95 shadow-2xl">
        <div className="ajrak-strip h-2 w-full shrink-0" />

        <div className="p-4 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wider text-amber-400">
                Sindh &amp; Peshawar Open-World Multiplayer · Live Google Maps
              </p>
              <h1
                className="font-display mt-1 text-3xl font-bold tracking-tight text-white sm:text-5xl"
                style={{ textWrap: 'balance' }}
              >
                VICE BAY: SINDH &amp; PESHAWAR
              </h1>
              <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-slate-300 sm:text-sm">
                Explore Karachi &amp; Peshawar in Shalwar Kameez + Sindhi Ajrak — drive W-11
                Minibuses, Peoples Red Buses, Green Line / Zu BRT, Honda CD-70 bikes &amp; Jingle
                Trucks from Bab-e-Khyber &amp; Qissa Khwani to Saddar &amp; Clifton Seaview.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#141a2b] px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-[#1c243b] whitespace-nowrap"
              >
                <Trophy className="h-4 w-4" />
                Leaderboard
              </button>
              {userEmail ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#141a2b] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-[#1c243b] whitespace-nowrap"
                >
                  <LogOut className="h-4 w-4" />
                  Switch / Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-950/70 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/80 whitespace-nowrap"
                >
                  <LogIn className="h-4 w-4" />
                  Sign In
                </button>
              )}
            </div>
          </div>

          {/* Interactive Sindh & Peshawar Google Maps / Earth Sector Selector */}
          <div className="mt-4 rounded-xl border border-white/10 bg-[#101625] p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <MapPin className="h-4 w-4 text-amber-400" />
                <span>Selected Zone: {selectedZone.name}</span>
              </div>
              <button
                type="button"
                onClick={() => setMapExpanded((v) => !v)}
                className="min-h-[34px] rounded-md border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 whitespace-nowrap"
              >
                {mapExpanded ? 'Hide Google Map' : 'Choose Sindh / Peshawar on Google Maps'}
              </button>
            </div>

            {!mapExpanded && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {KARACHI_ZONES.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => onSelectZone(z.id)}
                    className={`min-h-[32px] rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      z.id === selectedZoneId
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-white/10 bg-[#161d2f] text-slate-300 hover:text-white'
                    }`}
                  >
                    {z.shortName}
                  </button>
                ))}
              </div>
            )}

            {mapExpanded && (
              <div className="mt-3">
                <KarachiGoogleMap
                  selectedZoneId={selectedZoneId}
                  onSelectZone={onSelectZone}
                  onDeployAtZone={onDeployAtZone}
                  compact
                />
              </div>
            )}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 sm:gap-5">
            <div>
              <label
                htmlFor="callsign-input"
                className="block text-xs font-semibold text-slate-300"
              >
                Player Callsign (Saved to Your Account)
              </label>
              <input
                id="callsign-input"
                type="text"
                maxLength={24}
                value={callsign}
                onChange={(e) => onCallsignChange(e.target.value)}
                placeholder="KarachiAce"
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-white/15 bg-[#141928] px-3.5 py-2.5 text-sm font-medium text-white outline-none focus:border-emerald-500"
              />

              <div className="mt-3">
                <span className="block text-xs font-semibold text-slate-300">
                  Shalwar Kameez &amp; Radar Accent
                </span>
                <div className="mt-2 flex items-center gap-2.5">
                  {ACCENT_SWATCHES.map((swatch) => (
                    <button
                      key={swatch.hex}
                      type="button"
                      title={swatch.name}
                      onClick={() => onAccentColorChange(swatch.hex)}
                      className={`h-8 w-8 rounded-lg border-2 transition-transform sm:h-7 sm:w-7 ${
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
                Live Multiplayer Room (Own Account Required)
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <select
                  id="room-select"
                  value={roomId}
                  onChange={(e) => onRoomChange(e.target.value)}
                  className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-white/15 bg-[#141928] px-3 py-2.5 text-sm font-medium text-white outline-none focus:border-emerald-500"
                >
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label} ({r.playerCount} online)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleShareRoom}
                  title="Copy or share invite link for this room"
                  className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                    shareStatus !== 'idle'
                      ? 'border-emerald-400 bg-emerald-600 text-white'
                      : 'border-amber-400/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                  }`}
                >
                  {shareStatus !== 'idle' ? (
                    <>
                      <Check className="h-4 w-4" />
                      {shareStatus === 'shared' ? 'Shared!' : 'Copied!'}
                    </>
                  ) : (
                    <>
                      <Share2 className="h-4 w-4" />
                      Share Room
                    </>
                  )}
                </button>
              </div>

              <div className="mt-3 rounded-lg border border-white/10 bg-[#141a2b] px-3 py-2 text-xs">
                {userEmail ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-medium text-emerald-300 truncate">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span className="truncate">{userEmail}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 font-mono-num text-slate-200">
                      <Users className="h-3.5 w-3.5 text-emerald-400" />
                      {wsConnected ? `${onlineCount + 1} live` : 'Connecting'}
                    </span>
                  </div>
                ) : (
                  <p className="text-amber-300">
                    Each multiplayer player must sign in with their own Google account to join live rooms.
                  </p>
                )}
              </div>
            </div>
          </div>

          {authNotice && !userEmail && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-400/40 bg-amber-950/50 px-3.5 py-2.5 text-xs text-amber-200">
              <span>{authNotice}</span>
              <button
                type="button"
                onClick={onStartSolo}
                className="min-h-[36px] rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 whitespace-nowrap"
              >
                Continue Solo
              </button>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-xl border border-white/10 bg-[#101625]/90 px-3 py-2 text-[11px] text-slate-300">
            <span>
              <kbd className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white">
                WASD
              </kbd>{' '}
              Move
            </span>
            <span>
              <kbd className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                1-3
              </kbd>{' '}
              /{' '}
              <kbd className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                Q
              </kbd>{' '}
              Switch Gun
            </span>
            <span>
              <kbd className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
                Click
              </kbd>{' '}
              /{' '}
              <kbd className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
                J
              </kbd>{' '}
              Fire
            </span>
            <span>
              <kbd className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                F
              </kbd>{' '}
              Drive
            </span>
            <span>
              <kbd className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white">
                G
              </kbd>{' '}
              Horn
            </span>
            <span>
              <kbd className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white">
                M
              </kbd>{' '}
              Mission
            </span>
          </div>

          <div className="mt-4 flex flex-col-reverse items-stretch justify-between gap-3 border-t border-white/10 pt-4 sm:flex-row sm:items-center">
            {!userEmail ? (
              <>
                <button
                  type="button"
                  onClick={onStartSolo}
                  className="min-h-[44px] rounded-xl border border-white/15 bg-[#161d2f] px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-[#1f2942] hover:text-white whitespace-nowrap"
                >
                  Continue Solo Offline
                </button>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-7 py-3 font-display text-lg font-bold tracking-wide text-white shadow-lg transition-colors hover:bg-emerald-500 whitespace-nowrap"
                >
                  <LogIn className="h-5 w-5" />
                  SIGN IN WITH YOUR ACCOUNT FOR MULTIPLAYER
                </button>
              </>
            ) : (
              <>
                <div className="text-center text-xs text-slate-400 sm:text-left">
                  Signed in as <span className="font-semibold text-slate-200">{userEmail}</span> ·
                  Playing on your own account
                </div>
                <button
                  type="button"
                  onClick={onStartMultiplayer}
                  className="min-h-[48px] w-full rounded-xl bg-emerald-600 px-8 py-3 font-display text-xl font-bold tracking-wide text-white shadow-lg transition-colors hover:bg-emerald-500 active:scale-[0.99] sm:w-auto whitespace-nowrap"
                >
                  PLAY KARACHI MULTIPLAYER
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
