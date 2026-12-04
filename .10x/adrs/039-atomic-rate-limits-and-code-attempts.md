# ADR-039: Atomic rate limits and per-code attempt claims

**Status:** Accepted
**Date:** 2026-12-04
**Feature:** security-rate-limits (audit `security-audit/2026-12-04-security-audit.md`, findings #1, #2, #4, #5)
**Author:** 10x-Team (Architect + Security Engineer)

## Context
Every server limit read `rate_events` with `countRate`, did the work, then wrote with `addRate`. Login codes read `attempts`, compared, then bumped. Parallel requests all pass the check, so the 5-tries limit on 6-digit codes could be beaten (account takeover), the 100/day receipt mail cap was soft, and the admin global lockout (20 failures from anywhere) let anyone lock the console.

## Decision
1. `repo.takeRate(key, since, max, at): Promise<boolean>` — one Neon transaction: `pg_advisory_xact_lock(hashtext(key))`, then `insert into rate_events … where (count in window) < max returning 1`. Serialised per key; READ COMMITTED gives the insert a fresh snapshot after the lock. No migration (existing `rate_events` + index).
2. `repo.claimCodeAttempt(email, now)` — `update login_codes set attempts = attempts + 1 where email = $1 and attempts < 5 and expires_at >= $now returning code_hash`. The hash is compared only after a claim. Used by `checkCode` and `checkTicket`.
3. Code issuing: 5 per hour and 10 per day per email (key on sha256 of the email), plus the existing 60 s gap. Code checks: 30 per 15 min per IP across verify, reset, sign-up verify and sign-up.
4. Admin login: no global lock; 5 failures per IP per 15 min (unchanged) plus an atomic 10 tries per IP per 15 min.
5. Change password: 5 tries per hour per account.
6. Receipt email: 100/day paid, 20/day trial or expired; 5/day per recipient; trial accounts send as "Pikul" (shop name only in the subject).
7. Other count-then-add sites with no semantic change (signup code per IP, checkout, campaign events, daily totals, sync replace) switch to `takeRate`.

## Alternatives Considered
| Alternative | Pros | Cons | Why not |
|---|---|---|---|
| Counter table with `on conflict do update set n = n + 1` | Row lock, one statement | Fixed windows, new table + migration | Needs migration 011 before deploy; sliding window already exists |
| `serializable` transaction on `rate_events` | No advisory lock | Retries on serialization failure; Neon HTTP gives no retry loop | More failure handling for the same result |
| Keep attempts across resends (no reset) | Fewer guesses | Anyone can lock a victim out of code sign-in | Trades takeover for denial of service; per-email daily cap bounds guesses instead |
| Cloudflare rate-limiting rules | No code | Lives outside the repo, per-IP only, not on Vercel | Doesn't bound per-email guesses |

## Consequences
### Positive
- Guesses per email ≤ 50/day (≈1 in 20,000 per day); parallel requests can't exceed any limit.
- No migration; deploy is a plain code push.
### Negative
- One extra round trip (transaction) per limited request.
- A real user who asks for more than 10 codes in a day waits until tomorrow (can still use password or Google).
### Risks
- `hashtext` collisions only serialise two unrelated keys briefly; harmless.
- `rate_events` grows a little faster; the existing 2% cleanup still runs on insert.

## Dependencies
- Builds on ADR-020 (admin lockout), ADR-023 (codes, password login), ADR-028 (receipt email).
- Storage quotas (finding #3) will reuse `takeRate` in a later ADR.
