# ADR-030: Sign-up in steps (name + email → code → shop), console trial length, admin contact edits

**Status:** Accepted — Kenny: "signup page just show name, email > OTP > fill in business details > Business name, phone number, address and password", admin "can change email and whatsapp phone number", "change the trial length by default" (2026-11-30)
**Date:** 2026-11-30
**Feature:** signup-steps
**Author:** 10x-Team (PM + Architect + Security)

## Context
ADR-029 put a code in front of the whole sign-up form: six fields before the merchant learns whether their email works. Industry sign-ups ask for the least first (name + email), confirm the email, then ask for the rest, and let people resume after closing the tab. The trial (14 days) was a constant, and the console could only add trial days, not edit a merchant's email or WhatsApp. Sign-up asked for a city, which the shop profile does not have; the shop profile has an address.

## Decision
- **Three steps, account made only at the end.**
  1. `POST /api/auth/signup/code {ownerName, email}`: checks both, refuses a taken email, same limits as ADR-029 (60 s per email, 20 per IP per hour), mails the code.
  2. `POST /api/auth/signup/verify {email, code}`: uses the code up and returns a **ticket** (32 random bytes) valid for **24 hours**. Its SHA-256 (`ticket:<email>:<ticket>`) replaces the code in `login_codes`; 5 wrong tickets void it.
  3. `POST /api/auth/signup {ownerName, email, ticket, storeName, phone, address?, password}`: makes the account and session; the ticket is deleted. Wrong/expired → `ticket_expired`.
  ADR-029 clients that send `code` with the whole form still work. Without email set up, step 2 is skipped (no ticket needed).
- **Resume.** The app keeps `{ownerName, email, codeSentAt | ticket, expiresAt}` in `localStorage` (`kk.signupDraft`, no password, no shop data). Reopening `/app/` goes back to the code step (10 min) or the shop step (24 h). The code step checks itself at the 6th digit and limits "Kirim ulang" to once a minute.
- **Address replaces city** at sign-up (optional, max 200). `accounts.address` added; `city` stays for older accounts.
- **Shop profile sync.** `GET /api/sync/store` returns `profile.phone` + `profile.address`. The first store on a device starts with them (phone written as `0812 3456 7890`). A store made before sign-up gets them only where its fields are empty.
- **Trial length setting.** `app_settings` table, key `trial_days` (1–90, default 14 when absent). `GET/POST /api/admin/settings`; used by sign-up, `/api/auth/options` (`trialDays`, sign-up page copy) and `/api/public/landing` (the landing rewrites "14 hari"). Existing trials do not change.
- **Per-merchant trial end.** `/grants` also takes `{endsOn: 'YYYY-MM-DD', reason}` (today … +365 days, ends 23:59:59 WIB); the grant row records the signed day difference (constraint widened to −400…400). Adding 1–60 days stays.
- **Contact edits.** `POST /api/admin/merchants/:id/contact {email, phone}` (normalised, email unique, audited `merchant.contact`). Sets `accounts.contact_edited_at`; from then on the console shows the admin's WhatsApp over the shop phone, and shows the receipt phone separately when it differs. Sessions stay; the next pass refresh carries the new email.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| Make the account at the code step, ask the shop later in the app | Resume across devices | Accounts without a password/WhatsApp in the admin list; needs a "profile incomplete" gate in an offline app | Admin list stays clean; 24 h ticket covers "closed the tab" |
| Password right after the code (own step) | Account secured earlier | A fourth screen; Kenny asked for password with the business details | Same safety: no account exists before step 3 |
| Stateless signed ticket (JWT) | No row | Cannot be voided, needs another secret | `login_codes` row already exists per email |
| WhatsApp optional | Fewer fields | Admin loses the contact channel Kenny uses for follow-up | Address optional instead |

## Consequences
### Positive
- First screen is two fields; half-finished sign-ups are never accounts; phone/address land on receipts without retyping.
- Kenny changes the trial without a deploy.
### Negative
- Migration 008 must run before deploying v0.24 (`address` column is written at sign-up).
- Resume works per device/browser only.
