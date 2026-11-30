import { describe, expect, it } from 'vitest';
import { resumeStep } from './signupDraft';
import { localPhone } from './storeSetup';

describe('unfinished sign-up (ADR-030)', () => {
  const now = Date.UTC(2026, 10, 30, 8);
  it('picks up on the shop step while the ticket is valid, on the code step for 10 minutes, else at the start', () => {
    expect(resumeStep(null, now)).toBe('start');
    expect(resumeStep({ ownerName: 'Siti', email: 's@w.id', ticket: 'a'.repeat(64), expiresAt: now + 1 }, now)).toBe('details');
    expect(resumeStep({ ownerName: 'Siti', email: 's@w.id', ticket: 'a'.repeat(64), expiresAt: now - 1 }, now)).toBe('start');
    expect(resumeStep({ ownerName: 'Siti', email: 's@w.id', codeSentAt: now - 9 * 60_000 }, now)).toBe('code');
    expect(resumeStep({ ownerName: 'Siti', email: 's@w.id', codeSentAt: now - 11 * 60_000 }, now)).toBe('start');
  });
});

describe('sign-up phone on the store profile', () => {
  it('writes Indonesian mobile numbers the way a shop does, and keeps anything else as typed', () => {
    expect(localPhone('6281234567890')).toBe('0812 3456 7890');
    expect(localPhone('+62 812-3456-7890')).toBe('0812 3456 7890');
    expect(localPhone('0812 3456 7890')).toBe('0812 3456 7890');
    expect(localPhone('021 555 1234')).toBe('021 555 1234');
    expect(localPhone('')).toBe('');
  });
});
