# Security fixes from the 2026-12-04 audit — design (approved 2026-12-04: Kenny chose #1, #2, #4, #5)

Source: audit report `security-audit/2026-12-04-security-audit.md` (project files). Findings #1, #2, #4, #5 in this PR; #3 (storage quotas) and #6 (campaign stat noise) are separate decisions.

## Root cause
Every limit does `countRate` → work → `addRate` in separate statements, so N parallel requests all pass. Login codes do `getLoginCode` → compare → `bumpLoginAttempts` the same way, and every resend resets `attempts` to 0.

## Design

### A. One atomic limit: `repo.takeRate(key, since, max, at) → boolean`
- Neon: one transaction `[select pg_advisory_xact_lock(hashtext(key)), insert into rate_events (key, at) select key, at where (select count(*) from rate_events where key = $1 and at >= $since) < $max returning 1]`. The lock serialises callers on the same key; the second statement runs after the lock with a fresh snapshot (READ COMMITTED), so it sees every earlier committed take. Returns true when a row was inserted.
- Memory repo: same check-and-push synchronously.
- Uses the existing `rate_events` table and index. **No migration.**
- `countRate`/`addRate` stay for "count failures only" cases (password login, admin login), where a success must not use up the budget. Admin login also gets an atomic per-IP *attempt* limit with `takeRate`, so parallel guesses are bounded (see C).

### B. Sign-in / reset / sign-up codes (finding #1)
- `repo.claimCodeAttempt(email, now) → { codeHash } | null`: `update login_codes set attempts = attempts + 1 where email = $1 and attempts < 5 and expires_at >= $now returning code_hash`. Compare only after a claim succeeds; a correct code deletes the row. Parallel guesses can never exceed 5 per code.
- Codes per email: at most **5 per hour and 10 per day** (`takeRate('code:email:<sha256>')`), on top of the 60 s resend gap. Applies to `/api/auth/code` and `/api/auth/signup/code`.
- Per-IP code checks: at most **30 per 15 min** across `/verify`, `/reset`, `/signup/verify`, `/signup` (code path).
- Result: ≤50 guesses per email per day → about 1 in 20,000 per day instead of unbounded.
- Resend still resets `attempts` (otherwise anyone could lock a victim out by burning their 5 tries); the per-email daily cap is what bounds the total.
- Signup ticket check (`checkTicket`) uses the same claim.

### C. Admin login (finding #4)
- Remove the global hard lock (`admin_fail:all` ≥ 20 → 429) that lets anyone lock Kenny out. Keep 5 failures / 15 min per IP.
- Add an atomic per-IP attempt limit (`takeRate('admin_try:ip', 15 min, 10)`) so parallel guesses can't pass the per-IP check.
- No global limit: the password is ≥ 12 characters, so a distributed guess at 10 tries per IP per 15 min is not a practical threat, while a global lock is a free denial of service.

### D. Change password (finding #5)
- `takeRate('pw_change:<account>', 1 h, 5)` before checking the current password, same as `syncReplace`. Wrong-password answers unchanged.

### E. Receipt email (finding #2)
- Atomic `takeRate`.
- Per account per day: **100 when paid, 20 during trial or expired**.
- Per recipient: **5 per day per account** (`receipt_mail:<account>:<sha256(to)>`).
- From name: shop name stays for paid accounts; trial accounts send as plain `Pikul` with the shop name only in the subject.

### Also switched to `takeRate` (same race, no behaviour change)
signup code per IP, checkout per account, sync replace. Campaign events and daily totals keep counting only valid posts (analytics, no security effect). Password login and sign-up per IP keep counting only failures/successes (finding #4b, out of scope).

## Errors and UI
No new error codes: existing `too_soon`, `too_many`, `too_many_signups`, `locked` (429). The app already shows a message for 429 on these screens; verify copy for code screens.

## Tests
- Unit (memory repo): parallel `Promise.all` of 20 wrong codes → exactly 5 checked, rest `too_many_attempts`; 6th code request in an hour → 429; per-IP verify cap; admin global lock gone; change-password limit; receipt per-recipient and trial cap; `takeRate` boundary.
- Neon: `takeRate` SQL run against local Postgres 16 with 20 concurrent connections → exactly `max` rows.
- Full checks: typecheck, i18n:check, npm test, build, e2e sign-in/sign-up scripts on phone + tablet.

## Out of scope
- #3 storage quotas (needs per-account numbers and a migration) — follow-up.
- #6 campaign stat inflation — accept as approximate.
- #7 Google + email-off pre-claim — depends on deploy config (Kenny to confirm Resend is always on).
