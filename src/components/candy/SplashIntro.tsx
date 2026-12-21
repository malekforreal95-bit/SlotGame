import React from 'react';
import { RotateCw } from 'lucide-react';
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
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#ffeef5] safe-shell">
      <img
        src={EXTRA_CASINO_ASSETS.bgMain}
        alt="Bright pastel candy fantasy kingdom"
        referrerPolicy="no-referrer"
        className="landscape:hidden absolute inset-0 h-full w-full object-cover object-center"
      />
      <img
        src={EXTRA_CASINO_ASSETS.bgMainWide}
        alt="Wide pastel candy fantasy kingdom"
        referrerPolicy="no-referrer"
        className="hidden landscape:block absolute inset-0 h-full w-full object-cover object-center"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#fffaf5]/22 via-transparent to-[#ffe8f2]/32" />

      <div className="relative z-10 flex h-full w-full max-w-[420px] flex-col items-center justify-evenly gap-2 px-3 py-2">
        <div className="animate-candy-float shrink-0">
          <SugarLogo />
        </div>

        {/* Bright Cream 6x3 Showcase Grid with Oversized Pink Swirl Lollipop integrated inside */}
        <div className="relative w-full max-w-[360px] shrink-0">
          <div className="royal-grid-frame w-full overflow-hidden rounded-2xl p-[5px]">
            <div className="grid grid-cols-6 gap-1 overflow-hidden rounded-[12px] bg-[#fffaf6]/94 p-1.5 backdrop-blur-[2px]">
              {PREVIEW_SRCS.map((src, idx) => {
                const isLollipop = src === BONUS_LOLLIPOP_ASSET;
                return (
                  <div
                    key={idx}
                    className={`flex aspect-square items-center justify-center overflow-hidden rounded-lg ${
                      idx % 2 === 1 ? 'bg-[#ffdfee]/42' : 'bg-white/65'
                    }`}
                  >
                    <img
                      src={src}
                      alt="Symbol"
                      referrerPolicy="no-referrer"
                      className={`object-contain drop-shadow-[0_2px_3px_rgba(138,48,92,0.22)] ${
                        isLollipop ? 'h-[98%] w-[98%]' : 'h-[86%] w-[86%]'
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="text-center shrink-0">
          <div className="candy-font text-[22px] sm:text-[26px] font-bold tracking-wide text-[#821852] leading-tight drop-shadow-[0_2px_4px_rgba(255,255,255,0.95)]">
            WIN UP TO
          </div>
          <div className="candy-font text-[34px] sm:text-[40px] font-bold tracking-tight leading-none gold-text">
            21,100× BET
          </div>
        </div>

        <button
          type="button"
          onClick={onStart}
          className="spin-btn-luxury group relative flex h-[78px] w-[78px] shrink-0 items-center justify-center rounded-full transition-transform duration-150 hover:scale-105 active:scale-95 cursor-pointer"
          aria-label="Start Velora Slots X1000"
        >
          <RotateCw
            className="relative z-10 h-9 w-9 text-white drop-shadow-[0_2px_3px_rgba(148,28,68,0.52)] transition-transform duration-500 group-hover:rotate-180"
            strokeWidth={2.9}
          />
        </button>

        <div className="flex flex-col items-center gap-1.5 shrink-0">
          <label className="flex items-center gap-2 cursor-pointer text-[#6e1546] text-[12px] font-extrabold tracking-wide drop-shadow-[0_1px_2px_rgba(255,255,255,0.95)]">
            <input
              type="checkbox"
              checked={hideNextTime}
              onChange={(e) => onToggleHideNextTime(e.target.checked)}
              className="h-4.5 w-4.5 rounded border-2 border-[#f29bc4] accent-[#f02482] cursor-pointer"
            />
            DON&apos;T SHOW NEXT TIME
          </label>
          <div className="flex items-center gap-2 rounded-full bg-[#fffdf9]/90 border border-[#f5b4d3] px-3.5 py-0.5 text-[10px] font-extrabold tracking-widest text-[#b01c68] shadow-[0_3px_10px_rgba(168,62,114,0.18)]">
            <span>HIGH VOLATILITY</span>
            <span className="text-[#e898c0]">•</span>
            <span className="text-[#6e3357]">VIRTUAL CREDITS ONLY</span>
          </div>
        </div>
      </div>
    </div>
  );
};
