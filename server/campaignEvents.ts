import { accountFromBearer } from './auth';
import type { Checked } from './catalog';
import { DEVICES, EVENT_KINDS, SURFACES, type CampaignEvent, type DeviceKind, type EventKind, type Surface } from './campaignEventTypes';
import { DAY_MS, type ApiResponse, type Campaign, type Deps, type RequestCtx } from './types';

/**
 * Intake for campaign pop-up events (ADR-037). The app queues events offline and sends them later with its refresh token;
 * the landing page sends them anonymously with a random visitor id. Events that do not fit are dropped one by one, so a
 * queued batch never gets stuck; only a malformed body or a bad token fails the whole call.
 */
export const MAX_EVENTS_SIGNED_IN = 100;
export const MAX_EVENTS_ANONYMOUS = 20;
export const MAX_EVENT_POSTS_PER_HOUR = 120;
/** Per IP for the landing page: many phones share one address behind mobile carriers (CGNAT). One post per visit. */
export const MAX_ANON_POSTS_PER_HOUR = 300;
export const EVENTS_BODY_LIMIT = 32_768;
/** How late an offline device may send an event, and how far its clock may run ahead. */
export const MAX_EVENT_AGE_MS = 60 * DAY_MS;
const CLOCK_SKEW_MS = 10 * 60_000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const VISITOR_RE = /^[A-Za-z0-9_-]{16,40}$/;
const VERSION_RE = /^[0-9A-Za-z.+-]{1,20}$/;
const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);

export interface EventBatch {
  appVersion: string;
  device: DeviceKind;
  visitorId: string | null;
  events: { id: string; campaignId: string; surface: Surface; kind: EventKind; at: number }[];
  dropped: number;
}

/** Checks the body. `signedIn` allows the app placements; anonymous senders may only report the landing page. */
export function checkEventBatch(body: unknown, signedIn: boolean, campaigns: Campaign[], now: number): Checked<EventBatch> {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.appVersion !== 'string' || !VERSION_RE.test(b.appVersion)) return { ok: false, error: 'invalid_version' };
  if (!isOneOf(DEVICES, b.device)) return { ok: false, error: 'invalid_device' };
  const visitorId = b.visitorId === undefined || b.visitorId === null ? null : typeof b.visitorId === 'string' && VISITOR_RE.test(b.visitorId) ? b.visitorId : undefined;
  if (visitorId === undefined || (!signedIn && !visitorId)) return { ok: false, error: 'invalid_visitor' };
  const max = signedIn ? MAX_EVENTS_SIGNED_IN : MAX_EVENTS_ANONYMOUS;
  if (!Array.isArray(b.events) || b.events.length === 0 || b.events.length > max) return { ok: false, error: 'invalid_events' };

  const byId = new Map(campaigns.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const events: EventBatch['events'] = [];
  for (const raw of b.events as unknown[]) {
    const e = (raw ?? {}) as Record<string, unknown>;
    const c = typeof e.campaignId === 'string' ? byId.get(e.campaignId) : undefined;
    const at = e.at;
    const fits =
      typeof e.id === 'string' && UUID_RE.test(e.id) && !seen.has(e.id) &&
      c !== undefined &&
      isOneOf(SURFACES, e.surface) && (signedIn || e.surface === 'landing') &&
      isOneOf(EVENT_KINDS, e.kind) &&
      typeof at === 'number' && Number.isInteger(at) &&
      at <= now + CLOCK_SKEW_MS && at >= now - MAX_EVENT_AGE_MS &&
      // Shown while the campaign was scheduled (a day of slack for clocks and the edge cache).
      at >= c.startsAt - DAY_MS && at <= c.endsAt + DAY_MS;
    if (!fits) continue;
    seen.add(e.id as string);
    events.push({ id: e.id as string, campaignId: c.id, surface: e.surface as Surface, kind: e.kind as EventKind, at: at as number });
  }
  return { ok: true, value: { appVersion: b.appVersion, device: b.device, visitorId, events, dropped: b.events.length - events.length } };
}

export async function postCampaignEvents(deps: Deps, auth: string | null, body: unknown, ctx: RequestCtx): Promise<ApiResponse> {
  const account = auth ? await accountFromBearer(deps, auth) : null;
  if (auth && !account) return { status: 401, body: { error: 'signed_out' } };
  const now = deps.now();
  const key = account ? `cev:a:${account.id}` : `cev:ip:${ctx.ip || 'unknown'}`;
  if ((await deps.repo.countRate(key, now - 3_600_000)) >= (account ? MAX_EVENT_POSTS_PER_HOUR : MAX_ANON_POSTS_PER_HOUR)) return { status: 429, body: { error: 'too_many' } };
  const checked = checkEventBatch(body, account !== null, await deps.repo.listCampaigns(), now);
  if (!checked.ok) return { status: 400, body: { error: checked.error } };
  await deps.repo.addRate(key, now);
  const b = checked.value;
  const rows: CampaignEvent[] = b.events.map((e) => ({ ...e, accountId: account?.id ?? null, visitorId: b.visitorId, device: b.device, appVersion: b.appVersion }));
  const saved = rows.length ? await deps.repo.addCampaignEvents(rows) : 0;
  if (account && b.visitorId) await deps.repo.linkVisitor(b.visitorId, account.id, now);
  return { status: 200, body: { ok: true, saved, dropped: b.dropped } };
}
