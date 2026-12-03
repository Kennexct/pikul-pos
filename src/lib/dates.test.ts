import { describe, expect, it } from 'vitest';
import { fmtDate, fmtDateLong, fmtDateTime, fmtDay, fmtDayFull, fmtDayLong, fmtMonth, fmtTime } from './dates';

// 3 Dec 2026, 14:05 in Jakarta (UTC+7).
const AT = Date.parse('2026-12-03T07:05:00Z');
const TZ = 'Asia/Jakarta';

describe('dates (the only formats shown to people)', () => {
  it('formats moments in the given time zone', () => {
    expect(fmtDate(AT, TZ)).toBe('3 Des 2026');
    expect(fmtDateLong(AT, TZ)).toBe('3 Desember 2026');
    expect(fmtDateTime(AT, TZ)).toBe('3 Des 2026, 14.05');
    expect(fmtTime(AT, TZ)).toBe('14.05');
  });

  it('accepts a timestamp, an ISO string or a Date', () => {
    expect(fmtDate('2026-12-03T07:05:00Z', TZ)).toBe(fmtDate(new Date(AT), TZ));
  });

  it('formats calendar days without any time zone shift', () => {
    expect(fmtDay('2026-12-03')).toBe('3 Des');
    expect(fmtDayLong('2026-12-03')).toBe('Kamis, 3 Desember');
    expect(fmtDayFull('2026-12-03')).toBe('Kamis, 3 Desember 2026');
    expect(fmtMonth('2026-12')).toBe('Desember 2026');
  });
});
