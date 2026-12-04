# QA — security-rate-limits

- New `server/codeLimits.test.ts`: 25 parallel wrong codes on verify and on reset → exactly 5 checked, password unchanged; right code after 4 wrong still works; 5/h and 10/day codes per email (known and unknown email answer the same); sign-up code shares the cap; 30 code checks / 15 min per IP across endpoints; change password 5 tries/h in parallel.
- `admin.test.ts`: no global lock (50 IPs fail, a new IP still signs in); 30 parallel guesses from one IP → ≤10 checked.
- `receipts.test.ts`: trial sends as plain Pikul, 20/day; 12 parallel sends to one recipient → 5; paid keeps 100/day.
- Real Postgres 16: 25 concurrent `takeRate` transactions → exactly 5 rows; 25 concurrent `claimCodeAttempt` → attempts 5, 5 claims; control without the lock → 25.
- Checks: typecheck, i18n:check, npm test (405), build, build:vercel; e2e v28 (sign-up with codes) and v18 (sign-up, sign-in, forgot, admin temp password) on phone + tablet.
