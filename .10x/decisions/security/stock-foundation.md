# Security — stock foundation

## v0.32.0 (2026-12-18)
- Save is behind `requireAdmin`; input strictly validated (slug keys ≤ 50, known feature ids, booleans); audited with before/after.
- Pass stays ES256-signed; a forged `features` claim fails verification. Unknown ids in a valid pass are dropped.
- Enforcement is client-side by design (ADR-040): tampering unlocks only the merchant's own screens over their own data. No new public endpoint; `featurePlans` in `/api/billing` needs the merchant bearer and only lists plan names already public on the landing page.
