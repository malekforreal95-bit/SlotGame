import React from 'react';
import { RotateCw, Sparkles } from 'lucide-react';
import { SugarLogo } from './SugarLogo';
import { BONUS_LOLLIPOP_ASSET, EXTRA_CASINO_ASSETS, SYMBOL_REGISTRY } from '../../candy/SymbolRegistry';
import { getMultiplierSpecById } from '../../candy/MultiplierEngine';
import { CandySymbol } from '../../candy/types';

interface SplashIntroProps {
  hideNextTime: boolean;
  onToggleHideNextTime: (value: boolean) => void;
  onStart: () => void;
}

const PREVIEW_SRCS: string[] = [
  SYMBOL_REGISTRY[CandySymbol.HEART].asset,
  SYMBOL_REGISTRY[CandySymbol.PLUM].asset,
  SYMBOL_REGISTRY[CandySymbol.PURPLE_SQUARE].asset,
  SYMBOL_REGISTRY[CandySymbol.GRAPES].asset,
  SYMBOL_REGISTRY[CandySymbol.APPLE].asset,
  SYMBOL_REGISTRY[CandySymbol.BANANA].asset,
  SYMBOL_REGISTRY[CandySymbol.BLUE_CANDY].asset,
  SYMBOL_REGISTRY[CandySymbol.GREEN_PENTAGON].asset,
  SYMBOL_REGISTRY[CandySymbol.WATERMELON].asset,
  BONUS_LOLLIPOP_ASSET,
  EXTRA_CASINO_ASSETS.cherries,
  EXTRA_CASINO_ASSETS.strawberry,
  getMultiplierSpecById('X2').asset,
  getMultiplierSpecById('X10').asset,
  getMultiplierSpecById('X50').asset,
  getMultiplierSpecById('X100').asset,
  SYMBOL_REGISTRY[CandySymbol.HEART].asset,
  getMultiplierSpecById('X1000').asset,
];

export const SplashIntro: React.FC<SplashIntroProps> = ({
  hideNextTime,
  onToggleHideNextTime,
  onStart,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#120322] safe-shell">
      <img
        src={EXTRA_CASINO_ASSETS.bgMain}
        alt="Deep purple cosmic candy kingdom"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#1a0333]/62 via-[#19042e]/42 to-[#0d011c]/88" />

      <div className="relative z-10 flex h-full w-full max-w-[420px] flex-col items-center justify-evenly gap-2 px-3 py-2">
        <div className="animate-candy-float shrink-0">
          <SugarLogo />
        </div>

        {/* Compact 6x3 Showcase Grid of Cleaned 3D PNG Assets */}
        <div className="royal-grid-frame w-full max-w-[360px] rounded-2xl p-[4px] shrink-0">
          <div className="grid grid-cols-6 gap-1 rounded-[12px] bg-[#20053d]/88 p-1.5 backdrop-blur-[2px]">
            {PREVIEW_SRCS.map((src, idx) => (
              <div key={idx} className="flex aspect-square items-center justify-center">
                <img
                  src={src}
                  alt="Symbol"
                  referrerPolicy="no-referrer"
                  className="h-[92%] w-[92%] object-contain drop-shadow-[0_3px_5px_rgba(0,0,0,0.5)]"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="text-center shrink-0">
          <div className="candy-font text-[22px] sm:text-[26px] font-bold tracking-wide text-white leading-tight drop-shadow-[0_3px_6px_rgba(0,0,0,0.85)]">
            WIN UP TO
          </div>
          <div className="candy-font text-[32px] sm:text-[38px] font-bold tracking-tight leading-none gold-text">
            21,100× BET
          </div>
        </div>

        <button
          type="button"
          onClick={onStart}
          className="spin-btn-luxury group relative flex h-[78px] w-[78px] shrink-0 items-center justify-center rounded-full transition-transform duration-150 hover:scale-105 active:scale-95 cursor-pointer"
          aria-label="Start Sugar Cascade"
        >
          <Sparkles className="absolute -left-2.5 -top-2 h-5 w-5 text-[#ffe866]" />
          <RotateCw
            className="h-10 w-10 text-[#fff6c2] transition-transform duration-500 group-hover:rotate-180"
            strokeWidth={3}
          />
        </button>

        <div className="flex flex-col items-center gap-1.5 shrink-0">
          <label className="flex items-center gap-2 cursor-pointer text-white/95 text-[12px] font-extrabold tracking-wide">
            <input
              type="checkbox"
              checked={hideNextTime}
              onChange={(e) => onToggleHideNextTime(e.target.checked)}
              className="h-4.5 w-4.5 rounded border-2 border-[#ffd866] accent-[#e69800] cursor-pointer"
            />
            DON&apos;T SHOW NEXT TIME
          </label>
          <div className="flex items-center gap-2 rounded-full bg-black/60 border border-[#ffd866]/35 px-3.5 py-0.5 text-[10px] font-extrabold tracking-widest text-[#ffe066]">
            <span>HIGH VOLATILITY</span>
            <span className="text-white/35">•</span>
            <span className="text-white/85">VIRTUAL CREDITS ONLY</span>
          </div>
        </div>
      </div>
    </div>
  );
};
