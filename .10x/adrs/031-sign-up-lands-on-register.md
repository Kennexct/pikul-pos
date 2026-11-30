# ADR-031: After sign-up, open the register (no first-time journey)

**Status:** Accepted — Kenny: "after merchant done sign up and fill details of store profile, make sure redirect to register page" (2026-11-30)
**Date:** 2026-11-30
**Feature:** setup-wizard (part 1)
**Author:** 10x-Team (PM + Architect)

## Context
Since ADR-030 sign-up asks for the shop's name, WhatsApp and address. The app then still opened the ADR-009 first-time journey (language → "Toko Anda" with the name again → payment methods → "Cara kerja Pikul"), so a merchant answered the shop questions twice before seeing the register.

## Decision
- When boot decides `setup` (no store on the device or the account) and a store name is known (account profile from `/api/sync/store`, else what sign-up typed on this device), the app makes the store right away from those details with the default payment methods (Tunai, QRIS, Transfer) and opens the register (Kasir, `/app/`). The address bar is reset to `/app/`.
- The rule lives in `services/signupSetup.ts` (`signupSetup(fromAccount, typed)` → `StoreSetup | null`), shared with `completeOnboarding`.
- The first-time journey stays for a device with no sign-up details: "Buat toko baru saja" (offline, store not ready, other store), and builds without accounts.
- Language and payment setup move to the setup guide (part 2, proposal pending Kenny's OK). Until then: the language defaults to the browser's, QRIS is on with no image, and "Langkah awal" on the register already asks for the QRIS image.
- Selling stays offline: the store is made in Dexie; the upload runs after, as before.

## Consequences
- One fewer screen set after sign-up; the shop details are asked once.
- A second device signing in before the first finished uploading still sees "Toko belum siap" (ADR-025), unchanged.
- e2e: `account.sign_up` now ends on the register (`wait_register`); v17, v18, v19, v21, v23, v25, v27, v28 updated.
