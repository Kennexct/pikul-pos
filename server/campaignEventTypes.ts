/** Campaign pop-up events (ADR-035): views, clicks and closes, counted per campaign. Never names a merchant in the console. */
export const SURFACES = ['landing', 'app', 'register'] as const;
export type Surface = (typeof SURFACES)[number];
export const EVENT_KINDS = ['impression', 'click', 'dismiss'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];
export const DEVICES = ['phone', 'tablet', 'desktop'] as const;
export type DeviceKind = (typeof DEVICES)[number];

export interface CampaignEvent {
  id: string; // client UUID, so a resent batch never counts twice
  campaignId: string;
  surface: Surface;
  kind: EventKind;
  at: number;
  /** Set by the server from the refresh token; never sent by the client. */
  accountId: string | null;
  /** Anonymous id from the landing page (localStorage); no IP or user agent is kept. */
  visitorId: string | null;
  device: DeviceKind;
  appVersion: string;
}

export interface StatsQuery {
  start: number; // inclusive, ms
  end: number; // exclusive, ms
  campaignId?: string;
}

/** Events per campaign, WIB date, surface, device and kind. */
export interface CountRow {
  campaignId: string;
  date: string;
  surface: Surface;
  device: DeviceKind;
  kind: EventKind;
  count: number;
}

/** Distinct viewers per campaign and kind; surface null = all surfaces together. */
export interface ReachRow {
  campaignId: string;
  surface: Surface | null;
  kind: EventKind;
  viewers: number;
}

/** Accounts that clicked, then started or paid a checkout for the campaign's plan within 7 days of a click. */
export interface FunnelRow {
  campaignId: string;
  clickers: number;
  started: number;
  paid: number;
  paidCount: number;
  revenue: number;
}

export const ATTRIBUTION_DAYS = 7;

export interface CampaignEventRepo {
  /** Inserts the events, ignoring ids already stored. Returns how many were new. */
  addCampaignEvents(events: CampaignEvent[]): Promise<number>;
  /** Remembers that a landing visitor signed in as this account (same browser), for the payment funnel. */
  linkVisitor(visitorId: string, accountId: string, at: number): Promise<void>;
  campaignCounts(q: StatsQuery): Promise<CountRow[]>;
  campaignReach(q: StatsQuery): Promise<ReachRow[]>;
  campaignFunnel(q: StatsQuery): Promise<FunnelRow[]>;
}
