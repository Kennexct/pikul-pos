import { useLiveQuery } from 'dexie-react-hooks';
import { buildGuideExtras, buildGuideSteps, guideProgress, guideVisibility, type GuideExtra, type GuideFacts, type GuideMemory, type GuideProgress, type GuideStep, type GuideVisibility } from '../lib/setupGuide';
import { loadGuideFacts, readGuideMemory } from '../services/setupGuide';
import { useSessionStore } from '../store/useSessionStore';

export interface SetupGuideState extends GuideProgress, GuideVisibility {
  storeId: string;
  facts: GuideFacts;
  memory: GuideMemory;
  steps: GuideStep[];
  extras: GuideExtra[];
  isOwner: boolean;
}

/** Live "Panduan mulai" state for the current store and seller (ADR-032). Dexie only. */
export function useSetupGuide(): SetupGuideState | undefined {
  const storeId = useSessionStore((s) => s.storeId);
  const isOwner = useSessionStore((s) => s.cashier?.role === 'owner');
  return useLiveQuery(async () => {
    if (!storeId) return undefined;
    const [facts, memory] = await Promise.all([loadGuideFacts(storeId), readGuideMemory(storeId)]);
    const steps = buildGuideSteps(facts);
    const progress = guideProgress(steps);
    return { storeId, facts, memory, steps, extras: buildGuideExtras(facts), isOwner, ...progress, ...guideVisibility(memory, facts, progress, isOwner) };
  }, [storeId, isOwner]);
}
