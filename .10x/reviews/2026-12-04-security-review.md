# Security review — 2026-12-04

Full audit report: project files `security-audit/2026-12-04-security-audit.md` (quick profile, source only).
Fixed on `claude/project-thread-drvt83` (ADR-039): #1 email code brute force, #2 receipt email relay, #4 admin global lockout, #5 change-password guessing. Evidence in `decisions/qa/security-rate-limits.md`.
Still open: #3 per-account storage quotas (medium), #4b merchant password-login lockout race (low), #6 landing campaign stats noise (low), #7 Google + email-off pre-claim (needs Kenny: is Resend always on?), Midtrans `status_code` hardening (rejected, optional).
