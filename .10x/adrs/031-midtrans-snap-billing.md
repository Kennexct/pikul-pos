# ADR-031: Midtrans Snap online payment on Vercel + Neon, and the launch prices

**Status:** Accepted
**Date:** 2026-12-01
**Feature:** midtrans-billing
**Author:** 10x-Team (Architect + Security)

## Context
Kenny registered with Midtrans and set the launch prices: 1 month Rp75.000, 6 months Rp390.000 (new plan), 1 year Rp650.000. Midtrans was removed in v0.15 (ADR-015) before anything was deployed; since then the app shows plans only and Kenny records payments by hand in the admin ledger (ADR-020). The site now runs on Vercel + Neon at www.pikulpos.site.

## Decision
- **Snap redirect** (no snap.js, as in ADR-013): `POST /api/billing/checkout {planId}` → Snap transaction → the app opens `redirect_url`. Finish URL `/app/pengaturan?tab=subscription&bayar=<order>`.
- **Server price only:** amount = `priceNow()` (plan price or live promo), days = plan days, both stored on a `checkouts` row (migration 009) before the link is handed out. Order id `PKL-<time36>-<8 hex>`.
- **Notification** `POST /api/billing/midtrans/notify`: SHA-512 signature with the server key, amount must equal the checkout's, unknown orders answer 200 (dashboard test). `settlement`, or `capture` with fraud `accept`, = paid; `deny/cancel/failure` = failed; `expire` = expired; a paid checkout never changes again.
- **Return check** `GET /api/billing/checkout/<order>` (owner only) asks Midtrans' status API while pending, so a late notification does not leave the merchant waiting.
- **One ledger:** a paid checkout becomes a normal `payments` row (`recorded_by = 'midtrans'`, reference = order id, method mapped from `payment_type`), with id = UUID derived from SHA-256 of the order id. The primary key makes recording idempotent under retries and parallel notifications; `recordPayment` keeps the paid_until compare-and-set. Days start at the later of now, trial end and paid end (`extendBase`). Admin cancel works as for manual payments.
- **Config:** one env var, `MIDTRANS_SERVER_KEY` (Sensitive). `SB-` prefix = sandbox, otherwise production. No client key. Unset = online payment off (the app keeps "Pembayaran online segera hadir"). `DEV_MODE` + `dev-…` key fakes Snap for e2e.
- **Limits:** 10 new checkouts per account per hour; an open checkout for the same plan and price is reused for 12 h.
- **Prices:** migration 009 replaces the placeholders only where they are unchanged, adds `semester` (6 Bulan, 180 days). Landing, app and seeds follow; plan lengths display as "/ bulan", "/ 6 bulan", "/ tahun".

## Alternatives Considered
| Alternative | Why not |
|---|---|
| Separate `midtrans_payments` table outside the ledger | Two places for revenue; the admin console and reports already read `payments` |
| snap.js pop-up | Third-party script in the PWA; redirect is enough |
| Recurring / subscription API | Needs card tokens; QRIS and VA, which warung use, are one-off |
| `MIDTRANS_PRODUCTION` flag | A sandbox key against production (or the reverse) only fails; the key prefix already says which |

## Consequences
- Selling stays offline-only; payment is in Settings and needs a connection.
- A refund is done in the Midtrans dashboard, then the payment is cancelled in /admin.
- Supersedes ADR-015 (online payment is back). Next ADR: 032.
