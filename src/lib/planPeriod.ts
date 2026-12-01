import { t } from '../i18n';

/** "/ bulan", "/ 6 bulan", "/ tahun" for the usual plan lengths, else "/ N hari" (ADR-031). */
export function planPeriod(days: number): string {
  if (days === 30 || days === 31) return t('/ bulan');
  if (days >= 180 && days <= 183) return t('/ 6 bulan');
  if (days === 365 || days === 366) return t('/ tahun');
  return t('/ {0} hari', days);
}
