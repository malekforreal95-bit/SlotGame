import { useEffect } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { SoundSettings } from '../engine/types';

interface TitleScreenProps {
  onStart: () => void;
  sound: SoundSettings;
  onToggleMute: () => void;
  hasActiveBonus: boolean;
}

const STAGE_BG = '/src/assets/images/bg_velora_stage_1797815648976.jpg';

export function TitleScreen({ onStart, sound, onToggleMute, hasActiveBonus }: TitleScreenProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStart]);

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#090112]">
      {/* Full-viewport atmospheric casino stage backdrop */}
      <img
        src={STAGE_BG}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="animate-stage-drift pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(88,28,135,0.28)_0%,rgba(11,2,20,0.72)_62%,rgba(5,1,10,0.94)_100%)]"
      />

      {/* Sound toggle corner control */}
      <button
        type="button"
        onClick={onToggleMute}
        aria-label={sound.muted ? 'Unmute audio' : 'Mute audio'}
        className="absolute right-4 top-4 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-amber-400/40 bg-[#180528]/80 text-amber-200 transition hover:border-amber-300 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-300"
      >
        {sound.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
      </button>

      {/* Center hero lockup over calm negative space */}
      <div className="relative z-10 flex w-full max-w-2xl flex-col items-center px-6 text-center">
        {/* Bespoke inline SVG crest & title lockup */}
        <svg
          viewBox="0 0 640 210"
          className="mb-3 w-full max-w-[540px] drop-shadow-[0_14px_32px_rgba(0,0,0,0.85)]"
          role="img"
          aria-label="Velora Slots X1000"
        >
          <defs>
            <linearGradient id="veloraTitleGold" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fffdf0" />
              <stop offset="30%" stopColor="#fde047" />
              <stop offset="68%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#fef08a" />
            </linearGradient>
            <linearGradient id="veloraXGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="45%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#e879f9" />
            </linearGradient>
          </defs>
          {/* Minimalist crown emblem above title */}
          <path
            d="M286 44 L296 22 L310 36 L320 14 L330 36 L344 22 L354 44 Z"
            fill="url(#veloraTitleGold)"
            stroke="#78350f"
            strokeWidth="2"
          />
          <rect x="286" y="45" width="68" height="6" rx="2" fill="url(#veloraTitleGold)" />
          <line x1="160" y1="48" x2="274" y2="48" stroke="#facc15" strokeWidth="1.5" strokeOpacity="0.55" />
          <line x1="366" y1="48" x2="480" y2="48" stroke="#facc15" strokeWidth="1.5" strokeOpacity="0.55" />

          {/* Main wordmark */}
          <text
            x="320"
            y="124"
            textAnchor="middle"
            fontFamily="Cinzel, Georgia, serif"
            fontWeight="900"
            fontSize="78"
            letterSpacing="10"
            fill="#2b0812"
            dy="5"
          >
            VELORA
          </text>
          <text
            x="320"
            y="124"
            textAnchor="middle"
            fontFamily="Cinzel, Georgia, serif"
            fontWeight="900"
            fontSize="78"
            letterSpacing="10"
            fill="url(#veloraTitleGold)"
            stroke="#78350f"
            strokeWidth="1.5"
          >
            VELORA
          </text>

          {/* Secondary lockup */}
          <text
            x="320"
            y="176"
            textAnchor="middle"
            fontFamily="Cinzel, Georgia, serif"
            fontWeight="700"
            fontSize="36"
            letterSpacing="12"
            fill="url(#veloraXGrad)"
          >
            SLOTS X1000
          </text>
        </svg>

        {/* Quiet unboxed metadata line */}
        <p className="mb-8 text-xs sm:text-sm font-medium tracking-wide text-amber-100/80">
          5×3 Reels · 25 Paylines · 15 Free Spins · Multipliers up to X1000
        </p>

        {/* Primary CTA */}
        <button
          type="button"
          onClick={onStart}
          className="velora-spin-btn min-h-[56px] min-w-[240px] cursor-pointer rounded-full px-10 py-3.5 font-display text-lg font-black tracking-[0.14em] text-[#2b0f05] focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap shrink-0"
        >
          {hasActiveBonus ? 'RESUME BONUS' : 'PLAY NOW'}
        </button>

        {/* Single flat control hint line */}
        <p className="mt-6 text-xs text-purple-200/70">
          Enter / Space Spin · Up / Down Bet · T Turbo · M Mute
        </p>

        <p className="mt-10 text-[11px] text-purple-200/50">
          Virtual-credit entertainment game only. No real-money wagering or cash prizes.
        </p>
      </div>
    </div>
  );
}
