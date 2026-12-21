import { useState } from 'react';
import { X } from 'lucide-react';
import {
  BONUS_TRIGGER_MIN_COUNT,
  FREE_SPINS_AWARDED,
  LINE_PAYTABLE,
  PAYLINE_COUNT,
  SCATTER_PAYTABLE,
} from '../engine/PaytableManager';
import { MULTIPLIER_TABLE } from '../engine/MultiplierEngine';
import { PAYLINES, PAYLINE_COLORS } from '../engine/PaylineEngine';
import { SYMBOL_DEFINITIONS } from '../engine/SymbolManager';
import { SymbolId } from '../engine/types';
import { SymbolGraphic } from './SymbolGraphic';

interface PaytableModalProps {
  bet: number;
  onClose: () => void;
}

type TabId = 'SYMBOLS' | 'BONUS' | 'PAYLINES';

export function PaytableModal({ bet, onClose }: PaytableModalProps) {
  const [tab, setTab] = useState<TabId>('SYMBOLS');
  const lineBet = bet / PAYLINE_COUNT;

  const lineEntries = Object.entries(LINE_PAYTABLE) as Array<
    [SymbolId, { 3: number; 4: number; 5: number }]
  >;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Paytable and Game Rules"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-amber-400/55 bg-gradient-to-b from-[#1f0636] to-[#0c0216] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-amber-400/20 px-5 py-4">
          <h2 className="velora-gold-text font-display text-xl sm:text-2xl font-black tracking-wide">
            PAYTABLE &amp; RULES
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close paytable"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-amber-400/30 text-amber-100 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-purple-500/20 px-5 py-2.5">
          {([
            ['SYMBOLS', 'Symbol Payouts'],
            ['BONUS', 'Bonus & Multipliers'],
            ['PAYLINES', '25 Paylines'],
          ] as Array<[TabId, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`cursor-pointer rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'bg-amber-400 text-[#220a02]'
                  : 'bg-white/5 text-purple-100/80 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Scrollable body */}
        <div className="velora-scroll flex-1 overflow-y-auto p-5 text-sm text-purple-100/90">
          {tab === 'SYMBOLS' && (
            <div className="space-y-5">
              <p className="text-xs text-amber-200/80">
                Payouts shown below reflect your current total bet of{' '}
                <strong className="font-mono tabular-nums text-white">{bet.toLocaleString()}</strong>{' '}
                virtual credits ({lineBet.toFixed(0)} per payline across {PAYLINE_COUNT} active paylines).
              </p>

              {/* Special symbols summary */}
              <div className="grid gap-3 sm:grid-cols-3">
                {[SymbolId.WILD, SymbolId.SCATTER, SymbolId.BONUS].map((symId) => {
                  const def = SYMBOL_DEFINITIONS[symId];
                  return (
                    <div
                      key={symId}
                      className="flex items-start gap-3 rounded-xl border border-amber-400/25 bg-black/35 p-3"
                    >
                      <div className="h-14 w-14 shrink-0">
                        <SymbolGraphic symbolId={symId} size="compact" className="h-full w-full" />
                      </div>
                      <div>
                        <div className="font-display text-sm font-bold text-amber-300">
                          {def.name}
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-purple-100/75">
                          {def.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Scatter pays */}
              <div className="rounded-xl border border-fuchsia-400/25 bg-black/30 p-3.5">
                <div className="font-display text-sm font-bold text-fuchsia-300">
                  Scatter Payouts (Anywhere on Grid · × Total Bet)
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center font-mono text-xs sm:text-sm tabular-nums">
                  {([3, 4, 5] as const).map((cnt) => (
                    <div key={cnt} className="rounded-lg bg-white/5 py-2">
                      <span className="text-purple-200/75">{cnt}× Scatter: </span>
                      <strong className="text-yellow-300">
                        {(SCATTER_PAYTABLE[cnt] * bet).toLocaleString()}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>

              {/* Regular & Wild paytable grid */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                {lineEntries.map(([symId, payouts]) => {
                  const def = SYMBOL_DEFINITIONS[symId];
                  return (
                    <div
                      key={symId}
                      className="flex items-center gap-3 rounded-xl border border-purple-500/20 bg-black/30 p-2.5"
                    >
                      <div className="h-14 w-14 shrink-0">
                        <SymbolGraphic symbolId={symId} size="compact" className="h-full w-full" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="truncate font-display text-sm font-bold text-amber-200">
                          {def.name}
                        </div>
                        <div className="mt-1 grid grid-cols-3 gap-1 font-mono text-xs tabular-nums">
                          <div>
                            <span className="text-purple-300/65">5× </span>
                            <strong className="text-yellow-300">
                              {Math.round(lineBet * payouts[5]).toLocaleString()}
                            </strong>
                          </div>
                          <div>
                            <span className="text-purple-300/65">4× </span>
                            <strong className="text-amber-100">
                              {Math.round(lineBet * payouts[4]).toLocaleString()}
                            </strong>
                          </div>
                          <div>
                            <span className="text-purple-300/65">3× </span>
                            <strong className="text-purple-100">
                              {Math.round(lineBet * payouts[3]).toLocaleString()}
                            </strong>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'BONUS' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-amber-400/35 bg-black/35 p-4">
                <h3 className="font-display text-base font-bold text-amber-300">
                  Bonus Activation Rule
                </h3>
                <p className="mt-1.5 leading-relaxed text-purple-100/85">
                  Landing at least <strong>{BONUS_TRIGGER_MIN_COUNT} BONUS or SCATTER symbols</strong>{' '}
                  anywhere across the 15 visible reel positions in a single completed spin activates
                  the Bonus Round with exactly <strong>{FREE_SPINS_AWARDED} Free Spins</strong>.
                  Symbols do not need to sit on a payline, and counts never carry across separate spins.
                </p>
                <p className="mt-2 leading-relaxed text-purple-100/80">
                  During Bonus Mode, no virtual credits are deducted, your triggering bet is locked,
                  and winnings accumulate separately until all 15 Free Spins complete—then are added
                  to your virtual balance strictly once.
                </p>
              </div>

              <div className="rounded-xl border border-purple-500/25 bg-black/35 p-4">
                <h3 className="font-display text-base font-bold text-fuchsia-300">
                  Multiplier Probability Table (Exact Unbiased Distribution)
                </h3>
                <p className="mt-1 text-xs text-purple-200/75">
                  Selected independently for each Free Spin via Web Crypto CSPRNG rejection sampling.
                  Never altered by balance, win/loss history, or spin count.
                </p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-purple-500/25 text-amber-200/85">
                        <th className="py-2 pr-4 font-semibold">Multiplier</th>
                        <th className="py-2 pr-4 font-semibold">Probability</th>
                        <th className="py-2 font-semibold">Rarity Tier</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-purple-500/15 font-mono tabular-nums">
                      {MULTIPLIER_TABLE.map((row) => (
                        <tr key={row.value}>
                          <td className="py-2 pr-4 font-display font-bold text-yellow-300">
                            {row.label}
                          </td>
                          <td className="py-2 pr-4 text-white">{row.probabilityPercent}%</td>
                          <td className="py-2 font-sans text-purple-100/80">{row.rarity}</td>
                        </tr>
                      ))}
                      <tr className="border-t border-amber-400/35 font-bold text-amber-200">
                        <td className="py-2 pr-4 font-sans">Total</td>
                        <td className="py-2 pr-4">100%</td>
                        <td className="py-2 font-sans">Verified Exact</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-xl border border-purple-500/25 bg-black/35 p-4">
                <h3 className="font-display text-base font-bold text-amber-300">
                  Calculation Order
                </h3>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs sm:text-sm text-purple-100/85">
                  <li>Generate the 5×3 reel result using Web Crypto CSPRNG before animation begins.</li>
                  <li>Evaluate each of the 25 paylines left-to-right (highest single interpretation per line).</li>
                  <li>Evaluate SCATTER credit payouts anywhere on the grid (3+ SCATTER symbols).</li>
                  <li>Sum line payouts + scatter payout to get Base Spin Win.</li>
                  <li>
                    In Bonus Mode only: roll one independent multiplier and apply it once
                    (if Base Spin Win is 0, final payout remains 0).
                  </li>
                  <li>Evaluate eligible virtual Jackpot award if symbol/multiplier condition is met.</li>
                </ol>
              </div>
            </div>
          )}

          {tab === 'PAYLINES' && (
            <div className="space-y-4">
              <p className="text-xs text-purple-200/80">
                All 25 paylines are active on every spin and pay strictly left-to-right starting on
                Reel 1. Wild substitutes for all regular symbols on paylines (never Scatter or Bonus).
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {PAYLINES.map((pattern, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-purple-500/20 bg-black/35 p-2 text-center"
                  >
                    <div className="mb-1.5 text-[11px] font-semibold text-amber-200">
                      Line {idx + 1}
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {[0, 1, 2].map((row) =>
                        [0, 1, 2, 3, 4].map((reel) => {
                          const active = pattern[reel] === row;
                          return (
                            <span
                              key={`${reel}-${row}`}
                              className="h-2.5 w-full rounded-[2px]"
                              style={{
                                backgroundColor: active
                                  ? PAYLINE_COLORS[idx % PAYLINE_COLORS.length]
                                  : 'rgba(255,255,255,0.08)',
                              }}
                            />
                          );
                        }),
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
