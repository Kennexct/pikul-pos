import { create } from 'zustand';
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
  /** "Lewati": stops the whole tutorial. */
  endTour: () => void;
}

const begin = (ids: readonly TourId[]): ActiveTour | null => {
  const [id, ...then] = ids;
  return id ? { id, step: 0, startedAt: nowIso(), then } : null;
};

/** What is showing right now (ADR-034). Not persisted: an interrupted tutorial can be replayed from Bantuan. */
export const useGuideStore = create<GuideUiState>()((set, get) => ({
  tour: null,
  startTours: (ids) => set({ tour: begin(ids) }),
  nextStep: () => {
    const { tour } = get();
    if (!tour) return;
    if (tour.step + 1 < TOURS[tour.id].steps.length) set({ tour: { ...tour, step: tour.step + 1 } });
    else set({ tour: begin(tour.then) });
  },
  endTour: () => set({ tour: null }),
}));
