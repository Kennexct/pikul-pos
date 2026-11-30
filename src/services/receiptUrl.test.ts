import { afterEach, describe, expect, it, vi } from 'vitest';

describe('receiptUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('uses the public site address when APP_ORIGIN was set at build time', async () => {
    vi.stubEnv('VITE_APP_ORIGIN', 'https://www.pikulpos.site/');
    const { receiptUrl } = await import('./receiptShare');
    expect(receiptUrl('AbCdEfGhIjKlMnOpQrStUv')).toBe('https://www.pikulpos.site/r/AbCdEfGhIjKlMnOpQrStUv');
  });

  it('falls back to the given origin when no public address is set', async () => {
    vi.stubEnv('VITE_APP_ORIGIN', '');
    const { receiptUrl } = await import('./receiptShare');
    expect(receiptUrl('tok', 'http://localhost:4173')).toBe('http://localhost:4173/r/tok');
  });
});
