# EM — security-rate-limits plan

1. `takeRate` + `claimCodeAttempt` in types, Neon and memory repos; tests.
2. Codes (#1): claim in `checkCode`/`checkTicket`; per-email issue caps in `requestCode`/`requestSignupCode`; per-IP check cap in verify/reset/signup verify/signup.
3. Admin login (#4): drop global lock, add atomic per-IP tries.
4. Change password (#5).
5. Receipt email (#2): trial/paid caps, per-recipient, From name.
6. Switch remaining count-then-add sites to `takeRate`.
7. Checks: typecheck, i18n, tests, build; real Postgres concurrency check of the SQL; e2e sign-in/sign-up on phone + tablet.
