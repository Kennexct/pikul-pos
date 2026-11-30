# ADR-029: Sign-up confirms the email with a 6-digit code before the account exists

**Status:** Accepted — Kenny: "every sign up, it should has otp first, if match, then user can continue to use pikulpos" (2026-11-30)
**Date:** 2026-11-30
**Feature:** signup-otp
**Author:** 10x-Team (Architect + Security)

## Context
ADR-023 made sign-up email + password and created the account (and session) at once, because no Resend domain was verified. Anyone could sign up with an address they do not own, and receipt email, password reset and admin contact then go to a stranger. The domain `pikulpos.site` is now live, so Resend can be verified.

## Decision
- With email set up (`RESEND_API_KEY` + `MAIL_FROM`), sign-up has two steps:
  1. `POST /api/auth/signup/code` with the whole form. The server checks every field (same errors as sign-up), refuses a taken email (409 `email_taken`), waits 60 s between codes per email (`too_soon`), allows 20 code requests per IP per hour (`too_many_signups`), then mails a 6-digit code (subject "Kode verifikasi Pikul").
  2. `POST /api/auth/signup` with the form plus `code`. No code → `code_required`; wrong/expired/5 tries → `invalid_code` / `code_expired` / `too_many_attempts`. Only a matching code makes the account, starts the trial and returns the session.
- Codes reuse `login_codes` (hashed, 10 min, 5 tries, one per email, used once). No migration.
- `GET /api/auth/options` adds `signupCode`; the sign-up screen shows "Lanjut, kirim kode ke email", then the code step ("Ubah data", "Kirim ulang kode"). If the options call failed, a `code_required` answer moves the screen to the code step.
- Without email set up, sign-up stays one step (ADR-023), so a deploy without Resend never blocks sign-ups. `DEV_EMAIL_CODES=1` (dev only) turns the code step on with codes printed to the log, for e2e.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| Make the account, then lock the app until the email is verified | Account row exists for follow-up | New "unverified" state in the pass, offline app must enforce it, admin sees junk rows | More moving parts; Kenny asked for "OTP first" |
| Magic link instead of a code | One tap | Opens in the mail app's browser, not the installed PWA | Codes work on any device |
| Refuse every sign-up when Resend is missing | Strict | Production sign-up breaks until DNS verifies | Kenny is mid-setup; enforcement turns on with the keys |

## Consequences
### Positive
- Every new account owns its email. Fake/typo addresses never become accounts.
### Negative
- Sign-up needs Resend to be up; a Resend outage blocks new sign-ups (sign-in and selling are unaffected).
### Risks
- Email bombing through the code endpoint → 60 s per email + 20 per IP per hour.
- Accounts made before this change are not re-verified.

## Dependencies
ADR-023 (sign-up form, `login_codes`), ADR-013 (access pass unchanged).
