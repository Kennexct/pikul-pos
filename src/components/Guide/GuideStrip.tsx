import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useSetupGuide } from '../../hooks/useSetupGuide';
import { nowIso } from '../../lib/id';
import { updateGuideMemory } from '../../services/setupGuide';
import { useGuideStore } from '../../store/useGuideStore';
import { t } from '../../i18n';

const RING = 2 * Math.PI * 15;

/** One slim row above the menu while the guide is unfinished (ADR-032). Never blocks selling. */
export function GuideStrip() {
  const guide = useSetupGuide();
  const openPanel = useGuideStore((s) => s.openPanel);
  if (!guide?.showStrip || !guide.next) return null;

  const close = async () => {
    await updateGuideMemory(guide.storeId, { closedAt: nowIso() });
    toast(t('Panduan disembunyikan. Buka lagi dari Bantuan.'));
  };

  return (
    <div className="flex items-center gap-2.5 border-b border-brand-200 bg-brand-50 py-1.5 pl-3 pr-1 text-[13px] text-brand-800 md:pl-5">
      <span className="relative h-8 w-8 shrink-0" aria-hidden>
        <svg viewBox="0 0 36 36" className="h-8 w-8 -rotate-90">
          <circle cx="18" cy="18" r="15" fill="none" strokeWidth="4" className="stroke-brand-100" />
          <circle cx="18" cy="18" r="15" fill="none" strokeWidth="4" strokeLinecap="round" className="stroke-brand-600" strokeDasharray={`${(guide.done / guide.total) * RING} ${RING}`} />
        </svg>
        <span className="num absolute inset-0 flex items-center justify-center text-[11px] font-semibold">{guide.done}/{guide.total}</span>
      </span>
      <button type="button" aria-label={t('Panduan mulai · {0} dari {1} selesai', guide.done, guide.total)} onClick={openPanel} className="min-w-0 flex-1 truncate py-2 text-left">
        <span className="font-semibold">{t('Panduan mulai')}</span>
        <span className="text-brand-700"> · <span className="hidden sm:inline">{t('Berikutnya:')} </span>{guide.next.label}</span>
      </button>
      <button type="button" onClick={openPanel} className="h-10 shrink-0 rounded-md bg-brand-600 px-3 text-[13px] font-semibold text-white hover:bg-brand-700">{t('Lanjutkan')}</button>
      <button type="button" aria-label={t('Sembunyikan panduan')} onClick={() => void close()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-brand-700 hover:bg-brand-100">
        <X aria-hidden size={17} />
      </button>
    </div>
  );
}
