import { describe, expect, it } from 'vitest';
import { errorCode } from './errorCode';

describe('errorCode', () => {
  it('is stable for the same error and short', () => {
    const a = errorCode(new Error('db closed'));
    expect(a).toBe(errorCode(new Error('db closed')));
    expect(a).toMatch(/^E-[0-9A-Z]{5}$/);
  });

  it('differs for different errors', () => {
    expect(errorCode(new Error('a'))).not.toBe(errorCode(new Error('b')));
    expect(errorCode('plain')).toMatch(/^E-[0-9A-Z]{5}$/);
  });
});
