import { badgeBrand, btnPrimary, btnSecondary, card } from '../../components/ui/styles';
import { formatRupiah } from '../../lib/money';
import { planPeriod } from '../../lib/planPeriod';
import type { PlanOffer } from '../../services/account';
import { t } from '../../i18n';
import { fmtDateLong } from '../../lib/dates';


interface Props {
  plan: PlanOffer;
  /** Shown when online payment is on (ADR-031). */
  onPay?: (plan: PlanOffer) => void;
  isBusy?: boolean;
  isFeatured?: boolean;
}

/** One plan as set in the admin console; a live promo shows the normal price struck through (ADR-014). */
export function PlanCard({ plan, onPay, isBusy = false, isFeatured = false }: Props) {
  const promo = plan.amount < plan.regularAmount;
  return (
    <li className={`${card} flex flex-col gap-1 p-4`}>
      <p className="flex flex-wrap items-center gap-2 text-body font-semibold text-ink">
        {plan.name}
        {plan.badge && <span className={badgeBrand}>{plan.badge}</span>}
      </p>
      <p className="num text-body-sm text-ink-soft">
        {promo && <s className="mr-1.5 text-muted">{formatRupiah(plan.regularAmount)}</s>}
        <span className="text-lead font-semibold text-ink">{formatRupiah(plan.amount)}</span> {planPeriod(plan.days)}
      </p>
      {promo && plan.promoEndsAt !== null && <p className="text-caption font-semibold text-brand-700">{t('Promo sampai {0}', fmtDateLong(plan.promoEndsAt))}</p>}
      {plan.note && <p className="text-meta text-muted">{plan.note}</p>}
      {onPay && (
        <button type="button" className={`${isFeatured ? btnPrimary : btnSecondary} mt-3 w-full`} disabled={isBusy} onClick={() => onPay(plan)}>
          {isBusy ? t('Membuka pembayaran…') : t('Bayar {0}', formatRupiah(plan.amount))}
        </button>
      )}
    </li>
  );
}
