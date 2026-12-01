import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../hooks/useAppData';
import { useSetupGuide } from '../../hooks/useSetupGuide';
import { APP_EVENTS } from '../../lib/appEvents';
import { TOURS } from '../../lib/tours';
import { markTutorialStarted, voidPracticeSale } from '../../services/setupGuide';
import { useAccessStore } from '../../store/useAccessStore';
import { useGuideStore } from '../../store/useGuideStore';
import { isDailyNoticePending } from '../Access/DailyTotals';
import { CoachMark } from './CoachMark';
import { t } from '../../i18n';

/** Stores whose tutorial already started in this session: the memory write is async, so a fast "Lewati" must not restart it. */
const startedThisSession = new Set<string>();

/** Waits for the once-only data notice, so the tutorial never starts under another sheet. */
function useNoticeDone(): boolean {
  const hasAccount = useAccessStore((s) => s.claims !== null);
  const [isDone, setIsDone] = useState(() => !isDailyNoticePending(hasAccount));
  useEffect(() => {
    if (isDone) return undefined;
    const done = () => setIsDone(true);
    window.addEventListener(APP_EVENTS.dailyNoticeClosed, done);
    return () => window.removeEventListener(APP_EVENTS.dailyNoticeClosed, done);
  }, [isDone]);
  return isDone;
}

/**
 * The first-run tutorial (ADR-034): on the first open of a new store the coach-marks start by themselves and walk
 * the owner through each tour on the real screens. Each tour opens its own page.
 */
export function GuideHost() {
  const guide = useSetupGuide();
  const { store, cashierId, access } = useAppData();
  const navigate = useNavigate();
  const isNoticeDone = useNoticeDone();
  const tour = useGuideStore((s) => s.tour);
  const startTours = useGuideStore((s) => s.startTours);
  const tourKey = tour && tour.step === 0 ? `${tour.id}:${tour.startedAt}` : '';

  useEffect(() => {
    if (!guide?.autoStart || !isNoticeDone || tour || startedThisSession.has(guide.storeId)) return;
    startedThisSession.add(guide.storeId);
    void markTutorialStarted(guide.storeId);
    startTours(guide.pending);
  }, [guide, isNoticeDone, tour, startTours]);

  useEffect(() => {
    const id = useGuideStore.getState().tour?.id;
    if (tourKey && id) navigate(TOURS[id].route);
  }, [tourKey, navigate]);

  if (!store) return null;

  const voidPractice = async (since: string) => {
    try {
      const receiptNo = await voidPracticeSale(store, since, cashierId, access);
      toast.success(t('Transaksi latihan {0} dibatalkan', receiptNo));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Gagal membatalkan transaksi.'));
    }
  };

  return <CoachMark onVoidPractice={voidPractice} />;
}
