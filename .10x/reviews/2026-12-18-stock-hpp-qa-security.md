# Review — v0.33.0 Stok & HPP (2026-12-18)

**QA:** pass. 424 unit tests, e2e v36 phone + tablet (stock in → recipe HPP → sell to zero → warn / block by setting → opname → report). Two phone layout bugs found and fixed. Known gap: add-on option recipes have no editor yet.

**Security:** pass. PIN rule enforced in services with audit on opname; no new endpoints; secrets unchanged. Offline forging of moves is the same accepted risk as orders.

**Release readiness:** ready for review with v0.32.0 in PR #38. No Neon migration.
