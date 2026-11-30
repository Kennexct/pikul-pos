/**
 * Unfinished sign-up on this device (ADR-030), so closing the tab does not lose the steps already done:
 * after the code is sent → back on the code step (10 minutes); after the code is right → back on the shop step (24 hours).
 * Holds no password and no shop details, only the name, email and the server's ticket.
 */
export interface SignupDraft {
  ownerName: string;
  email: string;
  /** Set when the code was mailed. */
  codeSentAt?: number;
  /** Set when the code was right; proves the email until `expiresAt`. */
  ticket?: string;
  expiresAt?: number;
}

const KEY = 'kk.signupDraft';
export const CODE_TTL_MS = 10 * 60_000;

export function readDraft(): SignupDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as SignupDraft | null;
    return d && typeof d.email === 'string' && typeof d.ownerName === 'string' ? d : null;
  } catch {
    return null;
  }
}

export function saveDraft(d: SignupDraft | null): void {
  try {
    if (d) localStorage.setItem(KEY, JSON.stringify(d));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: the steps still work, only resuming does not */
  }
}

export type SignupStep = 'start' | 'code' | 'details';

/** Where an unfinished sign-up picks up. */
export function resumeStep(d: SignupDraft | null, now: number): SignupStep {
  if (!d) return 'start';
  if (d.ticket && (d.expiresAt ?? 0) > now) return 'details';
  if (d.codeSentAt && now - d.codeSentAt < CODE_TTL_MS) return 'code';
  return 'start';
}
