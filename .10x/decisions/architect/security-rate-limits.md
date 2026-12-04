# Architect — security-rate-limits (ADR-039)

- One primitive, `takeRate` (check + record atomically per key via advisory lock), on `AdminRepo`; memory repo mirrors it synchronously.
- Login codes: `claimCodeAttempt` replaces read/compare/bump; compare only after the claim.
- Limits live next to their handlers as exported constants (tests import them).
- Failure modes: DB error → 500 (same as today); limit hit → existing 429 codes (`too_soon`, `too_many`, `too_many_signups`, `locked`, `too_many_attempts`).
- No client change needed: the app already shows 429 messages on these screens.
