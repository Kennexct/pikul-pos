import { DATE_LOCALE, t } from '../i18n';
import * as dates from '../lib/dates';
import { formatRupiah } from '../lib/money';
import type { AccountView, Payment } from './api';

/** Display helpers for the business console. Times are shown in Asia/Jakarta (WIB); formats come from lib/dates. */
const TZ = 'Asia/Jakarta';
const numFmt = new Intl.NumberFormat(DATE_LOCALE);
const pctFmt = new Intl.NumberFormat(DATE_LOCALE, { style: 'percent', maximumFractionDigits: 0 });

export const rp = formatRupiah;
export const num = (n: number) => numFmt.format(n);
export const pct = (part: number, whole: number) => (whole > 0 ? pctFmt.format(part / whole) : '–');
const pct1Fmt = new Intl.NumberFormat(DATE_LOCALE, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** One decimal, for click rates ("4,9%"). */
export const pct1 = (part: number, whole: number) => (whole > 0 ? pct1Fmt.format(part / whole) : '–');
export const fmtDate = (ms: number) => dates.fmtDate(ms, TZ);
export const fmtDateTime = (ms: number) => dates.fmtDateTime(ms, TZ);
/** YYYY-MM-DD → "21 Nov". */
export const fmtDay = dates.fmtDay;
export const fmtDayLong = dates.fmtDayLong;
/** YYYY-MM → "November 2026". */
export const fmtMonth = dates.fmtMonth;

export function ago(ms: number | null, now: number): string {
  if (ms === null) return t('Belum pernah');
  const days = Math.floor((now - ms) / 86_400_000);
  if (days <= 0) return t('Hari ini');
  if (days === 1) return t('Kemarin');
  return t('{0} hari lalu', days);
}

/** "3 hari lagi" / "lewat 2 hari". */
export function until(ms: number, now: number): string {
  const days = Math.ceil((ms - now) / 86_400_000);
  if (days > 1) return t('{0} hari lagi', days);
  if (days === 1) return t('Besok');
  if (days === 0) return t('Hari ini');
  return t('Lewat {0} hari', -days);
}

export const STATUS_LABEL: Record<AccountView['status'], string> = {
  trial: t('Masa coba'),
  paid: t('Berbayar'),
  expired: t('Kedaluwarsa'),
};
export const STATUS_CLASS: Record<AccountView['status'], string> = {
  trial: 'bg-subtle text-ink-soft',
  paid: 'bg-brand-50 text-brand-700',
  expired: 'bg-danger-50 text-danger-700',
};

export const METHOD_LABEL: Record<Payment['method'], string> = {
  transfer: t('Transfer bank'),
  qris: 'QRIS',
  ewallet: t('E-wallet'),
  cash: t('Tunai'),
  other: t('Lainnya'),
};

export const PAY_TYPE_LABEL: Record<string, string> = {
  cash: t('Tunai'),
  qris: 'QRIS',
  transfer: t('Transfer bank'),
  ewallet: t('E-wallet'),
  other: t('Lainnya'),
};

export const WEEKDAYS = [t('Minggu'), t('Senin'), t('Selasa'), t('Rabu'), t('Kamis'), t('Jumat'), t('Sabtu')];

/** Today in WIB as YYYY-MM-DD, and n days before it. */
export const todayWib = (now = Date.now()) => new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);
export const daysBefore = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
