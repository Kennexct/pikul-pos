# ADR-037: Campaign results — pop-up views, clicks and closes

**Status:** Accepted
**Date:** 2026-12-01
**Feature:** campaign-analytics (plan: project folder `campaign-analytics/2026-12-01-campaign-analytics-plan.md`)
**Author:** 10x-Team (Architect + Staff Engineer + Security)

## Context
Kenny wants to see how each promo campaign performs: views, clicks, closes, per placement (landing, app, first register opening) and over time, plus whether it led to payments. Nothing was counted. The register pop-up can show offline (ADR-020), selling must never wait on the network, and Kenny chose **totals only**: the console must never show which merchant clicked (2026-12-01).

## Decision
1. **One event table** `campaign_events` (migration 010): `id` (client UUID), campaign, surface (`landing|app|register`), kind (`impression|click|dismiss`), time, `account_id` (app, from the refresh token) or `visitor_id` (landing, random id in localStorage), device class (`phone|tablet|desktop`), app version. No IP, no user agent. Raw rows kept 13 months; queries aggregate on read.
2. **Definitions.** A view = pop-up on screen ≥ 1 s while the tab is visible (or a click before that). A close = closed without a click after a view. Reach = distinct accounts/visitors. CTR = clicks ÷ views.
3. **App: offline queue.** `recordCampaignEvent` only writes to Dexie table `campaignEvents` (schema v7, max 500, 60 days, not in backups). `sendCampaignEvents` posts batches of ≤ 100 with the refresh token on the daily-totals triggers (5 s after open, every 30 min, 4 s after `online` so the pass refresh rotates the token first, after Tutup kasir) and 3 s after a click/close. 200 or 400 deletes the batch; anything else keeps it.
4. **Landing: one beacon per visit.** `src/landing/track.ts` holds events until the pop-up closes or the page is left and sends them with `sendBeacon`. The visitor id is shared with the app (same origin); when the app sends a batch it includes it and the server stores `visitor_accounts`, so a landing click can lead to a payment.
5. **Intake** `POST /api/campaign-events`: optional bearer (bad bearer = 401). Anonymous senders: landing only, ≤ 20 events, 300 posts/h per IP (CGNAT). Signed in: ≤ 100 events, 120 posts/h per account. Events that do not fit (unknown campaign, outside its dates ± 1 day, older than 60 days, in the future) are dropped one by one so a queue never sticks; duplicates are ignored.
6. **Payment funnel.** Clickers (account, or visitor linked to an account) who start (`checkouts`) or pay the campaign's promo plan within **7 days after a click**. Campaigns without a promo plan show "–".
7. **Console.** `GET /api/admin/campaigns/stats?days=7|30|90` (all campaigns + previous period) and `GET /api/admin/campaigns/<id>/stats?from&to[&format=csv]`. Responses carry counts only, never account ids, emails or order ids.

## Alternatives Considered
| Alternative | Why not |
|---|---|
| Third-party analytics (GA, Plausible) | Cookie/consent burden, no offline queue, cannot join with payments |
| Counter columns on `campaigns` | No reach, no per-day, no devices; double counts on retries |
| Daily rollup table now | Not needed at Pikul's volume; can be added later behind the same repo methods |
| Per-merchant click list | Kenny chose totals only |

## Consequences
- Kenny sees results per campaign and per placement; selling never waits on it.
- Anonymous landing events can be inflated by a determined script (rate limited per IP); numbers are for direction, not billing.
- A merchant who never comes back online after an offline view is not counted.
- Run migration 010 before deploying v0.28.
