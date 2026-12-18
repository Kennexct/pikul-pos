import { t } from '../i18n';

/**
 * App features Kenny switches on or off per plan in the console (ADR-040).
 * A feature joins this list when it ships; `server/features.ts` mirrors the ids.
 */
export const FEATURE_IDS = ['stock'] as const;
export type FeatureId = (typeof FEATURE_IDS)[number];

export interface FeatureInfo {
  id: FeatureId;
  label: string;
  description: string;
}

export const featureInfo = (id: FeatureId): FeatureInfo => {
  switch (id) {
    case 'stock':
      return { id, label: t('Stok & HPP'), description: t('Bahan, resep, opname, dan HPP dari stok') };
  }
};

export const isFeatureId = (v: unknown): v is FeatureId => typeof v === 'string' && (FEATURE_IDS as readonly string[]).includes(v);

/** Features in a pass claim. Absent claim (older pass) or no pass = every feature on (ADR-040). */
export function featuresFromClaim(claim: unknown): FeatureId[] | null {
  if (!Array.isArray(claim)) return null;
  return claim.filter(isFeatureId);
}
