import { useState } from 'react';
import { errorCode, errorReport } from '../../lib/errorCode';
import { DATE_LOCALE, t } from '../../i18n';
import { btnPrimary, btnSecondary } from '../ui/styles';
import { SystemScreen, slipTime } from '../ui/SystemScreen';

interface CrashScreenProps {
  error: unknown;
  title?: string;
  description?: string;
  /** Inside AppShell the menu still works, so "Coba lagi" re-renders the page instead of reloading. */
  onRetry?: () => void;
  inShell?: boolean;
}

/** Shown when the interface fails (error boundary) or the store cannot be opened (boot error). */
export function CrashScreen({ error, title, description, onRetry, inShell = false }: CrashScreenProps) {
  const [when] = useState(() => new Date());
  const [copied, setCopied] = useState(false);
  const path = window.location.pathname;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(errorReport(error, path, when));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <SystemScreen
      inShell={inShell}
      title={title ?? t('Ada yang tidak beres')}
      description={description ?? t('Halaman ini berhenti karena kesalahan di aplikasi. Muat ulang biasanya membereskannya.')}
      rows={[
        { label: t('Halaman'), value: path },
        { label: t('Waktu'), value: slipTime(DATE_LOCALE, when) },
      ]}
      total={{ label: t('Kode galat'), value: errorCode(error) }}
      actions={
        <>
          {onRetry ? (
            <button type="button" className={btnPrimary} onClick={onRetry}>
              {t('Coba lagi')}
            </button>
          ) : (
            <button type="button" className={btnPrimary} onClick={() => window.location.reload()}>
              {t('Muat ulang')}
            </button>
          )}
          <button type="button" className={btnSecondary} onClick={() => void copy()} aria-live="polite">
            {copied ? t('Detail tersalin') : t('Salin detail')}
          </button>
        </>
      }
      note={t('Penjualan yang sudah tersimpan aman di perangkat ini. Kalau terus terjadi, kirim detail ini ke Pikul lewat Bantuan.')}
    />
  );
}
