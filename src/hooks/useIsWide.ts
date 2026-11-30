import { useEffect, useState } from 'react';

const QUERY = '(min-width: 768px)';
const matchesWide = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches;

/** True from the `md` breakpoint (tablet layout), live as the window resizes. False in tests (no matchMedia). */
export function useIsWide(): boolean {
  const [isWide, setIsWide] = useState(matchesWide);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(QUERY);
    const update = () => setIsWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return isWide;
}
