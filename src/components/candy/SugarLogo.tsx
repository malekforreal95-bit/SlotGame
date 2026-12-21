import React from 'react';

interface SugarLogoProps {
  compact?: boolean;
  className?: string;
}

/**
 * Refined metallic gold & royal magenta bevel wordmark for Sugar Cascade.
 */
export const SugarLogo: React.FC<SugarLogoProps> = ({ compact = false, className = '' }) => (
  <div
    className={`pointer-events-none select-none flex items-center justify-center leading-none ${className}`}
    aria-label="Sugar Cascade"
  >
    <svg
      viewBox={compact ? '0 0 420 68' : '0 0 420 116'}
      className={
        compact
          ? 'w-[200px] sm:w-[230px] h-auto drop-shadow-[0_4px_10px_rgba(12,0,28,0.85)]'
          : 'w-[270px] sm:w-[310px] h-auto drop-shadow-[0_8px_22px_rgba(10,0,28,0.9)]'
      }
      role="img"
      aria-label="Sugar Cascade"
    >
      <defs>
        <linearGradient id="luxGold" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fffce0" />
          <stop offset="32%" stopColor="#ffe169" />
          <stop offset="72%" stopColor="#e69800" />
          <stop offset="100%" stopColor="#995600" />
        </linearGradient>
        <linearGradient id="luxMagenta" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffbae8" />
          <stop offset="38%" stopColor="#ff3ca6" />
          <stop offset="78%" stopColor="#a60f6d" />
          <stop offset="100%" stopColor="#52033b" />
        </linearGradient>
        <filter id="luxDrop" x="-10%" y="-15%" width="120%" height="140%">
          <feDropShadow dx="0" dy="3.5" stdDeviation="2.5" floodColor="#140024" floodOpacity="0.88" />
        </filter>
      </defs>

      {compact ? (
        <g filter="url(#luxDrop)">
          <text
            x="210"
            y="48"
            textAnchor="middle"
            fontFamily="Fredoka, Nunito, sans-serif"
            fontWeight="700"
            fontSize="45"
            letterSpacing="1.8"
            stroke="#2a033d"
            strokeWidth="10"
            strokeLinejoin="round"
            paintOrder="stroke fill"
          >
            <tspan fill="url(#luxGold)">SUGAR </tspan>
            <tspan fill="url(#luxMagenta)">CASCADE</tspan>
          </text>
          <text
            x="210"
            y="48"
            textAnchor="middle"
            fontFamily="Fredoka, Nunito, sans-serif"
            fontWeight="700"
            fontSize="45"
            letterSpacing="1.8"
            stroke="#ffe89c"
            strokeWidth="1.5"
            strokeLinejoin="round"
            paintOrder="stroke fill"
            fill="none"
            opacity="0.85"
          >
            SUGAR CASCADE
          </text>
        </g>
      ) : (
        <g filter="url(#luxDrop)">
          <text
            x="210"
            y="50"
            textAnchor="middle"
            fontFamily="Fredoka, Nunito, sans-serif"
            fontWeight="700"
            fontSize="54"
            letterSpacing="3.5"
            stroke="#2c043b"
            strokeWidth="12"
            strokeLinejoin="round"
            paintOrder="stroke fill"
            fill="url(#luxMagenta)"
          >
            SUGAR
          </text>
          <text
            x="210"
            y="50"
            textAnchor="middle"
            fontFamily="Fredoka, Nunito, sans-serif"
            fontWeight="700"
            fontSize="54"
            letterSpacing="3.5"
            stroke="#ffd4eb"
            strokeWidth="2"
            strokeLinejoin="round"
            paintOrder="stroke fill"
            fill="none"
          >
            SUGAR
          </text>
          <text
            x="210"
            y="102"
            textAnchor="middle"
            fontFamily="Fredoka, Nunito, sans-serif"
            fontWeight="700"
            fontSize="52"
            letterSpacing="3"
            stroke="#361400"
            strokeWidth="12"
            strokeLinejoin="round"
            paintOrder="stroke fill"
            fill="url(#luxGold)"
          >
            CASCADE
          </text>
          <text
            x="210"
            y="102"
            textAnchor="middle"
            fontFamily="Fredoka, Nunito, sans-serif"
            fontWeight="700"
            fontSize="52"
            letterSpacing="3"
            stroke="#fff7c2"
            strokeWidth="2"
            strokeLinejoin="round"
            paintOrder="stroke fill"
            fill="none"
          >
            CASCADE
          </text>
          <path d="M46 30 L50 38 L58 42 L50 46 L46 54 L42 46 L34 42 L42 38 Z" fill="#ffe885" />
          <path d="M374 26 L377 33 L384 36 L377 39 L374 46 L371 39 L364 36 L371 33 Z" fill="#ffe885" />
        </g>
      )}
    </svg>
  </div>
);
