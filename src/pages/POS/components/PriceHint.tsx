import { AlertCircle, ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { helperText } from '../../../components/ui/styles';
import { t } from '../../../i18n';
import { formatRupiah } from '../../../lib/money';
import { priceDelta } from '../../../lib/priceDraft';
import type { Rupiah } from '../../../types';

interface PriceHintProps {
  id: string;
  /** Saved price; the hint shows only once the typed price differs from it. */
  before: Rupiah;
  after: Rupiah | null | undefined;
  error?: string | null;
  /** Shown when nothing changed and there is no error (e.g. "Hemat 20%"). */
  idle?: string | null;
}

/**
 * The line under a price field in "Ubah harga": an error in red, or "Sebelumnya Rp18.000 · naik Rp2.000 (+11%)"
 * once the price changed, so the cashier sees what they are about to change. Unchanged fields stay quiet.
 */
export function PriceHint({ id, before, after, error, idle }: PriceHintProps) {
  if (error) {
    return (
      <p id={id} className={`${helperText} flex items-start gap-1.5 text-danger-700!`}>
        <AlertCircle aria-hidden size={15} strokeWidth={1.75} className="mt-px shrink-0" />
        {error}
      </p>
    );
  }
  const delta = priceDelta(before, after);
  if (!delta) return idle ? <p id={id} className={helperText}>{idle}</p> : null;
  const isUp = delta.amount > 0;
  const Icon = isUp ? ArrowUpRight : ArrowDownRight;
  const amount = formatRupiah(Math.abs(delta.amount));
  const percent = delta.percent === null ? '' : ` (${isUp ? '+' : '−'}${Math.abs(delta.percent)}%)`;
  return (
    <p id={id} className={`${helperText} flex flex-wrap items-center gap-x-1.5 text-ink-soft!`}>
      <span className="num">{t('Sebelumnya {0}', formatRupiah(before))}</span>
      <span aria-hidden>·</span>
      <span className="num inline-flex items-center gap-0.5 font-semibold text-ink">
        <Icon aria-hidden size={15} strokeWidth={1.75} />
        {isUp ? t('naik {0}', `${amount}${percent}`) : t('turun {0}', `${amount}${percent}`)}
      </span>
    </p>
  );
}
