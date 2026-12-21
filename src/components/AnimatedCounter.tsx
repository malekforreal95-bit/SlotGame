import { useEffect, useRef, useState } from 'react';
import { AudioManager } from '../engine/AudioManager';

interface AnimatedCounterProps {
  value: number;
  durationMs?: number;
  prefix?: string;
  suffix?: string;
  playTicks?: boolean;
  className?: string;
}

/**
 * Smooth eased credit counter with optional synchronized Web Audio chime ticks.
 */
export function AnimatedCounter({
  value,
  durationMs = 1100,
  prefix = '',
  suffix = '',
  playTicks = false,
  className = '',
}: AnimatedCounterProps) {
  const [display, setDisplay] = useState(0);
  const lastTickRef = useRef(0);

  useEffect(() => {
    if (value <= 0) {
      setDisplay(0);
      return;
    }

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / Math.max(100, durationMs));
      // Smooth easeOutQuart curve feels fast early and settles crisply on final number
      const eased = 1 - Math.pow(1 - t, 4);
      const current = Math.round(value * eased);
      setDisplay(current);

      if (playTicks && t < 1 && now - lastTickRef.current > 85) {
        lastTickRef.current = now;
        AudioManager.getInstance().playCountTick(t);
      }

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, playTicks]);

  return (
    <span className={className}>
      {prefix}
      {display.toLocaleString()}
      {suffix}
    </span>
  );
}
