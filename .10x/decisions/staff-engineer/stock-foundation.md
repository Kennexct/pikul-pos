# Staff engineer — stock foundation (2026-12-18)
- Feature ids are a closed union type; server rejects unknown ids on save, the app ignores unknown ids in the pass.
- Follow existing patterns: `saveAndQueue` for synced writes; permission rule like `priceChangePermission` (`services/priceChange.ts`); `SettingsSection` + `EditLock`; admin cards like `TrialSetting`.
- Files < 400 lines, no `any`, no `console.log`, i18n via `t()` + `en.ts`, design tokens only, `ds:check`, MEMORY.md tables when a shared piece changes.
