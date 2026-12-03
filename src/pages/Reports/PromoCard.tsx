import { card } from '../../components/ui/styles';
import { t } from '../../i18n';
import { formatRupiah } from '../../lib/money';
import { formatLineQty } from '../../lib/quantity';
import type { PromoRow, ReportSummary } from '../../lib/reports';

const TOP_N = 10;

/** Laporan → "Promo & diskon" (ADR-035): item vs order discounts, and what sold at a promo price. */
export function PromoCard({ summary, promos }: { summary: ReportSummary; promos: PromoRow[] }) {
  const saving = promos.reduce((sum, p) => sum + p.saving, 0);
  return (
    <section className={`${card} p-4 md:p-5`}>
      <h2 className="text-body font-semibold tracking-[-0.01em]">{t('Promo & diskon')}</h2>
      <p className="mb-3 text-meta text-muted">{t('Harga promo sudah termasuk di penjualan; diskon dikurangkan dari penjualan.')}</p>
      <dl className="mb-3 grid grid-cols-3 gap-2 text-meta">
        <div className="rounded-md bg-subtle p-2.5">
          <dt className="text-muted">{t('Diskon item')}</dt>
          <dd className="num text-body font-semibold">{formatRupiah(summary.itemDiscounts)}</dd>
        </div>
        <div className="rounded-md bg-subtle p-2.5">
          <dt className="text-muted">{t('Diskon pesanan')}</dt>
          <dd className="num text-body font-semibold">{formatRupiah(summary.orderDiscounts)}</dd>
        </div>
        <div className="rounded-md bg-subtle p-2.5">
          <dt className="text-muted">{t('Hemat promo')}</dt>
          <dd className="num text-body font-semibold text-danger-700">{formatRupiah(saving)}</dd>
        </div>
      </dl>
      {promos.length === 0 ? (
        <p className="text-body-sm text-muted">{t('Belum ada menu terjual dengan harga promo.')}</p>
      ) : (
        <table className="w-full text-body-sm">
          <thead>
            <tr className="text-left text-meta text-muted">
              <th className="pb-1.5 font-medium">{t('Menu promo')}</th>
              <th className="pb-1.5 text-right font-medium">{t('Qty')}</th>
              <th className="pb-1.5 text-right font-medium">{t('Pendapatan')}</th>
              <th className="pb-1.5 text-right font-medium">{t('Hemat')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {promos.slice(0, TOP_N).map((p) => (
              <tr key={p.key}>
                <td className="max-w-0 truncate py-2 pr-2 font-medium">{p.name}</td>
                <td className="num py-2 text-right">{formatLineQty(p)}</td>
                <td className="num py-2 text-right">{formatRupiah(p.revenue)}</td>
                <td className="num py-2 text-right text-danger-700">{formatRupiah(p.saving)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
