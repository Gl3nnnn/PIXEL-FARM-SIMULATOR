import confetti from 'canvas-confetti';
import { loadSettings } from './save';

const COLORS = ['#e0b254', '#82b95a', '#f6d98a', '#fbf1d4', '#a83b2c'];

/**
 * A little paper-and-confetti celebration for big farm moments.
 * Silent and safe everywhere: it respects the "reduce flashing" setting and
 * the operating system's reduced-motion choice, and any failure (old browser,
 * no canvas) is swallowed — a celebration must never break the game.
 */
export function celebrate(big = false): void {
  try {
    if (loadSettings().reduceFlashing) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    if (big) {
      void confetti({ particleCount: 130, spread: 80, startVelocity: 38, origin: { y: 0.7 }, colors: COLORS });
      window.setTimeout(() => {
        void confetti({ particleCount: 60, angle: 60, spread: 60, origin: { x: 0, y: 0.8 }, colors: COLORS });
        void confetti({ particleCount: 60, angle: 120, spread: 60, origin: { x: 1, y: 0.8 }, colors: COLORS });
      }, 180);
    } else {
      void confetti({ particleCount: 45, spread: 55, startVelocity: 28, scalar: 0.9, origin: { y: 0.75 }, colors: COLORS });
    }
  } catch {
    /* celebrations are optional */
  }
}
