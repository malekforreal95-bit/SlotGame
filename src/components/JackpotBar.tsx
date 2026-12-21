import { JackpotPools } from '../engine/types';

interface JackpotBarProps {
  jackpots: JackpotPools;
  isBonus: boolean;
}

const TIERS: Array<{
  key: keyof JackpotPools;
  label: string;
  accent: string;
  border: string;
}> = [
  { key: 'GRAND', label: 'GRAND', accent: 'from-amber-200 via-yellow-400 to-orange-500', border: 'border-amber-400/70' },
  { key: 'MAJOR', label: 'MAJOR', accent: 'from-fuchsia-200 via-fuchsia-400 to-pink-500', border: 'border-fuchsia-400/60' },
  { key: 'MINOR', label: 'MINOR', accent: 'from-sky-200 via-sky-400 to-blue-500', border: 'border-sky-400/50' },
  { key: 'MINI', label: 'MINI', accent: 'from-purple-200 via-purple-300 to-violet-400', border: 'border-purple-400/45' },
];

export function JackpotBar({ jackpots, isBonus }: JackpotBarProps) {
  return (
    <div
      className="grid w-full max-w-4xl grid-cols-4 gap-1.5 sm:gap-2.5"
      aria-label="Virtual Jackpot Pools"
    >
      {TIERS.map(({ key, label, accent, border }) => (
        <div
          key={key}
          className={`flex flex-col items-center justify-center rounded-lg border ${border} ${
            isBonus
              ? 'bg-gradient-to-b from-[#3d1145]/90 to-[#160521]/95'
              : 'bg-gradient-to-b from-[#210738]/90 to-[#0d0218]/95'
          } px-1.5 py-1 sm:px-3 sm:py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]`}
        >
          <span className={`bg-gradient-to-r ${accent} bg-clip-text text-[9px] sm:text-[10px] font-display font-bold tracking-[0.14em] text-transparent`}>
            {label}
          </span>
          <span className="font-mono text-[11px] sm:text-sm md:text-base font-bold tabular-nums tracking-tight text-amber-50">
            {jackpots[key].toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}
