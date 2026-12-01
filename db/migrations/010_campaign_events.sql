-- v0.27 campaign results (ADR-035): views, clicks and closes of campaign pop-ups. Neon Postgres. Run after 001–009,
-- before deploying v0.27. Safe to run more than once.

-- One row per event. The app queues them offline and sends them later; the landing page sends them anonymously.
-- No IP address or user agent is stored. account_id is used only for counting (reach, payment funnel), never shown.
create table if not exists campaign_events (
  id uuid primary key,
  campaign_id uuid not null references campaigns(id),
  surface text not null check (surface in ('landing', 'app', 'register')),
  kind text not null check (kind in ('impression', 'click', 'dismiss')),
  at timestamptz not null,
  account_id uuid references accounts(id),
  visitor_id text check (visitor_id is null or length(visitor_id) between 16 and 40),
  device text not null check (device in ('phone', 'tablet', 'desktop')),
  app_version text not null default ''
);
create index if not exists campaign_events_campaign_at_idx on campaign_events(campaign_id, at);
create index if not exists campaign_events_at_idx on campaign_events(at);

-- A landing visitor (anonymous id) who later signed in on the same browser, so a landing click can lead to a payment.
create table if not exists visitor_accounts (
  visitor_id text primary key,
  account_id uuid not null references accounts(id),
  at timestamptz not null
);

-- Raw events are kept 13 months. To trim older rows any time:
--   delete from campaign_events where at < now() - interval '13 months';
