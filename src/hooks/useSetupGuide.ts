import { useLiveQuery } from 'dexie-react-hooks';
import { pendingTours, shouldAutoStart, type GuideFacts } from '../lib/setupGuide';
import type { TourId } from '../lib/tours';
import { loadGuideFacts, readGuideMemory } from '../services/setupGuide';
import { useSessionStore } from '../store/useSessionStore';

export interface SetupGuideState {
  storeId: string;
  facts: GuideFacts;
  /** Tours whose job is not done yet, in order. */
  pending: TourId[];
  /** First open of a brand-new store: start the tutorial by itself. */
  autoStart: boolean;
  isOwner: boolean;
}

/** Live first-run tutorial state for the current store and seller (ADR-032). Dexie only. */
export function useSetupGuide(): SetupGuideState | undefined {
  const storeId = useSessionStore((s) => s.storeId);
  const isOwner = useSessionStore((s) => s.cashier?.role === 'owner');
  return useLiveQuery(async () => {
    if (!storeId) return undefined;
    const [facts, memory] = await Promise.all([loadGuideFacts(storeId), readGuideMemory(storeId)]);
    return { storeId, facts, pending: pendingTours(facts), autoStart: shouldAutoStart(memory, facts, isOwner), isOwner };
  }, [storeId, isOwner]);
}
