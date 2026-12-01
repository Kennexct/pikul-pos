# QA + security review — v0.25 Midtrans billing (2026-12-01)

**Verdict:** PASS

Security
- Price and days are taken from the server (plan + live promo) and frozen on the checkout; the client sends only `planId`.
- Notification: SHA-512 signature with the server key (constant-time compare), amount must equal the stored checkout, unknown orders are ignored with 200. A forged or replayed notification cannot extend an account: a valid signature needs the server key, and replays hit the idempotent ledger id.
- Server key only in Vercel (Sensitive); never sent to the client. No client key used.
- Status check is owner-only (other accounts get 404); order ids are format-checked before any lookup.
- Checkout creation is rate limited (10/h/account); the order id holds no secret.
- Webhook body goes through the router's 16 KB limit and JSON parsing.

QA
- 14 unit tests in `server/billing.test.ts` (prices, reuse, Snap failure, paid once, retries, bad signature, amount change, failed/expired, late notification, stacking, rate limit, type mapping, sandbox key).
- e2e v29 phone + tablet: landing prices, Bayar, return card, history. v18 regression passes.
- Not covered: a real Midtrans sandbox round trip (needs Kenny's keys and a public URL). Runbook step 7 covers it after deploy.
