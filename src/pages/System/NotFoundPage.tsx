import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { btnPrimary, btnSecondary } from '../../components/ui/styles';
import { SystemScreen, slipTime } from '../../components/ui/SystemScreen';
import { APP_BASE, ROUTES } from '../../constants';
import { DATE_LOCALE, t } from '../../i18n';

/** An address inside /app/ that has no page (old link, typo). The menu stays, so the seller is one tap from Kasir. */
export function NotFoundPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [when] = useState(() => new Date());
  const canGoBack = window.history.length > 1;

  return (
    <SystemScreen
      inShell
      title={t('Halaman ini tidak ada')}
      description={t('Alamatnya mungkin salah ketik atau halamannya sudah dipindah. Data toko Anda tidak terpengaruh.')}
      rows={[
        { label: t('Alamat'), value: `${APP_BASE}${pathname}` },
        { label: t('Waktu'), value: slipTime(DATE_LOCALE, when) },
      ]}
      total={{ label: t('Kode'), value: '404' }}
      actions={
        <>
          <Link to={ROUTES.pos} className={btnPrimary}>
            {t('Ke Kasir')}
          </Link>
          {canGoBack && (
            <button type="button" className={btnSecondary} onClick={() => void navigate(-1)}>
              {t('Kembali')}
            </button>
          )}
        </>
      }
    />
  );
}
