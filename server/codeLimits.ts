import { sha256 } from './crypto';
import type { ApiResponse, Deps, RequestCtx } from './types';

/**
 * Limits on 6-digit email codes (ADR-039). Each code allows 5 attempts (claimed atomically in `checkCode`);
 * these caps bound how many codes one email can get and how many checks one IP can make, so guesses per
 * email stay at or under 50 a day whatever the concurrency.
 */
export const CODES_PER_EMAIL_PER_HOUR = 5;
export const CODES_PER_EMAIL_PER_DAY = 10;
export const CODE_CHECKS_PER_IP = 30;
export const CODE_CHECK_WINDOW_MS = 15 * 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

const tooMany = (error: string): ApiResponse => ({ status: 429, body: { error } });

/** Null = a new code may be sent to this email. Checked before the account lookup, so the answer never reveals whether it exists. */
export async function mayIssueCode(deps: Deps, email: string): Promise<ApiResponse | null> {
  const now = deps.now();
  const key = `code_issue:${await sha256(email)}`;
  if (!(await deps.repo.takeRate(`${key}:h`, now - HOUR_MS, CODES_PER_EMAIL_PER_HOUR, now))) return tooMany('too_many_codes');
  if (!(await deps.repo.takeRate(`${key}:d`, now - DAY_MS, CODES_PER_EMAIL_PER_DAY, now))) return tooMany('too_many_codes');
  return null;
}

/** Null = this IP may check one more code (sign-in, reset, sign-up verify, sign-up). */
export async function mayCheckCode(deps: Deps, ctx: RequestCtx): Promise<ApiResponse | null> {
  const now = deps.now();
  const ok = await deps.repo.takeRate(`code_check:ip:${ctx.ip || 'unknown'}`, now - CODE_CHECK_WINDOW_MS, CODE_CHECKS_PER_IP, now);
  return ok ? null : tooMany('locked');
}
