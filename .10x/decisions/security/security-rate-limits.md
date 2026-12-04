# Security — security-rate-limits (findings #1, #2, #4, #5 of the 2026-12-04 audit)

- #1 code brute force: guesses per email ≤ 10 codes × 5 = 50/day regardless of concurrency (≈ 1 in 20,000/day). Per-IP cap slows spraying across emails.
- Trade-off accepted: anyone can use up an email's 10 codes for the day (code sign-in/reset waits); password and Google sign-in still work. Resend still resets the per-code counter, otherwise 5 wrong tries would lock the owner out.
- No enumeration added: `/api/auth/code` caps before the account lookup.
- #4: global admin lock removed; ≥12-char password + 10 tries/15 min/IP.
- #5: change password 5/h per account.
- #2: trial relay limited to 20/day, 5 per recipient, no shop name in From.
- Open: #3 storage quotas, #4b password-login lockout race, #6 campaign stats, #7 Google pre-claim when email is off.
