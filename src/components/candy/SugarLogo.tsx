import React, { useState } from 'react';

interface SugarLogoProps {
  compact?: boolean;
  className?: string;
}

/**
 * Distinct VELORA SLOTS X1000 brand lockup combining the master glossy 3D V-gem icon
 * with sculptural pink, gold, and light-cream candy typography.
 */
export const SugarLogo: React.FC<SugarLogoProps> = ({ compact = false, className = '' }) => {
  const [iconFailed, setIconFailed] = useState(false);

  if (compact) {
    return (
      <div
        className={`pointer-events-none select-none flex items-center justify-center gap-2 leading-none ${className}`}
        aria-label="VELORA SLOTS X1000"
      >
        <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] border-2 border-[#fff9e2] bg-gradient-to-br from-[#ffd6e7] via-[#ffc470] to-[#ff9ec7] shadow-[0_3px_10px_rgba(166,46,104,0.34)]">
          {!iconFailed ? (
            <img
              src="/velora-icon.png"
              alt="VELORA icon"
              className="h-full w-full object-cover"
              onError={() => setIconFailed(true)}
            />
          ) : (
            <svg viewBox="0 0 36 36" className="h-6 w-6" aria-hidden="true">
              <path d="M6 8h7l5 15 5-15h7L21 29h-6L6 8z" fill="#ffd84d" stroke="#8a1850" strokeWidth="2" strokeLinejoin="round" />
              <circle cx="18" cy="10" r="3.5" fill="#ff3d9a" stroke="#fffdf5" strokeWidth="1.2" />
            </svg>
          )}
        </div>

        <div className="flex flex-col items-start leading-none min-w-0">
          <svg
            viewBox="0 0 278 36"
            className="h-[23px] sm:h-[26px] w-auto drop-shadow-[0_2px_4px_rgba(148,26,82,0.35)]"
            role="img"
            aria-label="VELORA SLOTS X1000"
          >
            <defs>
              <linearGradient id="veloraGoldCompact" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fffef0" />
                <stop offset="38%" stopColor="#ffe159" />
                <stop offset="76%" stopColor="#ff9914" />
                <stop offset="100%" stopColor="#e05200" />
              </linearGradient>
              <linearGradient id="veloraPinkCompact" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#ffe8f7" />
                <stop offset="38%" stopColor="#ff6ec2" />
                <stop offset="78%" stopColor="#ed1a83" />
                <stop offset="100%" stopColor="#b0085a" />
              </linearGradient>
            </defs>
            <text
              x="2"
              y="28"
              fontFamily="Fredoka, Nunito, sans-serif"
              fontWeight="700"
              fontSize="30"
              letterSpacing="1.4"
              stroke="#7d1247"
              strokeWidth="7.5"
              strokeLinejoin="round"
              paintOrder="stroke fill"
            >
              <tspan fill="url(#veloraPinkCompact)">VELORA </tspan>
              <tspan fill="url(#veloraGoldCompact)" fontSize="24">X1000</tspan>
            </text>
            <text
              x="2"
              y="28"
              fontFamily="Fredoka, Nunito, sans-serif"
              fontWeight="700"
              fontSize="30"
              letterSpacing="1.4"
              stroke="#fffdf8"
              strokeWidth="3"
              strokeLinejoin="round"
              paintOrder="stroke fill"
            >
              <tspan fill="url(#veloraPinkCompact)">VELORA </tspan>
              <tspan fill="url(#veloraGoldCompact)" fontSize="24">X1000</tspan>
            </text>
          </svg>
          <span className="mt-[1px] text-[7.5px] font-black tracking-[0.26em] text-[#9e145c] drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]">
            SLOTS
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`pointer-events-none select-none flex flex-col items-center justify-center leading-none ${className}`}
      aria-label="VELORA SLOTS X1000"
    >
      <div className="mb-2 flex h-[72px] w-[72px] items-center justify-center overflow-hidden rounded-[20px] border-[3px] border-[#fff9e6] bg-gradient-to-br from-[#ffd6e7] via-[#ffc470] to-[#ff9ec7] shadow-[0_8px_24px_rgba(166,46,104,0.42)]">
        {!iconFailed ? (
          <img
            src="/velora-icon.png"
            alt="VELORA SLOTS X1000 emblem"
            className="h-full w-full object-cover"
            onError={() => setIconFailed(true)}
          />
        ) : (
          <svg viewBox="0 0 64 64" className="h-12 w-12" aria-hidden="true">
            <path d="M10 14h12l10 28 10-28h12L38 52H26L10 14z" fill="#ffd84d" stroke="#8a1850" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="32" cy="18" r="6" fill="#ff3d9a" stroke="#fffdf5" strokeWidth="2" />
          </svg>
        )}
      </div>

      <svg
        viewBox="0 0 420 104"
        className="w-[272px] sm:w-[316px] h-auto drop-shadow-[0_7px_16px_rgba(166,46,104,0.36)]"
        role="img"
        aria-label="VELORA SLOTS X1000"
      >
        <defs>
          <linearGradient id="veloraGoldHero" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fffef0" />
            <stop offset="35%" stopColor="#ffe159" />
            <stop offset="72%" stopColor="#ff9914" />
            <stop offset="100%" stopColor="#e85800" />
          </linearGradient>
          <linearGradient id="veloraPinkHero" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffe8f7" />
            <stop offset="34%" stopColor="#ff6ec2" />
            <stop offset="76%" stopColor="#ef1e85" />
            <stop offset="100%" stopColor="#b50a5e" />
          </linearGradient>
          <filter id="veloraDrop" x="-10%" y="-15%" width="120%" height="145%">
            <feDropShadow dx="0" dy="3" stdDeviation="2" floodColor="#8a1d52" floodOpacity="0.48" />
          </filter>
        </defs>

        <g filter="url(#veloraDrop)">
          <text
            x="210"
            y="49"
            textAnchor="middle"
            fontFamily="Fredoka, Nunito, sans-serif"
            fontWeight="700"
            fontSize="54"
            letterSpacing="3.2"
            stroke="#8a1650"
            strokeWidth="13"
            strokeLinejoin="round"
            paintOrder="stroke fill"
            fill="url(#veloraPinkHero)"
          >
            VELORA
          </text>
          <text
            x="210"
            y="49"
            textAnchor="middle"
            fontFamily="Fredoka, Nunito, sans-serif"
            fontWeight="700"
            fontSize="54"
            letterSpacing="3.2"
            stroke="#fffdf7"
            strokeWidth="5"
            strokeLinejoin="round"
            paintOrder="stroke fill"
            fill="url(#veloraPinkHero)"
          >
            VELORA
          </text>
          <text
            x="210"
            y="92"
            textAnchor="middle"
            fontFamily="Fredoka, Nunito, sans-serif"
            fontWeight="700"
            fontSize="38"
            letterSpacing="3.4"
            stroke="#943800"
            strokeWidth="11"
            strokeLinejoin="round"
            paintOrder="stroke fill"
            fill="url(#veloraGoldHero)"
          >
            SLOTS X1000
          </text>
          <text
            x="210"
            y="92"
            textAnchor="middle"
            fontFamily="Fredoka, Nunito, sans-serif"
            fontWeight="700"
            fontSize="38"
            letterSpacing="3.4"
            stroke="#fffdf7"
            strokeWidth="4.2"
            strokeLinejoin="round"
            paintOrder="stroke fill"
            fill="url(#veloraGoldHero)"
          >
            SLOTS X1000
          </text>
        </g>
      </svg>
    </div>
  );
};

export const VeloraLogo = SugarLogo;
