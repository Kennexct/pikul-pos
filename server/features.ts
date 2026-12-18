import type { Payment } from './adminTypes';
import { planOf } from './auth';
import type { Account, Deps } from './types';

/** Mirror of `src/lib/features.ts` ids (ADR-040). Keep both in step. */
export const FEATURE_IDS = ['stock'] as const;
export type FeatureId = (typeof FEATURE_IDS)[number];

/** `app_settings.plan_features`: plan key (`trial` or a plan id) → feature → on. Missing = on. */
export type PlanFeatures = Record<string, Partial<Record<FeatureId, boolean>>>;

export const PLAN_FEATURES_KEY = 'plan_features';
export const TRIAL_PLAN_KEY = 'trial';
const PLAN_KEY_RE = /^[a-z0-9-]{1,40}$/;
const MAX_PLAN_KEYS = 50;

const isFeatureId = (v: string): v is FeatureId => (FEATURE_IDS as readonly string[]).includes(v);

/** Strict check for a save: plan keys are slugs, features known, values booleans. Null = invalid. */
export function checkPlanFeatures(v: unknown): PlanFeatures | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const entries = Object.entries(v as Record<string, unknown>);
  if (entries.length > MAX_PLAN_KEYS) return null;
  const out: PlanFeatures = {};
  for (const [key, map] of entries) {
    if (!PLAN_KEY_RE.test(key) || !map || typeof map !== 'object' || Array.isArray(map)) return null;
    const row: Partial<Record<FeatureId, boolean>> = {};
    for (const [f, on] of Object.entries(map as Record<string, unknown>)) {
      if (!isFeatureId(f) || typeof on !== 'boolean') return null;
      row[f] = on;
    }
    out[key] = row;
  }
  return out;
}

/** Lenient read of the stored map: anything broken is dropped (missing = on). */
export function readPlanFeatures(v: unknown): PlanFeatures {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: PlanFeatures = {};
  for (const [key, map] of Object.entries(v as Record<string, unknown>)) {
    if (!map || typeof map !== 'object') continue;
    const row: Partial<Record<FeatureId, boolean>> = {};
    for (const [f, on] of Object.entries(map as Record<string, unknown>)) if (isFeatureId(f) && typeof on === 'boolean') row[f] = on;
    out[key] = row;
  }
  return out;
}

export async function loadPlanFeatures(deps: Deps): Promise<PlanFeatures> {
  return readPlanFeatures(await deps.repo.getSetting(PLAN_FEATURES_KEY));
}

/** Plan id of a paid account: the uncancelled payment covering `now`, else the newest one. Null = no plan (manual grant). */
export function paidPlanId(payments: readonly Payment[], now: number): string | null {
  const live = payments.filter((p) => p.cancelledAt === null);
  const covering = live.filter((p) => p.startsAt <= now && now < p.endsAt).sort((a, b) => b.endsAt - a.endsAt)[0];
  const pick = covering ?? [...live].sort((a, b) => b.endsAt - a.endsAt)[0];
  return pick?.planId ?? null;
}

/** Feature ids that are on for a plan key; null key (paid with no plan) = everything. */
export function enabledFeatures(map: PlanFeatures, planKey: string | null): FeatureId[] {
  if (planKey === null) return [...FEATURE_IDS];
  const row = map[planKey] ?? {};
  return FEATURE_IDS.filter((f) => row[f] !== false);
}

/** Features for the pass. Any read error → everything on: never block a sign-in on this (ADR-040). */
export async function featuresFor(deps: Deps, a: Account): Promise<FeatureId[]> {
  try {
    const map = await loadPlanFeatures(deps);
    if (planOf(a) === 'trial') return enabledFeatures(map, TRIAL_PLAN_KEY);
    const payments = await deps.repo.listPayments({ accountId: a.id, limit: 50 });
    return enabledFeatures(map, paidPlanId(payments, deps.now()));
  } catch {
    return [...FEATURE_IDS];
  }
}
