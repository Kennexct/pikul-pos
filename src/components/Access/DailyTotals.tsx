import { BarChart3 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { APP_EVENTS, emitAppEvent } from '../../lib/appEvents';
import { BILLING_ENABLED } from '../../services/account';
import { sendDailyTotals } from '../../services/dailyTotals';
import { sendCampaignEvents } from '../../services/campaignEvents';
import { useAccessStore } from '../../store/useAccessStore';
import { useSessionStore } from '../../store/useSessionStore';
import { t } from '../../i18n';
import { btnPrimary } from '../ui/styles';
import { Sheet } from '../ui/Sheet';

const FIRST_DELAY_MS = 5_000;
const EVERY_MS = 30 * 60_000;
const ONLINE_DELAY_MS = 4_000;
// v2 since device sync (ADR-025): the notice now explains that the whole store is backed up, so it shows once more.
const NOTICE_KEY = 'kk.dailyTotalsNotice.v2';

const noticeSeen = () => {
  try {
    return localStorage.getItem(NOTICE_KEY) === '1';
  } catch {
    return true; // storage blocked: do not nag on every open
  }
};

/** The once-only notice is still to come on this device (the setup guide waits for it, ADR-034). */
export const isDailyNoticePending = (hasAccount: boolean): boolean => BILLING_ENABLED && hasAccount && !noticeSeen();

/**
 * ADR-020: sends the store's daily totals to Pikul in the background (5 s after open, every 30 min, when back online,
 * after Tutup kasir) and tells the owner once what is sent. Renders nothing else; never touches the sell path.
 */
export function DailyTotals() {
  const storeId = useSessionStore((s) => s.storeId);
  const account = useAccessStore((s) => s.claims?.sub ?? null);
  const [showNotice, setShowNotice] = useState(false);

  useEffect(() => {
    if (!BILLING_ENABLED || !account || !storeId) return undefined;
    // Campaign pop-up events (ADR-035) ride on the same background triggers.
    const send = () => {
      void sendDailyTotals(storeId);
      void sendCampaignEvents();
    };
    const first = window.setTimeout(send, FIRST_DELAY_MS);
    const every = window.setInterval(send, EVERY_MS);
    // Back online the pass is refreshed first, which replaces the refresh token; sending at the same moment with the
    // old token would get 401. Wait a little.
    let again: number | undefined;
    const onOnline = () => {
      window.clearTimeout(again);
      again = window.setTimeout(send, ONLINE_DELAY_MS);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener(APP_EVENTS.dayClosed, send);
    if (!noticeSeen()) setShowNotice(true);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
      window.clearTimeout(again);
      window.removeEventListener('online', onOnline);
      window.removeEventListener(APP_EVENTS.dayClosed, send);
    };
  }, [account, storeId]);

  if (!showNotice) return null;
  const close = () => {
    try {
      localStorage.setItem(NOTICE_KEY, '1');
    } catch {
      /* private mode */
    }
    setShowNotice(false);
    emitAppEvent(APP_EVENTS.dailyNoticeClosed);
  };
  return (
    <Sheet
      title={t('Ringkasan penjualan harian')}
      isOpen
      onClose={close}
      footer={
        <button type="button" className={`${btnPrimary} w-full`} onClick={close}>
          {t('Mengerti')}
        </button>
      }
    >
      <div className="flex gap-3">
        <BarChart3 aria-hidden size={22} className="mt-0.5 shrink-0 text-brand-600" />
        <div className="space-y-2 text-[15px] leading-relaxed text-ink-soft">
          <p>{t('Saat online, Pikul menerima ringkasan total penjualan harian toko Anda: jumlah transaksi, nilai penjualan, refund, jenis pembayaran, mode penjualan, dan jam ramai.')}</p>
          <p>{t('Data toko (menu, penjualan, pelanggan, staf) juga disinkronkan ke server Pikul supaya bisa dipakai di perangkat lain. Hanya akun Anda yang bisa membukanya. Ringkasan harian dipakai untuk layanan dan laporan Pikul.')}</p>
        </div>
      </div>
    </Sheet>
  );
}
