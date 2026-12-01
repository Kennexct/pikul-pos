import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { btnGhost, btnSecondary, card } from '../../components/ui/styles';
import { formatRupiah } from '../../lib/money';
import { ApiError, checkoutStatus, type CheckoutResult } from '../../services/account';
import { useAccessStore } from '../../store/useAccessStore';
import { DATE_LOCALE, t } from '../../i18n';

const fmtDate = (ms: number) => new Date(ms).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
const POLL_MS = 5_000;
const MAX_POLLS = 12;

/**
 * Shown on Langganan after Midtrans sends the merchant back (`?bayar=<order id>`, ADR-031). Checks the order a few
 * times while it is pending; once paid it fetches a new access pass so the app knows the new end date.
 */
export function PaymentReturn({ onPaid }: { onPaid: () => void }) {
  const [params, setParams] = useSearchParams();
  const orderId = params.get('bayar');
  const refresh = useAccessStore((s) => s.refresh);
  const [result, setResult] = useState<CheckoutResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [polls, setPolls] = useState(0);
  // The parent passes a new function each render; the check must not re-run (and re-rotate the token) for that.
  const onPaidRef = useRef(onPaid);
  onPaidRef.current = onPaid;

  const check = useCallback(async () => {
    if (!orderId) return;
    try {
      const r = await checkoutStatus(orderId);
      setResult(r);
      setProblem(null);
      if (r.status === 'paid') {
        await refresh(); // a new access pass with the paid end date
        onPaidRef.current();
      }
    } catch (e) {
      setProblem(e instanceof ApiError && e.code === 'offline' ? t('Tidak ada internet. Status pembayaran dicek lagi saat online.') : t('Pembayaran ini tidak ditemukan.'));
    }
  }, [orderId, refresh]);

  useEffect(() => {
    void check();
  }, [check]);

  useEffect(() => {
    if (result?.status !== 'pending' || polls >= MAX_POLLS) return;
    const id = window.setTimeout(() => {
      setPolls((n) => n + 1);
      void check();
    }, POLL_MS);
    return () => window.clearTimeout(id);
  }, [result, polls, check]);

  if (!orderId) return null;
  const close = () => {
    params.delete('bayar');
    setParams(params, { replace: true });
  };

  const icon =
    result?.status === 'paid' ? <CheckCircle2 aria-hidden size={20} className="shrink-0 text-brand-600" /> : result && result.status !== 'pending' ? <XCircle aria-hidden size={20} className="shrink-0 text-danger-600" /> : <Clock aria-hidden size={20} className="shrink-0 text-warn-700" />;
  const title = !result
    ? (problem ?? t('Mengecek pembayaran…'))
    : result.status === 'paid'
      ? t('Pembayaran diterima. Langganan aktif sampai {0}.', fmtDate(result.until))
      : result.status === 'pending'
        ? t('Menunggu pembayaran {0}.', formatRupiah(result.amount))
        : result.status === 'expired'
          ? t('Waktu pembayaran habis. Tidak ada uang yang terpotong.')
          : t('Pembayaran gagal atau dibatalkan. Silakan coba lagi.');

  return (
    <div role="status" className={`${card} mb-4 flex flex-col gap-3 p-4`}>
      <p className="flex items-start gap-2 text-[15px] font-semibold text-ink">
        {icon}
        <span>{title}</span>
      </p>
      {result && <p className="num text-[13px] text-muted">{t('{0} · {1} · no. {2}', result.planName, formatRupiah(result.amount), result.orderId)}</p>}
      {result?.status === 'pending' && <p className="text-[13px] text-muted">{t('Sudah bayar? Biasanya terkonfirmasi dalam satu menit. Halaman ini mengecek sendiri.')}</p>}
      <div className="flex flex-wrap gap-2">
        {(result?.status === 'pending' || problem) && (
          <button type="button" className={btnSecondary} onClick={() => void check()}>
            {t('Cek lagi')}
          </button>
        )}
        <button type="button" className={btnGhost} onClick={close}>
          {t('Tutup')}
        </button>
      </div>
    </div>
  );
}
