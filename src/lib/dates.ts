import { DATE_LOCALE } from '../i18n';

/**
 * The only date and time formats shown to people (MASTER.md "Dates"). Pages never build their own
 * Intl.DateTimeFormat; `ds-map --check` flags one outside src/lib. Examples are id-ID; en-GB follows the language switch.
 *
 * Moments (a timestamp, ISO string or Date), shown in `timeZone` (default: the device):
 *   fmtDate      3 Des 2026
 *   fmtDateLong  3 Desember 2026          (deadlines: trial, subscription, promo end)
 *   fmtDateTime  3 Des 2026, 14.05
 *   fmtTime      14.05
 * Calendar days ("YYYY-MM-DD" business dates, "YYYY-MM" months), no time zone shift:
 *   fmtDay       3 Des
 *   fmtDayLong   Kamis, 3 Desember
 *   fmtDayFull   Kamis, 3 Desember 2026
 *   fmtMonth     Desember 2026
 */
type Moment = number | string | Date;

const MOMENT = {
  date: { day: 'numeric', month: 'short', year: 'numeric' },
  dateLong: { day: 'numeric', month: 'long', year: 'numeric' },
  dateTime: { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' },
  time: { hour: '2-digit', minute: '2-digit' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

const DAY = {
  day: { day: 'numeric', month: 'short' },
  dayLong: { weekday: 'long', day: 'numeric', month: 'long' },
  dayFull: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  month: { month: 'long', year: 'numeric' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

const cache = new Map<string, Intl.DateTimeFormat>();

function formatter(key: string, options: Intl.DateTimeFormatOptions, timeZone: string | undefined): Intl.DateTimeFormat {
  const id = `${key}|${timeZone ?? ''}`;
  let f = cache.get(id);
  if (!f) {
    f = new Intl.DateTimeFormat(DATE_LOCALE, timeZone ? { ...options, timeZone } : options);
    cache.set(id, f);
  }
  return f;
}

const toDate = (at: Moment): Date => (at instanceof Date ? at : new Date(at));
const moment = (key: keyof typeof MOMENT) => (at: Moment, timeZone?: string): string => formatter(key, MOMENT[key], timeZone).format(toDate(at));
/** "YYYY-MM-DD" or "YYYY-MM" read as a calendar day in UTC, so no device time zone can move it. */
const calendar = (key: keyof typeof DAY) => (day: string): string =>
  formatter(key, DAY[key], 'UTC').format(new Date(`${day.length === 7 ? `${day}-01` : day.slice(0, 10)}T00:00:00Z`));

export const fmtDate = moment('date');
export const fmtDateLong = moment('dateLong');
export const fmtDateTime = moment('dateTime');
export const fmtTime = moment('time');
export const fmtDay = calendar('day');
export const fmtDayLong = calendar('dayLong');
export const fmtDayFull = calendar('dayFull');
export const fmtMonth = calendar('month');
