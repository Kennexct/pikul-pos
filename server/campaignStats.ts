import { isResponse, requireAdmin } from './adminAuth';
import { campaignState } from './catalog';
import { toCsv } from './csv';
import { DEVICES, SURFACES, type CountRow, type DeviceKind, type EventKind, type FunnelRow, type ReachRow, type Surface } from './campaignEventTypes';
import { isDate, jakartaDate, JAKARTA_MS } from './ledger';
import { DAY_MS, type ApiResponse, type Campaign, type Deps, type RequestCtx } from './types';

/** Campaign results for the console (ADR-035). Totals only: no account ids or names leave the server (Kenny, 2026-12-01). */

export interface EventTotals {
  impressions: number;
  clicks: number;
  dismisses: number;
}
export interface CampaignResult extends EventTotals {
  reach: number;
  clickers: number;
  /** Null when the campaign has no promo plan: there is nothing to pay for. */
  funnel: { started: number; paid: number; paidCount: number; revenue: number } | null;
}
export interface CampaignStats {
  span: { from: string; to: string };
  totals: CampaignResult;
  daily: ({ date: string } & EventTotals)[];
  surfaces: ({ surface: Surface; reach: number } & EventTotals)[];
  devices: ({ device: DeviceKind } & EventTotals)[];
}
export interface CampaignOverview {
  span: { from: string; to: string };
  totals: EventTotals & { paid: number; revenue: number };
  previous: EventTotals & { paid: number; revenue: number };
  campaigns: Record<string, CampaignResult & { daily: number[] }>;
}

const MAX_DAYS = 366;
const KEY: Record<EventKind, keyof EventTotals> = { impression: 'impressions', click: 'clicks', dismiss: 'dismisses' };
const empty = (): EventTotals => ({ impressions: 0, clicks: 0, dismisses: 0 });
const dayMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const addDays = (d: string, n: number) => jakartaDate(dayMs(d) - JAKARTA_MS + n * DAY_MS);
export const datesBetween = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let d = from; d <= to && out.length <= MAX_DAYS; d = addDays(d, 1)) out.push(d);
  return out;
};
/** 00:00 WIB on `from` up to (not including) 00:00 WIB the day after `to`. */
export const spanMs = (from: string, to: string) => ({ start: dayMs(from) - JAKARTA_MS, end: dayMs(to) + DAY_MS - JAKARTA_MS });

function add(t: EventTotals, r: CountRow) {
  t[KEY[r.kind]] += r.count;
}

/** Pure: turns grouped rows into one campaign's results for the span. */
export function buildCampaignStats(c: Campaign, span: { from: string; to: string }, counts: CountRow[], reach: ReachRow[], funnel: FunnelRow[]): CampaignStats {
  const daily = new Map(datesBetween(span.from, span.to).map((d) => [d, empty()]));
  const surfaces = new Map(SURFACES.map((s) => [s, empty()]));
  const devices = new Map(DEVICES.map((d) => [d, empty()]));
  const totals = empty();
  for (const r of counts) {
    add(totals, r);
    const d = daily.get(r.date);
    if (d) add(d, r);
    add(surfaces.get(r.surface)!, r);
    add(devices.get(r.device)!, r);
  }
  const viewers = (s: Surface | null, k: EventKind) => reach.find((r) => r.surface === s && r.kind === k)?.viewers ?? 0;
  const f = funnel[0];
  return {
    span,
    totals: { ...totals, reach: viewers(null, 'impression'), clickers: viewers(null, 'click'), funnel: resultFunnel(c, f) },
    daily: [...daily].map(([date, t]) => ({ date, ...t })),
    surfaces: SURFACES.map((s) => ({ surface: s, reach: viewers(s, 'impression'), ...surfaces.get(s)! })).filter((row) => row.impressions + row.clicks + row.dismisses > 0 || placed(c, row.surface)),
    devices: DEVICES.map((d) => ({ device: d, ...devices.get(d)! })),
  };
}

const resultFunnel = (c: Campaign, f: FunnelRow | undefined) =>
  c.planId ? { started: f?.started ?? 0, paid: f?.paid ?? 0, paidCount: f?.paidCount ?? 0, revenue: f?.revenue ?? 0 } : null;

const placed = (c: Campaign, s: Surface) => (s === 'landing' ? c.showOnLanding : s === 'app' ? c.showInApp : c.showOnRegister);

/** Pure: every campaign's results over the last N days, plus the totals of that period and the one before it. */
export function buildOverview(campaigns: Campaign[], span: { from: string; to: string }, cur: { counts: CountRow[]; reach: ReachRow[]; funnel: FunnelRow[] }, prev: { counts: CountRow[]; funnel: FunnelRow[] }): CampaignOverview {
  const dates = datesBetween(span.from, span.to);
  const index = new Map(dates.map((d, i) => [d, i]));
  const sum = (counts: CountRow[], funnel: FunnelRow[]) => {
    const t = { ...empty(), paid: 0, revenue: 0 };
    for (const r of counts) add(t, r);
    for (const f of funnel) {
      t.paid += f.paidCount;
      t.revenue += f.revenue;
    }
    return t;
  };
  const out: CampaignOverview['campaigns'] = {};
  for (const c of campaigns) {
    const rows = cur.counts.filter((r) => r.campaignId === c.id);
    const t = empty();
    const daily = dates.map(() => 0);
    for (const r of rows) {
      add(t, r);
      const i = index.get(r.date);
      if (r.kind === 'impression' && i !== undefined) daily[i] = (daily[i] ?? 0) + r.count;
    }
    const viewers = (k: EventKind) => cur.reach.find((r) => r.campaignId === c.id && r.surface === null && r.kind === k)?.viewers ?? 0;
    out[c.id] = { ...t, reach: viewers('impression'), clickers: viewers('click'), funnel: resultFunnel(c, cur.funnel.find((f) => f.campaignId === c.id)), daily };
  }
  return { span, totals: sum(cur.counts, cur.funnel), previous: sum(prev.counts, prev.funnel), campaigns: out };
}

/** GET /api/admin/campaigns/stats?days=7|30|90 */
export async function adminCampaignOverview(deps: Deps, auth: string | null, ctx: RequestCtx): Promise<ApiResponse> {
  const a = await requireAdmin(deps, auth);
  if (isResponse(a)) return a;
  const days = Number(ctx.query.get('days') ?? '30');
  if (![7, 30, 90].includes(days)) return { status: 400, body: { error: 'invalid_range' } };
  const now = deps.now();
  const to = jakartaDate(now);
  const span = { from: addDays(to, -(days - 1)), to };
  const prevSpan = { from: addDays(to, -(2 * days - 1)), to: addDays(to, -days) };
  const q = spanMs(span.from, span.to);
  const p = spanMs(prevSpan.from, prevSpan.to);
  const [campaigns, counts, reach, funnel, pCounts, pFunnel] = await Promise.all([
    deps.repo.listCampaigns(),
    deps.repo.campaignCounts(q),
    deps.repo.campaignReach(q),
    deps.repo.campaignFunnel(q),
    deps.repo.campaignCounts(p),
    deps.repo.campaignFunnel(p),
  ]);
  return { status: 200, body: buildOverview(campaigns, span, { counts, reach, funnel }, { counts: pCounts, funnel: pFunnel }) };
}

/** GET /api/admin/campaigns/<id>/stats?from&to[&format=csv]. Defaults to the campaign's own dates up to today. */
export async function adminCampaignStats(deps: Deps, auth: string | null, id: string, ctx: RequestCtx): Promise<ApiResponse> {
  const a = await requireAdmin(deps, auth);
  if (isResponse(a)) return a;
  const c = await deps.repo.findCampaign(id);
  if (!c) return { status: 404, body: { error: 'not_found' } };
  const now = deps.now();
  const today = jakartaDate(now);
  const startDay = jakartaDate(c.startsAt);
  const endDay = jakartaDate(c.endsAt);
  const to = ctx.query.get('to') ?? (endDay < today ? endDay : today);
  const from = ctx.query.get('from') ?? (startDay <= to ? startDay : to);
  if (!isDate(from) || !isDate(to) || from > to || datesBetween(from, to).length > MAX_DAYS) return { status: 400, body: { error: 'invalid_range' } };
  const q = { ...spanMs(from, to), campaignId: c.id };
  const [counts, reach, funnel] = await Promise.all([deps.repo.campaignCounts(q), deps.repo.campaignReach(q), deps.repo.campaignFunnel(q)]);
  const stats = buildCampaignStats(c, { from, to }, counts, reach, funnel);
  if (ctx.query.get('format') === 'csv') {
    const csv = toCsv([['Tanggal', 'Tayangan', 'Klik', 'Ditutup'], ...stats.daily.map((d) => [d.date, d.impressions, d.clicks, d.dismisses])]);
    return { status: 200, body: null, text: { contentType: 'text/csv; charset=utf-8', content: csv, filename: `kampanye-${from}_${to}.csv` } };
  }
  return { status: 200, body: { stats, state: campaignState(c, now) } };
}
