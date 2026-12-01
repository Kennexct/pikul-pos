import { useEffect } from 'react';
import { APP_EVENTS } from '../lib/appEvents';
import { useCartStore } from '../store/useCartStore';

type CartSnapshot = ReturnType<typeof useCartStore.getState>;

/**
 * The practice sale of the tutorial (ADR-034) uses its own cart: the merchant's cart is set aside when it starts and
 * put back when it ends (done, skipped or left), so nothing of the practice stays. Mounted once, in GuideHost.
 */
export function usePracticeCart(): void {
  useEffect(() => {
    let saved: CartSnapshot | null = null;
    const start = () => {
      saved = useCartStore.getState();
      useCartStore.getState().clear();
    };
    const end = () => {
      if (saved) useCartStore.setState(saved, true);
      else useCartStore.getState().clear();
      saved = null;
    };
    window.addEventListener(APP_EVENTS.practiceStarted, start);
    window.addEventListener(APP_EVENTS.practiceEnded, end);
    return () => {
      window.removeEventListener(APP_EVENTS.practiceStarted, start);
      window.removeEventListener(APP_EVENTS.practiceEnded, end);
    };
  }, []);
}

/** Runs `onEnd` when the practice sale ends, e.g. to close the register's pop-ups. */
export function usePracticeEnded(onEnd: () => void): void {
  useEffect(() => {
    window.addEventListener(APP_EVENTS.practiceEnded, onEnd);
    return () => window.removeEventListener(APP_EVENTS.practiceEnded, onEnd);
  }, [onEnd]);
}
