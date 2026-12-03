import { ChartColumn, ImageIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { ConfirmSheet } from '../components/ui/ConfirmSheet';
import { EmptyState } from '../components/ui/EmptyState';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { StatTile } from '../components/ui/StatTile';
import { badgeBrand, badgeNeutral, badgeWarn, btnIcon, btnPrimary, btnSecondary, card } from '../components/ui/styles';
import { formatRupiah } from '../lib/money';
import { t } from '../i18n';
import { archiveCampaign, loadCampaignOverview, toggleCampaign, type CampaignOverview, type CampaignRow, type CampaignState, type Catalog } from './api';
import { CampaignResults } from './CampaignResults';
import { CampaignStatsStrip } from './CampaignStatsStrip';
import { fmtDayLong, num, pct1, rp } from './format';
import { useLoad } from './useLoad';
import { CampaignForm } from './CampaignForm';
import { errorText, isAuthError } from './errors';
import { fmtDateTime } from '../lib/dates';

const STATE: Record<CampaignState, { label: string; cls: string }> = {
  live: { label: t('Tayang sekarang'), cls: badgeBrand },
  scheduled: { label: t('Terjadwal'), cls: badgeWarn },
  ended: { label: t('Selesai'), cls: badgeNeutral },
  off: { label: t('Mati'), cls: badgeNeutral },
};
const PERIODS = [
  { value: '7', label: t('7 hari') },
  { value: '30', label: t('30 hari') },
  { value: '90', label: t('90 hari') },
] as const;
type Period = (typeof PERIODS)[number]['value'];

/** "▲ 22% dari periode sebelumnya", or nothing when there is no earlier number to compare with. */
function change(cur: number, prev: number): string | undefined {
  if (prev <= 0) return undefined;
  const d = Math.round(((cur - prev) / prev) * 100);
  return d === 0 ? t('Sama dengan periode sebelumnya') : t('{0} {1}% dari periode sebelumnya', d > 0 ? '▲' : '▼', String(Math.abs(d)));
}

export const fmtWhen = (ms: number) => fmtDateTime(ms);

interface Props {
  catalog: Catalog;
  onChanged: () => Promise<void>;
  onError: (e: unknown) => Promise<void>;
}

/** Campaigns (ADR-014): scheduled pop-up banners for the landing page and/or the merchant app. */
export function CampaignsPanel({ catalog, onChanged, onError }: Props) {
  const [editing, setEditing] = useState<CampaignRow | 'new' | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>('30');
  const [removing, setRemoving] = useState<CampaignRow | null>(null);
  const overview = useLoad(() => loadCampaignOverview(Number(period) as 7 | 30 | 90), [period], onError);

  const run = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work();
      toast.success(done);
      await onChanged();
    } catch (e) {
      if (isAuthError(e)) await onError(e);
      else toast.error(errorText(e));
    }
  };
  const remove = (c: CampaignRow) => setRemoving(c);
  const confirmRemove = removing && (
    <ConfirmSheet
      isOpen
      title={t('Hapus kampanye?')}
      message={t('Hapus kampanye "{0}"? Pop-up langsung berhenti tampil.', removing.name)}
      confirmLabel={t('Hapus kampanye')}
      onClose={() => setRemoving(null)}
      onConfirm={() => {
        const c = removing;
        setRemoving(null);
        void run(() => archiveCampaign(c.id), t('Kampanye dihapus.'));
      }}
    />
  );

  const shown = viewing ? catalog.campaigns.find((c) => c.id === viewing) : undefined;
  const form = editing && (
    <CampaignForm
      campaign={editing === 'new' ? null : editing}
      plans={catalog.plans}
      now={catalog.now}
      onClose={() => setEditing(null)}
      onSaved={async () => {
        setEditing(null);
        await onChanged();
      }}
      onError={onError}
    />
  );
  if (shown) {
    return (
      <>
        <CampaignResults campaign={shown} onBack={() => setViewing(null)} onEdit={() => setEditing(shown)} onError={onError} />
        {form}
      </>
    );
  }

  return (
    <section aria-labelledby="campaigns-title">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="campaigns-title" className="text-title font-semibold text-ink">
            {t('Kampanye promo')}
          </h2>
          <p className="text-body-sm text-muted">{t('Pop-up banner terjadwal dan hasilnya.')}</p>
        </div>
        <button type="button" className={btnPrimary} onClick={() => setEditing('new')}>
          <Plus aria-hidden size={18} />
          {t('Kampanye baru')}
        </button>
      </div>

      {catalog.campaigns.length > 0 && <Summary data={overview.data} period={period} onPeriod={setPeriod} />}

      {catalog.campaigns.length === 0 ? (
        <EmptyState icon={ImageIcon} title={t('Belum ada kampanye')} description={t('Buat pop-up promo dan atur kapan tampil.')} />
      ) : (
        <ul className="grid gap-3">
          {catalog.campaigns.map((c) => {
            const plan = catalog.plans.find((p) => p.id === c.planId);
            return (
              <li key={c.id} className={card}>
                <div className="flex flex-wrap items-center gap-4 p-4">
                <div className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-subtle">
                  {c.imageUrl ? <img src={c.imageUrl} alt="" className="h-full w-full object-cover" /> : <ImageIcon aria-hidden size={20} className="text-faint" />}
                </div>
                <div className="min-w-0 flex-1 basis-[14rem]">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-body font-semibold text-ink">{c.name}</span>
                    <span className={STATE[c.state].cls}>{STATE[c.state].label}</span>
                  </p>
                  <p className="num text-meta text-muted">
                    {fmtWhen(c.startsAt)} – {fmtWhen(c.endsAt)}
                  </p>
                  <p className="text-meta text-muted">
                    {[c.showOnLanding && t('Halaman depan'), c.showInApp && t('Aplikasi merchant'), c.showOnRegister && t('Buka kasir'), plan && c.promoAmount !== null && t('Promo {0}: {1}', plan.name, formatRupiah(c.promoAmount))]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-body-sm font-medium text-ink-soft">
                  <input
                    type="checkbox"
                    role="switch"
                    className="h-5 w-5 accent-brand-600"
                    checked={c.enabled}
                    onChange={(e) => void run(() => toggleCampaign(c.id, e.target.checked), e.target.checked ? t('Kampanye dinyalakan.') : t('Kampanye dimatikan.'))}
                  />
                  {c.enabled ? t('Nyala') : t('Mati')}
                </label>
                <button type="button" className={btnIcon} aria-label={t('Ubah {0}', c.name)} onClick={() => setEditing(c)}>
                  <Pencil aria-hidden size={18} />
                </button>
                <button type="button" className={btnIcon} aria-label={t('Hapus {0}', c.name)} onClick={() => remove(c)}>
                  <Trash2 aria-hidden size={18} />
                </button>
                <button type="button" className={btnSecondary} onClick={() => setViewing(c.id)}>
                  <ChartColumn aria-hidden size={18} />
                  {t('Lihat hasil')}
                </button>
                </div>
                <CampaignStatsStrip result={overview.data?.campaigns[c.id]} scheduledFrom={c.state === 'scheduled' ? fmtWhen(c.startsAt) : null} />
              </li>
            );
          })}
        </ul>
      )}

      {form}
      {confirmRemove}
    </section>
  );
}

/** Totals of all campaigns for the chosen period, compared with the period before (ADR-037). */
function Summary({ data, period, onPeriod }: { data: CampaignOverview | null; period: Period; onPeriod: (p: Period) => void }) {
  const cur = data?.totals;
  const prev = data?.previous;
  return (
    <div className="mb-4 space-y-3">
      <SegmentedControl label={t('Periode')} options={PERIODS} value={period} onChange={onPeriod} />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatTile label={t('Tayangan')} value={cur ? num(cur.impressions) : '…'} hint={cur && prev ? change(cur.impressions, prev.impressions) : undefined} />
        <StatTile label={t('Klik')} value={cur ? num(cur.clicks) : '…'} hint={cur && prev ? change(cur.clicks, prev.clicks) : undefined} />
        <StatTile label={t('CTR')} value={cur ? pct1(cur.clicks, cur.impressions) : '…'} hint={data ? t('{0} – {1}', fmtDayLong(data.span.from), fmtDayLong(data.span.to)) : undefined} />
        <StatTile label={t('Pembayaran promo')} value={cur ? num(cur.paid) : '…'} hint={cur ? rp(cur.revenue) : undefined} />
      </div>
    </div>
  );
}
