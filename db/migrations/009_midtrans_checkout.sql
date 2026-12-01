-- v0.25 online payment with Midtrans Snap (ADR-031) and the launch prices. Neon Postgres. Run after 001–008,
-- before deploying v0.25. Safe to run more than once.

-- One row per Snap payment started from the app. A paid checkout becomes a `payments` ledger row
-- (recorded_by = 'midtrans', reference = order_id) and extends accounts.paid_until.
create table if not exists checkouts (
  order_id text primary key,
  account_id uuid not null references accounts(id),
  plan_id text not null references plans(id),
  plan_name text not null,
  amount integer not null check (amount between 1000 and 100000000),
  days integer not null check (days between 1 and 1095),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'expired')),
  redirect_url text not null default '',
  payment_type text,
  created_at timestamptz not null,
  updated_at timestamptz not null
);
create index if not exists checkouts_account_idx on checkouts(account_id, created_at desc);

-- Launch prices (Kenny, 2026-12-01): 1 month Rp75.000, 6 months Rp390.000, 1 year Rp650.000.
-- Only replaces the v0.14 placeholders, so a price changed later in /admin is never overwritten.
update plans set amount = 75000, note = 'Lanjut setelah masa coba. Bayar dengan QRIS, transfer bank, atau e-wallet.', updated_at = now()
  where id = 'monthly' and amount = 49000;
update plans set amount = 650000, note = 'Sekitar Rp54.000 per bulan, hemat Rp250.000 dibanding bayar bulanan.', badge = 'Paling hemat', updated_at = now()
  where id = 'yearly' and amount = 490000;
insert into plans (id, name, amount, days, note, badge, features, sort) values
  ('semester', '6 Bulan', 390000, 180, 'Rp65.000 per bulan, hemat Rp60.000 dibanding bayar bulanan.', 'Hemat Rp60.000',
   '["Semua fitur di masa coba", "Sekali bayar untuk 6 bulan", "Data tetap milik Anda"]', 15)
on conflict (id) do nothing;
