import { ChevronRight, PlayCircle } from 'lucide-react';
import { useSetupGuide } from '../../hooks/useSetupGuide';
import { TOURS } from '../../lib/tours';
import { TUTORIAL } from '../../lib/setupGuide';
import { useGuideStore } from '../../store/useGuideStore';
import { btnSecondary, card } from '../ui/styles';
import { t } from '../../i18n';

/** "Tutorial" on the help page (ADR-034): replay the whole first-run tutorial, or one tour. */
export function GuideCard() {
  const guide = useSetupGuide();
  const startTours = useGuideStore((s) => s.startTours);
  if (!guide?.isOwner) return null;

  return (
    <section aria-label={t('Tutorial')} className={`${card} overflow-hidden`}>
      <header className="flex items-center gap-3 px-4 pb-3 pt-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-heading font-semibold tracking-[-0.01em]">{t('Tutorial')}</h2>
          <p className="mt-0.5 text-meta text-muted">{t('Panduan langsung di layar, langkah demi langkah.')}</p>
        </div>
        <button type="button" onClick={() => startTours(TUTORIAL)} className={`${btnSecondary} h-11 shrink-0 text-body-sm`}>
          <PlayCircle aria-hidden size={18} /> {t('Ulangi tutorial')}
        </button>
      </header>
      <ul className="border-t border-line px-4 py-1">
        {TUTORIAL.map((id) => (
          <li key={id} className="border-t border-line first:border-t-0">
            <button type="button" onClick={() => startTours([id])} className="flex min-h-12 w-full items-center gap-3 py-2 text-left hover:bg-subtle">
              <span className="min-w-0 flex-1 text-body-sm text-ink">{TOURS[id].name}</span>
              <ChevronRight aria-hidden size={16} className="shrink-0 text-faint" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
