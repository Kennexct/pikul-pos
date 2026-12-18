import { ToggleRight } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Switch } from '../components/ui/Switch';
import { btnPrimary, btnSecondary, card, helperText } from '../components/ui/styles';
import { t } from '../i18n';
import { featureInfo, isFeatureId, type FeatureId } from '../lib/features';
import { loadSettings, savePlanFeatures, type PlanDef, type PlanFeatures as Map } from './api';
import { byOrder } from './editing';
import { errorText, isAuthError } from './errors';
import { useLoad } from './useLoad';

const TRIAL = 'trial';
const isOn = (map: Map, plan: string, f: FeatureId) => map[plan]?.[f] !== false;

interface Props {
  plans: PlanDef[];
  onError: (e: unknown) => Promise<void>;
}

/** "Fitur aplikasi per paket" (ADR-040): which app features each plan opens. Missing = on. */
export function PlanFeatures({ plans, onError }: Props) {
  const { data, reload } = useLoad(loadSettings, [], onError);
  const [draft, setDraft] = useState<Map | null>(null);
  const [busy, setBusy] = useState(false);
  const features = (data?.features ?? []).filter(isFeatureId);
  if (!data || features.length === 0) return null;

  const saved = data.planFeatures ?? {};
  const map = draft ?? saved;
  const columns = [{ key: TRIAL, name: t('Uji coba'), sub: t('Masa coba gratis') }, ...byOrder(plans).map((p) => ({ key: p.id, name: p.name, sub: p.active ? '' : t('Tidak dijual') }))];
  const toggle = (plan: string, f: FeatureId, on: boolean) => setDraft({ ...map, [plan]: { ...map[plan], [f]: on } });

  const save = async () => {
    if (!draft) return;
    setBusy(true);
    try {
      await savePlanFeatures(draft);
      toast.success(t('Fitur per paket tersimpan.'));
      setDraft(null);
      await reload();
    } catch (e) {
      if (isAuthError(e)) await onError(e);
      else toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="plan-features-title" className={`${card} mt-6 p-4 md:p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <ToggleRight aria-hidden size={22} strokeWidth={1.75} className="shrink-0 text-brand-700" />
          <div className="min-w-0">
            <h3 id="plan-features-title" className="text-body font-semibold text-ink">
              {t('Fitur aplikasi per paket')}
            </h3>
            <p className="text-body-sm text-ink-soft">{t('Fitur yang dimatikan terkunci di aplikasi merchant paling lambat 1 jam setelah disimpan. Data merchant tidak dihapus.')}</p>
          </div>
        </div>
        {!draft && (
          <button type="button" className={btnSecondary} onClick={() => setDraft(saved)}>
            {t('Ubah')}
          </button>
        )}
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {columns.map((c) => (
          <fieldset key={c.key} className="rounded-lg border border-line px-4 py-3">
            <legend className="px-1 text-body font-semibold text-ink">
              {c.name}
              {c.sub && <span className="ml-2 text-meta font-normal text-muted">{c.sub}</span>}
            </legend>
            {features.map((f) => {
              const info = featureInfo(f);
              return <Switch key={f} checked={isOn(map, c.key, f)} onChange={(on) => toggle(c.key, f, on)} label={info.label} description={info.description} disabled={!draft || busy} />;
            })}
          </fieldset>
        ))}
      </div>
      {draft && (
        <div className="mt-4 flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
          <button type="button" className={btnSecondary} onClick={() => setDraft(null)} disabled={busy}>
            {t('Batal')}
          </button>
          <button type="button" className={btnPrimary} onClick={() => void save()} disabled={busy}>
            {busy ? t('Menyimpan…') : t('Simpan')}
          </button>
        </div>
      )}
      <p className={`${helperText} mt-3`}>{t('Paket tanpa pengaturan membuka semua fitur. Pembayaran tanpa paket (dicatat manual) membuka semua fitur.')}</p>
    </section>
  );
}
