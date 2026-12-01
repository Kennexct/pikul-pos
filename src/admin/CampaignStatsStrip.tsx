import { t } from '../i18n';
import type { CampaignOverview } from './api';
import { num, pct1 } from './format';

type Result = CampaignOverview['campaigns'][string];

/** Daily views as a small line (decorative; the numbers beside it carry the meaning). */
export function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(...values, 0);
  if (values.length < 2 || max === 0) return null;
  const w = 96;
  const h = 28;
  const points = values.map((v, i) => `${((i * w) / (values.length - 1)).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`).join(' ');
  return (
    <svg aria-hidden width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 text-brand-500">
      <polyline fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={points} />
    </svg>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="num text-[15px] font-semibold text-ink">{value}</p>
    </div>
  );
}

/** Results under a campaign card in the list (ADR-035). */
export function CampaignStatsStrip({ result, scheduledFrom }: { result: Result | undefined; scheduledFrom: string | null }) {
  if (scheduledFrom) return <p className="border-t border-line px-4 py-3 text-[13px] text-muted">{t('Belum tayang. Hasil muncul mulai {0}.', scheduledFrom)}</p>;
  if (!result) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line px-4 py-3">
      <Figure label={t('Tayangan')} value={num(result.impressions)} />
      <Figure label={t('Jangkauan')} value={num(result.reach)} />
      <Figure label={t('Klik')} value={num(result.clicks)} />
      <Figure label={t('CTR')} value={pct1(result.clicks, result.impressions)} />
      <Figure label={t('Dibayar')} value={result.funnel ? num(result.funnel.paidCount) : '–'} />
      <div className="ml-auto">
        <Sparkline values={result.daily} />
      </div>
    </div>
  );
}
