import type { FeatureId } from '../lib/features';
import { useAccessStore } from '../store/useAccessStore';

/** ADR-040: is this feature on for the store's plan? No pass or an older pass without the claim = on. */
export function useFeature(id: FeatureId): boolean {
  return useAccessStore((s) => {
    const list = s.claims?.features;
    return list == null || list.includes(id);
  });
}
