/**
 * A short, stable code for a crash ("E-7K2QF"): the same error gives the same code on every device,
 * so a merchant can read it out to support. Not a secret and not unique; just a fingerprint.
 */
export function errorCode(error: unknown): string {
  const text = error instanceof Error ? `${error.name}:${error.message}` : String(error);
  let hash = 2166136261; // FNV-1a, 32 bit
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `E-${(hash >>> 0).toString(36).toUpperCase().padStart(7, '0').slice(-5)}`;
}

/** The lines "Salin detail" copies: enough for support, nothing from the store's data. */
export function errorReport(error: unknown, path: string, when: Date): string {
  const message = error instanceof Error ? error.message : String(error);
  return [`Pikul ${errorCode(error)}`, `Path: ${path}`, `Time: ${when.toISOString()}`, `Error: ${message.slice(0, 300)}`, `Browser: ${navigator.userAgent}`].join('\n');
}
