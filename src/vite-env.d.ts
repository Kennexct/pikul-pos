/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_SENTRY_DSN?: string;
  readonly VITE_PASS_PUBLIC_JWK?: string;
  readonly VITE_BILLING?: string;
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  /** Filled from APP_ORIGIN by vite.config.ts when VITE_APP_ORIGIN is not set. */
  readonly VITE_APP_ORIGIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
