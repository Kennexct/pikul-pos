# Security — stock foundation

## v0.32.0 (2026-12-18)
- Save is behind `requireAdmin`; input strictly validated (slug keys ≤ 50, known feature ids, booleans); audited with before/after.
- Pass stays ES256-signed; a forged `features` claim fails verification. Unknown ids in a valid pass are dropped.
- Enforcement is client-side by design (ADR-040): tampering unlocks only the merchant's own screens over their own data. No new public endpoint; `featurePlans` in `/api/billing` needs the merchant bearer and only lists plan names already public on the landing page.

## v0.33.0 Stok & HPP (2026-12-18)
- Stock in, opname and starting stock check `StoreRules.stockPermission` (default owner PIN) in the service, not only the UI; opname writes an audit event with actor, reason and value.
- No new server route: records sync through the existing authenticated `/api/sync` with the store scope checks. A staff device could still forge moves offline, same trust level as orders today (accepted, ADR-041).
- Feature off: page locked, sales keep writing moves (Kenny's choice), so no data gap on upgrade; locking is UX, not a security boundary.
- Selling never waits on stock or network: the sale path reads only the Dexie cache.
