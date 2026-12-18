import { isResponse, requireAdmin } from './adminAuth';
import { checkPlanFeatures, FEATURE_IDS, loadPlanFeatures, PLAN_FEATURES_KEY } from './features';
import { MAX_TRIAL_DAYS, MIN_TRIAL_DAYS, TRIAL_DAYS, type ApiResponse, type Deps } from './types';

/** Console settings: free trial length for new sign-ups (ADR-030) and app features per plan (ADR-040). */

const TRIAL_KEY = 'trial_days';
const validDays = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= MIN_TRIAL_DAYS && v <= MAX_TRIAL_DAYS ? v : null);

/** Free trial days for a sign-up made now. A missing or broken setting falls back to 14. */
export async function trialDays(deps: Deps): Promise<number> {
  try {
    return validDays(await deps.repo.getSetting(TRIAL_KEY)) ?? TRIAL_DAYS;
  } catch {
    return TRIAL_DAYS; // never block a sign-up on a settings read
  }
}

export async function adminSettings(deps: Deps, auth: string | null): Promise<ApiResponse> {
  const a = await requireAdmin(deps, auth);
  if (isResponse(a)) return a;
  return {
    status: 200,
    body: { trialDays: await trialDays(deps), defaultTrialDays: TRIAL_DAYS, min: MIN_TRIAL_DAYS, max: MAX_TRIAL_DAYS, features: FEATURE_IDS, planFeatures: await loadPlanFeatures(deps) },
  };
}

/** Applies to accounts made from now on; existing trials keep their end date (change those per merchant). */
export async function adminSaveSettings(deps: Deps, auth: string | null, body: unknown): Promise<ApiResponse> {
  const a = await requireAdmin(deps, auth);
  if (isResponse(a)) return a;
  if (body && typeof body === 'object' && 'planFeatures' in body) return savePlanFeatures(deps, a.actor, (body as { planFeatures: unknown }).planFeatures);
  const days = validDays((body as { trialDays?: unknown } | null)?.trialDays);
  if (days === null) return { status: 400, body: { error: 'invalid_trial_days' } };
  const before = await trialDays(deps);
  const now = deps.now();
  await deps.repo.putSetting(TRIAL_KEY, days, now);
  await deps.repo.addAudit({ at: now, email: a.actor, action: 'settings.trial_days', target: TRIAL_KEY, detail: { from: before, to: days } });
  return { status: 200, body: { trialDays: days }, purgePublic: true };
}

/** Replaces the whole features-per-plan map (ADR-040). Devices get it at their next pass refresh (≤ 1 h). */
async function savePlanFeatures(deps: Deps, actor: string, v: unknown): Promise<ApiResponse> {
  const map = checkPlanFeatures(v);
  if (!map) return { status: 400, body: { error: 'invalid_plan_features' } };
  const before = await loadPlanFeatures(deps);
  const now = deps.now();
  await deps.repo.putSetting(PLAN_FEATURES_KEY, map, now);
  await deps.repo.addAudit({ at: now, email: actor, action: 'settings.plan_features', target: PLAN_FEATURES_KEY, detail: { from: before, to: map } });
  return { status: 200, body: { planFeatures: map } };
}
