import { create } from 'zustand';
import { APP_EVENTS, emitAppEvent } from '../lib/appEvents';
import { nowIso } from '../lib/id';
import { TOURS, type TourId } from '../lib/tours';

interface ActiveTour {
  id: TourId;
  step: number;
  /** When the tour started: the practice sale is the newest paid order after this. */
  startedAt: string;
  /** Tours still to come after this one (the first-run tutorial chains them). */
  then: TourId[];
}

interface GuideUiState {
  tour: ActiveTour | null;
  /** Runs `ids` one after another. */
  startTours: (ids: readonly TourId[]) => void;
  /** Next step; after the last one, the next tour, or the end. */
  nextStep: () => void;
  /** Back to an earlier step of the same tour (its pop-up was closed). */
  goToStep: (step: number) => void;
  /** "Lewati": stops the whole tutorial. */
  endTour: () => void;
}

const begin = (ids: readonly TourId[]): ActiveTour | null => {
  const [id, ...then] = ids;
  return id ? { id, step: 0, startedAt: nowIso(), then } : null;
};

/** Entering and leaving the practice sale (done, skipped or chained on): its cart and pop-ups never outlive it (ADR-034). */
const leave = (from: ActiveTour | null, to: ActiveTour | null): ActiveTour | null => {
  if (from?.id === 'sale' && to?.id !== 'sale') emitAppEvent(APP_EVENTS.practiceEnded);
  if (to?.id === 'sale' && from?.id !== 'sale') emitAppEvent(APP_EVENTS.practiceStarted);
  return to;
};

/** What is showing right now (ADR-034). Not persisted: an interrupted tutorial can be replayed from Bantuan. */
export const useGuideStore = create<GuideUiState>()((set, get) => ({
  tour: null,
  startTours: (ids) => set({ tour: leave(get().tour, begin(ids)) }),
  nextStep: () => {
    const { tour } = get();
    if (!tour) return;
    if (tour.step + 1 < TOURS[tour.id].steps.length) set({ tour: { ...tour, step: tour.step + 1 } });
    else set({ tour: leave(tour, begin(tour.then)) });
  },
  goToStep: (step) => {
    const { tour } = get();
    if (tour && step !== tour.step) set({ tour: { ...tour, step } });
  },
  endTour: () => set({ tour: leave(get().tour, null) }),
}));
