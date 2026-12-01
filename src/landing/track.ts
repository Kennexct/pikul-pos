import { deviceKind, visitorId } from '../lib/campaignDevice';

/**
 * Campaign pop-up events on the landing page (ADR-037): anonymous, with a random visitor id kept in this browser.
 * Events are held until the pop-up closes (or the page is left) and sent in one beacon, so a visit costs one request.
 */
type Kind = 'impression' | 'click' | 'dismiss';
const VIEW_AFTER_MS = 1_000;
const VERSION = 'landing';

const uuid = () => crypto.randomUUID();

export function trackPopup(campaignId: string) {
  const pending: { id: string; campaignId: string; surface: 'landing'; kind: Kind; at: number }[] = [];
  const state = { viewed: false, done: false };
  const add = (kind: Kind) => pending.push({ id: uuid(), campaignId, surface: 'landing', kind, at: Date.now() });
  const flush = () => {
    const visitor = visitorId(true);
    if (pending.length === 0 || !visitor) return;
    const body = JSON.stringify({ appVersion: VERSION, device: deviceKind(), visitorId: visitor, events: pending.splice(0) });
    try {
      if (navigator.sendBeacon?.('/api/campaign-events', new Blob([body], { type: 'application/json' }))) return;
    } catch {
      /* fall back to fetch */
    }
    void fetch('/api/campaign-events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => undefined);
  };
  const view = () => {
    if (state.viewed) return;
    state.viewed = true;
    add('impression');
  };
  const timer = window.setTimeout(() => {
    if (document.visibilityState !== 'hidden') view();
  }, VIEW_AFTER_MS);
  const onHide = () => {
    if (document.visibilityState === 'hidden') flush();
  };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', flush);
  const end = (kind: 'click' | 'dismiss') => {
    if (state.done) return;
    state.done = true;
    window.clearTimeout(timer);
    if (kind === 'click') view();
    if (state.viewed) add(kind);
    flush();
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', flush);
  };
  return { clicked: () => end('click'), closed: () => end('dismiss') };
}
