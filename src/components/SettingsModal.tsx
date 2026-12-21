import { X, RotateCcw, Coins } from 'lucide-react';
import { EngineSnapshot } from '../engine/types';
import { MULTIPLIER_TABLE } from '../engine/MultiplierEngine';

interface SettingsModalProps {
  snapshot: EngineSnapshot;
  onClose: () => void;
  onToggleMute: () => void;
  onMusicVolume: (val: number) => void;
  onSfxVolume: (val: number) => void;
  onToggleTurbo: () => void;
  onSetAutoCount: (count: number) => void;
  onRefillBalance: () => void;
  onResetSession: () => void;
}

const AUTO_COUNTS = [10, 25, 50, 100];

export function SettingsModal({
  snapshot,
  onClose,
  onToggleMute,
  onMusicVolume,
  onSfxVolume,
  onToggleTurbo,
  onSetAutoCount,
  onRefillBalance,
  onResetSession,
}: SettingsModalProps) {
  const { sound, turbo, stats, history, freeSpins } = snapshot;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and Statistics"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-amber-400/55 bg-gradient-to-b from-[#1f0636] to-[#0c0216] shadow-2xl">
        <div className="flex items-center justify-between border-b border-amber-400/20 px-5 py-4">
          <h2 className="velora-gold-text font-display text-xl font-black tracking-wide">
            SETTINGS &amp; STATS
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-amber-400/30 text-amber-100 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="velora-scroll flex-1 space-y-5 overflow-y-auto p-5 text-sm text-purple-100">
          {/* Audio controls */}
          <section className="space-y-3 rounded-xl border border-purple-500/20 bg-black/30 p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-amber-300">Audio</h3>
              <button
                type="button"
                onClick={onToggleMute}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  sound.muted ? 'bg-rose-500/30 text-rose-200' : 'bg-amber-400/25 text-amber-200'
                }`}
              >
                {sound.muted ? 'Muted' : 'Active'}
              </button>
            </div>

            <label className="block">
              <div className="mb-1 flex justify-between text-xs text-purple-200/80">
                <span>Music Volume</span>
                <span className="font-mono tabular-nums">{Math.round(sound.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={sound.musicVolume}
                onChange={(e) => onMusicVolume(Number(e.target.value))}
                className="w-full accent-amber-400"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between text-xs text-purple-200/80">
                <span>Sound Effects Volume</span>
                <span className="font-mono tabular-nums">{Math.round(sound.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={sound.sfxVolume}
                onChange={(e) => onSfxVolume(Number(e.target.value))}
                className="w-full accent-fuchsia-400"
              />
            </label>
          </section>

          {/* Gameplay preferences */}
          <section className="space-y-3 rounded-xl border border-purple-500/20 bg-black/30 p-4">
            <h3 className="font-display text-sm font-bold text-amber-300">Gameplay</h3>
            <div className="flex items-center justify-between">
              <span className="text-xs sm:text-sm">Turbo Reel Speed</span>
              <button
                type="button"
                onClick={onToggleTurbo}
                className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                  turbo ? 'bg-amber-400 text-[#220a02]' : 'bg-white/10 text-purple-100'
                }`}
              >
                {turbo ? 'On' : 'Off'}
              </button>
            </div>
            <div>
              <div className="mb-1.5 text-xs text-purple-200/80">Default Auto Spin Count</div>
              <div className="grid grid-cols-4 gap-2">
                {AUTO_COUNTS.map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => onSetAutoCount(count)}
                    className="cursor-pointer rounded-lg border border-amber-400/30 bg-white/5 py-1.5 font-mono text-xs font-bold tabular-nums hover:border-amber-300"
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Session statistics */}
          <section className="space-y-3 rounded-xl border border-purple-500/20 bg-black/30 p-4">
            <h3 className="font-display text-sm font-bold text-amber-300">Session Statistics</h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 text-center">
              <div className="rounded-lg bg-white/5 p-2.5">
                <div className="text-[11px] text-purple-200/70">Spins</div>
                <div className="font-mono text-base font-bold tabular-nums">{stats.totalSpins}</div>
              </div>
              <div className="rounded-lg bg-white/5 p-2.5">
                <div className="text-[11px] text-purple-200/70">Free Spins</div>
                <div className="font-mono text-base font-bold tabular-nums">{stats.totalFreeSpinsPlayed}</div>
              </div>
              <div className="rounded-lg bg-white/5 p-2.5">
                <div className="text-[11px] text-purple-200/70">Bonus Rounds</div>
                <div className="font-mono text-base font-bold tabular-nums text-fuchsia-300">
                  {stats.bonusRoundsTriggered}
                </div>
              </div>
              <div className="rounded-lg bg-white/5 p-2.5">
                <div className="text-[11px] text-purple-200/70">Total Wagered</div>
                <div className="font-mono text-base font-bold tabular-nums">
                  {stats.totalWagered.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg bg-white/5 p-2.5">
                <div className="text-[11px] text-purple-200/70">Total Won</div>
                <div className="font-mono text-base font-bold tabular-nums text-yellow-300">
                  {stats.totalWon.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg bg-white/5 p-2.5">
                <div className="text-[11px] text-purple-200/70">Biggest Win</div>
                <div className="font-mono text-base font-bold tabular-nums text-amber-300">
                  {stats.biggestWin.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="pt-1">
              <div className="mb-1.5 text-[11px] text-purple-200/75">Multiplier Hits Observed</div>
              <div className="grid grid-cols-7 gap-1 text-center font-mono text-[11px] tabular-nums">
                {MULTIPLIER_TABLE.map((m) => (
                  <div key={m.value} className="rounded bg-white/5 py-1.5">
                    <div className="text-amber-300 font-bold">{m.label}</div>
                    <div>{stats.multiplierHits[m.value] ?? 0}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Recent win history */}
          <section className="space-y-2 rounded-xl border border-purple-500/20 bg-black/30 p-4">
            <h3 className="font-display text-sm font-bold text-amber-300">Recent Spin History</h3>
            {history.length === 0 ? (
              <p className="text-xs text-purple-200/60">No spins recorded yet.</p>
            ) : (
              <div className="max-h-40 overflow-y-auto velora-scroll divide-y divide-purple-500/15 font-mono text-xs tabular-nums">
                {history.slice(0, 15).map((entry) => (
                  <div key={entry.spinId} className="flex items-center justify-between py-1.5">
                    <span className="text-purple-200/80">
                      {entry.isFreeSpin ? 'Free Spin' : `Bet ${entry.bet.toLocaleString()}`}
                      {entry.multiplier ? ` · X${entry.multiplier}` : ''}
                      {entry.triggeredBonus ? ' · BONUS' : ''}
                    </span>
                    <span
                      className={entry.finalWin > 0 ? 'font-bold text-yellow-300' : 'text-purple-300/45'}
                    >
                      {entry.finalWin > 0 ? `+${entry.finalWin.toLocaleString()}` : '0'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Virtual credit controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onRefillBalance}
              disabled={freeSpins.active}
              className="flex cursor-pointer items-center gap-2 rounded-xl border border-amber-400/45 bg-amber-500/20 px-4 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/30 disabled:opacity-40"
            >
              <Coins className="h-4 w-4" />
              <span>Refill Virtual Credits</span>
            </button>

            <button
              type="button"
              onClick={onResetSession}
              disabled={freeSpins.active}
              className="flex cursor-pointer items-center gap-2 rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reset Save Data</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
