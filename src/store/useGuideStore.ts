import { create } from 'zustand';
import { nowIso } from '../lib/id';
import { TOURS, type TourId } from '../lib/tours';

interface ActiveTour {
  id: TourId;
  step: number;
  /** When the tour started: the practice sale is the newest paid order after this. */
  startedAt: string;
}

interface GuideUiState {
  isPanelOpen: boolean;
  tour: ActiveTour | null;
  openPanel: () => void;
  closePanel: () => void;
  startTour: (id: TourId) => void;
  /** Next step, or the end of the tour after the last one. */
  nextStep: () => void;
  endTour: () => void;
}

/** What is showing right now (ADR-032). Not persisted: a tour that was interrupted starts again from the guide. */
export const useGuideStore = create<GuideUiState>()((set, get) => ({
  isPanelOpen: false,
  tour: null,
  openPanel: () => set({ isPanelOpen: true }),
  closePanel: () => set({ isPanelOpen: false }),
  startTour: (id) => set({ isPanelOpen: false, tour: { id, step: 0, startedAt: nowIso() } }),
  nextStep: () => {
    const { tour } = get();
    if (!tour) return;
    if (tour.step + 1 >= TOURS[tour.id].steps.length) set({ tour: null });
    else set({ tour: { ...tour, step: tour.step + 1 } });
  },
  endTour: () => set({ tour: null }),
}));
