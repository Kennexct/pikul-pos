/**
 * Shared by the app and the landing page for campaign events (ADR-035). Only the device class is sent, never the
 * user agent, and the visitor id is a random string kept in this browser (same origin for landing and app).
 */
export type DeviceKind = 'phone' | 'tablet' | 'desktop';
export const VISITOR_KEY = 'kk.visitorId';
const VISITOR_RE = /^[A-Za-z0-9_-]{16,40}$/;

/** Phone, tablet or computer, from the screen size and the pointer. */
export function deviceKind(): DeviceKind {
  if (typeof window === 'undefined') return 'desktop';
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const short = Math.min(window.screen?.width ?? window.innerWidth, window.screen?.height ?? window.innerHeight);
  if (coarse && short < 600) return 'phone';
  return coarse ? 'tablet' : 'desktop';
}

/** The stored visitor id, or null. With `create`, makes one when missing (landing page only). */
export function visitorId(create = false): string | null {
  try {
    const v = localStorage.getItem(VISITOR_KEY);
    if (v && VISITOR_RE.test(v)) return v;
    if (!create) return null;
    const id = crypto.randomUUID().replace(/-/g, '');
    localStorage.setItem(VISITOR_KEY, id);
    return id;
  } catch {
    return null;
  }
}
