import { useState } from 'react';
import { SYMBOL_DEFINITIONS } from '../engine/SymbolManager';
import { SymbolId } from '../engine/types';

interface SymbolGraphicProps {
  symbolId: SymbolId;
  className?: string;
  size?: 'reel' | 'compact' | 'card';
}

/**
 * Renders an individual symbol image asset with seamless dark-velvet blending
 * for 3D raster renders and a styled CSS/typography fallback if an image ever fails.
 */
export function SymbolGraphic({ symbolId, className = '', size = 'reel' }: SymbolGraphicProps) {
  const [failed, setFailed] = useState(false);
  const def = SYMBOL_DEFINITIONS[symbolId];

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-xl border border-amber-400/40 bg-gradient-to-br from-[#2a0a48] to-[#0f021c] text-center select-none ${className}`}
        aria-label={def.name}
      >
        <span
          className="font-display font-black tracking-wide"
          style={{
            color: def.accentColor,
            fontSize: size === 'compact' ? '0.68rem' : '0.95rem',
          }}
        >
          {def.shortLabel}
        </span>
      </div>
    );
  }

  return (
    <img
      src={def.assetPath}
      alt={def.name}
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`pointer-events-none select-none object-contain ${
        def.isRaster ? 'velora-symbol-mask scale-[1.06]' : 'drop-shadow-[0_6px_12px_rgba(0,0,0,0.75)]'
      } ${className}`}
    />
  );
}
