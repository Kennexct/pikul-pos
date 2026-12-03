import { ArrowLeft, Download, Pencil } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { StatTile } from '../components/ui/StatTile';
import { btnGhost, btnSecondary } from '../components/ui/styles';
import { t } from '../i18n';
import { BarChartCard } from '../pages/Reports/BarChartCard';
import { downloadCsv, loadCampaignStats, type CampaignRow, type CampaignStats } from './api';
import { errorText } from './errors';
import { daysBefore, fmtDay, fmtDayLong, num, pct, pct1, rp, todayWib } from './format';
import { LoadError, Section, ShareBars } from './ui';
import { useLoad } from './useLoad';

const RANGES = [
  { value: 'all', label: t('Selama kampanye') },
  { value: '7', label: t('7 hari') },
  { value: '1', label: t('Hari ini') },
] as const;
type Range = (typeof RANGES)[number]['value'];

const SURFACE_LABEL: Record<string, string> = { landing: t('Halaman depan'), app: t('Aplikasi (sekali per akun)'), register: t('Buka kasir (harian)') };
const DEVICE_LABEL: Record<string, string> = { phone: t('HP'), tablet: t('Tablet'), desktop: t('Komputer') };

interface Props {
  campaign: CampaignRow;
  onBack: () => void;
  onEdit: () => void;
  onError: (e: unknown) => Promise<void>;
}

/** One campaign's results (ADR-037): views, reach, clicks, closes, payments, per day, placement and device. Totals only. */
export function CampaignResults({ campaign, onBack, onEdit, onError }: Props) {
  const [range, setRange] = useState<Range>('all');
  const to = todayWib();
  const from = range === 'all' ? undefined : daysBefore(to, Number(range) - 1);
  const { data, error, reload } = useLoad(() => loadCampaignStats(campaign.id, from, from && to), [campaign.id, from, to], onError);
  const s = data?.stats;
  const exportCsv = async () => {
    if (!s) return;
    try {
      await downloadCsv(`/api/admin/campaigns/${campaign.id}/stats?from=${s.span.from}&to=${s.span.to}&format=csv`, `kampanye-${s.span.from}_${s.span.to}.csv`);
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <div className="space-y-4">
      <button type="button" className={`${btnGhost} -ml-2`} onClick={onBack} aria-label={t('Kembali ke daftar kampanye')}>
        <ArrowLeft aria-hidden size={18} />
        {t('Kampanye')}
      </button>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-title font-semibold text-ink">{campaign.name}</h2>
          <p className="text-body-sm text-muted">{s ? t('{0} – {1}, waktu Indonesia Barat.', fmtDayLong(s.span.from), fmtDayLong(s.span.to)) : t('Hasil kampanye')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnSecondary} onClick={onEdit}>
            <Pencil aria-hidden size={18} />
            {t('Ubah')}
          </button>
          <button type="button" className={btnSecondary} onClick={() => void exportCsv()} disabled={!s}>
            <Download aria-hidden size={18} />
            {t('CSV per hari')}
          </button>
        </div>
      </div>
      <SegmentedControl label={t('Rentang')} options={RANGES} value={range} onChange={setRange} />
      {error && !data ? <LoadError error={error} onRetry={() => void reload()} /> : !s ? <LoadingScreen message={t('Memuat…')} /> : <Results s={s} />}
    </div>
  );
}

function Results({ s }: { s: CampaignStats }) {
  const tt = s.totals;
  const f = tt.funnel;
  return (
    <>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        <StatTile isPrimary className="col-span-2! md:col-span-1!" label={t('Tayangan')} value={num(tt.impressions)} hint={t('Pop-up tampil minimal 1 detik')} />
        <StatTile label={t('Jangkauan')} value={num(tt.reach)} hint={t('Akun atau pengunjung berbeda')} />
        <StatTile label={t('Klik · CTR')} value={`${num(tt.clicks)} · ${pct1(tt.clicks, tt.impressions)}`} />
        <StatTile label={t('Ditutup tanpa klik')} value={pct(tt.dismisses, tt.impressions)} hint={t('{0} kali', num(tt.dismisses))} />
        <StatTile label={t('Dibayar dengan harga promo')} value={f ? num(f.paidCount) : '–'} hint={f ? t('{0} mulai bayar', num(f.started)) : t('Kampanye tanpa harga promo')} />
        <StatTile label={t('Pendapatan')} value={f ? rp(f.revenue) : '–'} />
      </div>
      {tt.impressions === 0 && <p className="text-body-sm text-muted">{t('Belum ada data. Hasil muncul setelah pop-up tampil di halaman depan atau aplikasi.')}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        <BarChartCard
          title={t('Tayangan per hari')}
          data={s.daily.map((d) => ({ label: fmtDay(d.date), detail: fmtDayLong(d.date), value: d.impressions, isCount: true }))}
          summary={t('Tayangan pop-up per hari')}
        />
        <BarChartCard
          title={t('Klik per hari')}
          data={s.daily.map((d) => ({ label: fmtDay(d.date), detail: fmtDayLong(d.date), value: d.clicks, isCount: true }))}
          summary={t('Klik pop-up per hari')}
        />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Section title={t('Corong')} hint={t('Dihitung per akun atau pengunjung. Dibayar = paket promo dibayar dalam 7 hari setelah klik.')}>
          <Funnel steps={[
            { label: t('Melihat pop-up'), value: tt.reach },
            { label: t('Klik'), value: tt.clickers },
            ...(f ? [{ label: t('Mulai bayar'), value: f.started }, { label: t('Dibayar'), value: f.paid }] : []),
          ]} />
        </Section>
        <Section title={t('Perangkat')}>
          <ShareBars rows={s.devices.map((d) => ({ label: DEVICE_LABEL[d.device] ?? d.device, value: d.impressions, sub: t('CTR {0}', pct1(d.clicks, d.impressions)) }))} format={num} />
        </Section>
      </div>
      <Section title={t('Per tempat tampil')}>
        <div className="scroll-x">
          <table className="w-full min-w-[420px] text-body-sm">
            <thead>
              <tr className="border-b border-line text-left text-meta text-muted">
                <th className="py-2 pr-2 font-medium">{t('Tempat')}</th>
                <th className="py-2 pr-2 text-right font-medium">{t('Tayangan')}</th>
                <th className="py-2 pr-2 text-right font-medium">{t('Jangkauan')}</th>
                <th className="py-2 pr-2 text-right font-medium">{t('Klik')}</th>
                <th className="py-2 text-right font-medium">{t('CTR')}</th>
              </tr>
            </thead>
            <tbody>
              {s.surfaces.map((r) => (
                <tr key={r.surface} className="border-b border-line last:border-0">
                  <td className="py-2 pr-2 text-ink">{SURFACE_LABEL[r.surface] ?? r.surface}</td>
                  <td className="num py-2 pr-2 text-right">{num(r.impressions)}</td>
                  <td className="num py-2 pr-2 text-right">{num(r.reach)}</td>
                  <td className="num py-2 pr-2 text-right">{num(r.clicks)}</td>
                  <td className="num py-2 text-right">{pct1(r.clicks, r.impressions)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}

function Funnel({ steps }: { steps: { label: string; value: number }[] }) {
  const top = Math.max(1, steps[0]?.value ?? 0);
  return (
    <ol className="space-y-3">
      {steps.map((st, i) => {
        const prev = i > 0 ? steps[i - 1]?.value ?? 0 : 0;
        return (
          <li key={st.label}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-body-sm">
              <span className="text-ink">{st.label}</span>
              <span className="num font-semibold text-ink">
                {num(st.value)}
                {i > 0 && <span className="ml-1 font-normal text-muted">· {pct1(st.value, prev)}</span>}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-subtle" aria-hidden>
              <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.max(st.value > 0 ? 2 : 0, (st.value / top) * 100)}%` }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
