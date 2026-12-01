import type { NeonQueryFunction } from '@neondatabase/serverless';
import type { Checkout } from './checkoutTypes';
import { jakartaDate } from './ledger';
import { ATTRIBUTION_DAYS, type CampaignEvent, type CampaignEventRepo, type CountRow, type DeviceKind, type EventKind, type FunnelRow, type ReachRow, type StatsQuery, type Surface } from './campaignEventTypes';
import { DAY_MS } from './types';

type Row = Record<string, unknown>;
type Sql = NeonQueryFunction<false, false>;
const iso = (v: number) => new Date(v).toISOString();

/** Neon storage for campaign events (migration 010). Counting happens in SQL; dates are WIB. */
export function neonCampaignEventRepo(sql: Sql): CampaignEventRepo {
  return {
    async addCampaignEvents(events) {
      const f = events[0];
      if (!f) return 0;
      // One batch comes from one sender, so account, visitor, device and version are the same for every row.
      const r = (await sql`insert into campaign_events (id, campaign_id, surface, kind, at, account_id, visitor_id, device, app_version)
        select t.id, t.campaign_id, t.surface, t.kind, t.at, ${f.accountId}::uuid, ${f.visitorId}, ${f.device}, ${f.appVersion}
        from unnest(${events.map((e) => e.id)}::uuid[], ${events.map((e) => e.campaignId)}::uuid[], ${events.map((e) => e.surface)}::text[],
          ${events.map((e) => e.kind)}::text[], ${events.map((e) => iso(e.at))}::timestamptz[]) as t(id, campaign_id, surface, kind, at)
        where exists (select 1 from campaigns c where c.id = t.campaign_id)
        on conflict (id) do nothing returning id`) as Row[];
      return r.length;
    },
    async linkVisitor(visitorId, accountId, at) {
      await sql`insert into visitor_accounts (visitor_id, account_id, at) values (${visitorId}, ${accountId}, ${iso(at)})
        on conflict (visitor_id) do update set account_id = excluded.account_id, at = excluded.at`;
    },
    async campaignCounts(q) {
      const r = (await sql`select campaign_id, to_char((at at time zone 'Asia/Jakarta')::date, 'YYYY-MM-DD') as date, surface, device, kind, count(*)::int as n
        from campaign_events where at >= ${iso(q.start)} and at < ${iso(q.end)} and (${q.campaignId ?? null}::uuid is null or campaign_id = ${q.campaignId ?? null}::uuid)
        group by 1, 2, 3, 4, 5`) as Row[];
      return r.map((x) => ({ campaignId: x.campaign_id as string, date: x.date as string, surface: x.surface as Surface, device: x.device as DeviceKind, kind: x.kind as EventKind, count: Number(x.n) }));
    },
    async campaignReach(q) {
      const r = (await sql`select campaign_id, surface, kind, count(distinct coalesce(account_id::text, 'v:' || visitor_id))::int as n
        from campaign_events where at >= ${iso(q.start)} and at < ${iso(q.end)} and (${q.campaignId ?? null}::uuid is null or campaign_id = ${q.campaignId ?? null}::uuid)
        group by grouping sets ((campaign_id, kind, surface), (campaign_id, kind))`) as Row[];
      return r.map((x) => ({ campaignId: x.campaign_id as string, surface: (x.surface as Surface | null) ?? null, kind: x.kind as EventKind, viewers: Number(x.n) }));
    },
    async campaignFunnel(q) {
      const r = (await sql`with clicks as (
          select e.campaign_id, coalesce(e.account_id, va.account_id) as acc, min(e.at) as first_at, max(e.at) as last_at
          from campaign_events e left join visitor_accounts va on va.visitor_id = e.visitor_id
          where e.kind = 'click' and e.at >= ${iso(q.start)} and e.at < ${iso(q.end)} and coalesce(e.account_id, va.account_id) is not null
            and (${q.campaignId ?? null}::uuid is null or e.campaign_id = ${q.campaignId ?? null}::uuid)
          group by 1, 2)
        select c.campaign_id, count(distinct c.acc)::int as clickers, count(distinct k.account_id)::int as started,
          (count(distinct k.account_id) filter (where k.status = 'paid'))::int as paid,
          (count(k.order_id) filter (where k.status = 'paid'))::int as paid_count,
          coalesce(sum(k.amount) filter (where k.status = 'paid'), 0)::bigint as revenue
        from clicks c join campaigns m on m.id = c.campaign_id
        left join checkouts k on k.account_id = c.acc and k.plan_id = m.plan_id
          and k.created_at >= c.first_at and k.created_at < c.last_at + make_interval(days => ${ATTRIBUTION_DAYS})
        group by c.campaign_id`) as Row[];
      return r.map((x) => ({ campaignId: x.campaign_id as string, clickers: Number(x.clickers), started: Number(x.started), paid: Number(x.paid), paidCount: Number(x.paid_count), revenue: Number(x.revenue) }));
    },
  };
}

/** In-memory version for tests and local dev. Same rules as the SQL above. */
export function memoryCampaignEventRepo(src: { planOf: (campaignId: string) => string | null | undefined; checkouts: () => Iterable<Checkout> }): CampaignEventRepo & { events: Map<string, CampaignEvent> } {
  const events = new Map<string, CampaignEvent>();
  const visitors = new Map<string, string>();
  const pick = (q: StatsQuery) => [...events.values()].filter((e) => e.at >= q.start && e.at < q.end && (!q.campaignId || e.campaignId === q.campaignId));
  const viewer = (e: CampaignEvent) => e.accountId ?? `v:${e.visitorId ?? ''}`;
  return {
    events,
    async addCampaignEvents(list) {
      let added = 0;
      for (const e of list) {
        if (events.has(e.id) || src.planOf(e.campaignId) === undefined) continue;
        events.set(e.id, structuredClone(e));
        added++;
      }
      return added;
    },
    async linkVisitor(visitorId, accountId) {
      visitors.set(visitorId, accountId);
    },
    async campaignCounts(q) {
      const m = new Map<string, CountRow>();
      for (const e of pick(q)) {
        const date = jakartaDate(e.at);
        const k = [e.campaignId, date, e.surface, e.device, e.kind].join('|');
        const row = m.get(k) ?? { campaignId: e.campaignId, date, surface: e.surface, device: e.device, kind: e.kind, count: 0 };
        row.count++;
        m.set(k, row);
      }
      return [...m.values()];
    },
    async campaignReach(q) {
      const m = new Map<string, { row: ReachRow; who: Set<string> }>();
      for (const e of pick(q)) {
        for (const surface of [e.surface, null]) {
          const k = [e.campaignId, e.kind, surface ?? '*'].join('|');
          const g = m.get(k) ?? { row: { campaignId: e.campaignId, surface, kind: e.kind, viewers: 0 }, who: new Set<string>() };
          g.who.add(viewer(e));
          m.set(k, g);
        }
      }
      return [...m.values()].map((g) => ({ ...g.row, viewers: g.who.size }));
    },
    async campaignFunnel(q) {
      const clicks = new Map<string, { campaignId: string; acc: string; first: number; last: number }>();
      for (const e of pick(q)) {
        const acc = e.kind === 'click' ? (e.accountId ?? (e.visitorId ? visitors.get(e.visitorId) : undefined)) : undefined;
        if (!acc) continue;
        const k = `${e.campaignId}|${acc}`;
        const c = clicks.get(k) ?? { campaignId: e.campaignId, acc, first: e.at, last: e.at };
        c.first = Math.min(c.first, e.at);
        c.last = Math.max(c.last, e.at);
        clicks.set(k, c);
      }
      const out = new Map<string, FunnelRow & { s: Set<string>; p: Set<string> }>();
      const all = [...src.checkouts()];
      for (const c of clicks.values()) {
        const f = out.get(c.campaignId) ?? { campaignId: c.campaignId, clickers: 0, started: 0, paid: 0, paidCount: 0, revenue: 0, s: new Set<string>(), p: new Set<string>() };
        f.clickers++;
        const plan = src.planOf(c.campaignId);
        for (const k of all) {
          if (!plan || k.accountId !== c.acc || k.planId !== plan || k.createdAt < c.first || k.createdAt >= c.last + ATTRIBUTION_DAYS * DAY_MS) continue;
          f.s.add(k.accountId);
          if (k.status === 'paid') {
            f.p.add(k.accountId);
            f.paidCount++;
            f.revenue += k.amount;
          }
        }
        out.set(c.campaignId, f);
      }
      return [...out.values()].map(({ s, p, ...f }) => ({ ...f, started: s.size, paid: p.size }));
    },
  };
}
