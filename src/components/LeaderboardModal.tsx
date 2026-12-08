import { Trophy, X } from 'lucide-react';
import type { PlayerProfileRecord } from '../services/profileService';

interface LeaderboardModalProps {
  open: boolean;
  onClose: () => void;
  entries: PlayerProfileRecord[];
  loading: boolean;
  signedIn: boolean;
  onSignIn: () => void;
  currentUid?: string;
}

export function LeaderboardModal({
  open,
  onClose,
  entries,
  loading,
  signedIn,
  onSignIn,
  currentUid,
}: LeaderboardModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-white/15 bg-[#0f1320] text-slate-100 shadow-2xl">
        <div className="ajrak-strip h-1.5 w-full" />
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-xl font-bold tracking-wide text-white">
              Sindh & Pakistan Leaderboard
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close leaderboard"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-6">
          {!signedIn ? (
            <div className="rounded-lg border border-white/10 bg-[#151a2b] p-5 text-center">
              <p className="text-sm text-slate-300">
                Sign in with Google to save your PKR career balance, completed missions, and rank on
                the shared Sindh leaderboard.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="mt-4 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 whitespace-nowrap"
              >
                Sign in with Google
              </button>
            </div>
          ) : loading ? (
            <p className="py-8 text-center text-sm text-slate-400">Loading Karachi legends...</p>
          ) : entries.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              No ranked drivers yet. Complete a mission to claim Rank 1 in Sindh!
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs font-medium text-slate-400">
                  <th className="pb-2.5 pr-3">Rank</th>
                  <th className="pb-2.5 pr-3">Callsign</th>
                  <th className="pb-2.5 pr-3 text-right">Missions</th>
                  <th className="pb-2.5 pr-3 text-right">Takedowns</th>
                  <th className="pb-2.5 text-right">Cash (PKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {entries.map((entry, idx) => {
                  const isMe = entry.uid === currentUid;
                  return (
                    <tr
                      key={entry.uid}
                      className={isMe ? 'bg-emerald-950/40 text-white' : 'text-slate-200'}
                    >
                      <td className="py-2.5 pr-3 font-mono-num text-amber-400">#{idx + 1}</td>
                      <td className="py-2.5 pr-3 font-semibold">
                        <span
                          className="mr-2 inline-block h-2.5 w-2.5 rounded-sm align-middle"
                          style={{ backgroundColor: entry.accentColor }}
                        />
                        {entry.callsign}
                        {isMe ? ' (You)' : ''}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-num text-slate-300">
                        {entry.missionsCompleted}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-num text-slate-300">
                        {entry.takedowns}
                      </td>
                      <td className="py-2.5 text-right font-mono-num font-bold text-emerald-400">
                        Rs. {entry.cash.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
