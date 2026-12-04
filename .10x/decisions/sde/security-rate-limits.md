# SDE — security-rate-limits (ADR-039, v0.31.1)

Built:
- `takeRate(key, since, max, at)` on `AdminRepo`: Neon = transaction with `pg_advisory_xact_lock(hashtext(key))` + conditional insert into `rate_events`; memory = synchronous check-and-push.
- `claimCodeAttempt(email, now, max)` on `Repo` (Neon conditional `update … returning code_hash`); `bumpLoginAttempts` removed.
- `server/codeLimits.ts`: `mayIssueCode` (5/h + 10/day per email, keyed on sha256, checked before the account lookup) and `mayCheckCode` (30 / 15 min per IP → `locked`).
- `checkCode` / `checkTicket` compare only after a claim. Per-IP check cap in verify, reset, sign-up verify, sign-up (email on).
- Admin login: global lock removed; per-IP failure lock kept; atomic 10 tries / 15 min per IP.
- Change password: 5 tries/h per account (`locked`).
- Receipt email: 20/day trial, 100/day paid, 5/day per recipient; trial From = plain "Pikul".
- Checkout, sync replace, sign-up code per IP moved to `takeRate`.
- New client error `too_many_codes` (Indonesian + English).

Deviations: campaign events and daily totals keep `countRate`/`addRate` (they count valid posts only; analytics).
Tech debt: password login and sign-up per IP still count-then-add (finding #4b, low, not chosen).
