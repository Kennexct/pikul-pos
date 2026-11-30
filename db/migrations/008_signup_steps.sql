-- v0.24 step-by-step sign-up and console settings (ADR-030). Neon Postgres. Run after 001–007, before deploying v0.24.
-- Safe to run more than once.

-- Shop address typed at sign-up (optional). `city` stays for accounts made before v0.24.
alter table accounts add column if not exists address text not null default '';
-- Set when the admin edits a merchant's email or WhatsApp; the console then shows the admin's WhatsApp.
alter table accounts add column if not exists contact_edited_at timestamptz;

-- Console settings. `trial_days` = free trial length for new sign-ups (default 14 when absent).
create table if not exists app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- The admin can now set a merchant's trial end date, earlier or later: a grant may be negative.
alter table account_grants drop constraint if exists account_grants_days_check;
alter table account_grants add constraint account_grants_days_check check (days between -400 and 400);
