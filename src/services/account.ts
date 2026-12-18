import type { FeatureId } from '../lib/features';
import type { JWK } from 'jose';
import { accessState, monotonicNow, verifyPass, type AccessState, type PassClaims } from '../lib/accessPass';

const K = { pass: 'kk.pass', refresh: 'kk.refresh', lastSeen: 'kk.lastSeen', signupStore: 'kk.signupStore', signupProfile: 'kk.signupProfile' } as const;

const publicJwk: JWK | null = (() => {
  const raw = import.meta.env.VITE_PASS_PUBLIC_JWK as string | undefined;
  try {
    return raw ? (JSON.parse(raw) as JWK) : null;
  } catch {
    return null;
  }
})();

/** ADR-013: billing is on only when the app was built with the server's public key and not switched off. */
export const BILLING_ENABLED = publicJwk !== null && import.meta.env.VITE_BILLING !== 'off';
export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || null;

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* private mode: session-only */
  }
};

export function deviceNow(): number {
  const now = monotonicNow(Date.now(), Number(read(K.lastSeen)) || 0);
  write(K.lastSeen, String(now));
  return now;
}

export class ApiError extends Error {
  constructor(public code: string, public status: number) {
    super(code);
  }
}

async function api<T>(method: 'GET' | 'POST', path: string, body?: unknown, auth?: boolean): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) headers.Authorization = `Bearer ${read(K.refresh) ?? ''}`;
  let res: Response;
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError('offline', 0);
  }
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(json.error ?? 'server_error', res.status);
  return json;
}

interface SessionBody {
  pass: string;
  refreshToken: string;
}

async function keep(s: SessionBody): Promise<PassClaims> {
  const claims = publicJwk ? await verifyPass(s.pass, publicJwk) : null;
  if (!claims) throw new ApiError('bad_pass', 500);
  write(K.pass, s.pass);
  write(K.refresh, s.refreshToken);
  return claims;
}

/** Signed-in API call for other services (device sync, ADR-025). */
export const accountApi = <T>(method: 'GET' | 'POST', path: string, body?: unknown, auth?: boolean): Promise<T> => api<T>(method, path, body, auth);

export async function loadStoredPass(): Promise<PassClaims | null> {
  const p = read(K.pass);
  return p && publicJwk ? verifyPass(p, publicJwk) : null;
}

export const hasRefreshToken = () => read(K.refresh) !== null;
export const stateOf = (c: PassClaims): AccessState => accessState(c, deviceNow());

/** What the sign-up page collects (ADR-023, ADR-030); the admin console shows it under Merchant. */
export interface SignUpInput {
  email: string;
  password: string;
  ownerName: string;
  storeName: string;
  phone: string;
  address: string;
}
/** Shop details from sign-up that the first store on a device starts with (Settings → Profil toko). */
export interface SignupProfile {
  storeName: string;
  phone: string;
  address: string;
}
export interface AuthOptions {
  emailReset: boolean;
  signupCode?: boolean;
  google: boolean;
  receiptEmail?: boolean;
  /** Free trial days for a new account, set in the admin console (ADR-030). */
  trialDays?: number;
}
export const authOptions = () => api<AuthOptions>('GET', '/api/auth/options');
/** Sign-up step 1 (ADR-030): name and email; the server mails a 6-digit code. */
export const requestSignupCode = (start: { ownerName: string; email: string }) => api<{ ok: true }>('POST', '/api/auth/signup/code', start);
/** Sign-up step 2: the code becomes a ticket that proves the email for 24 hours. */
export const verifySignupCode = (email: string, code: string) => api<{ ticket: string; expiresAt: number }>('POST', '/api/auth/signup/verify', { email, code });
/** Sign-up step 3: makes the account. `ticket` is absent only when the server sends no email codes. */
export async function signUp(input: SignUpInput, ticket?: string): Promise<PassClaims> {
  const claims = await keep(await api<SessionBody>('POST', '/api/auth/signup', ticket ? { ...input, ticket } : input));
  const profile: SignupProfile = { storeName: input.storeName.trim(), phone: input.phone.trim(), address: input.address.trim() };
  write(K.signupStore, profile.storeName);
  write(K.signupProfile, JSON.stringify(profile));
  return claims;
}
export const passwordSignIn = async (email: string, password: string) => keep(await api<SessionBody>('POST', '/api/auth/login', { email, password }));
export const resetPassword = async (email: string, code: string, password: string) => keep(await api<SessionBody>('POST', '/api/auth/reset', { email, code, password }));
/** Settings: other devices are signed out; this one keeps going with a new session. */
export const changePassword = async (current: string, password: string) => keep(await api<SessionBody>('POST', '/api/auth/password', { current, password }, true));
/** The store name typed at sign-up on this device, to prefill the first-time setup. */
export const signupStoreName = (): string => read(K.signupStore) ?? '';
/** Shop details typed at sign-up on this device; empty fields when there are none. */
export function signupProfile(): SignupProfile {
  try {
    const p = JSON.parse(read(K.signupProfile) ?? '{}') as Partial<SignupProfile>;
    const str = (v: unknown) => (typeof v === 'string' ? v : '');
    return { storeName: str(p.storeName) || signupStoreName(), phone: str(p.phone), address: str(p.address) };
  } catch {
    return { storeName: signupStoreName(), phone: '', address: '' };
  }
}

export const requestCode = (email: string) => api<{ ok: true }>('POST', '/api/auth/code', { email });
export const verifyCode = async (email: string, code: string) => keep(await api<SessionBody>('POST', '/api/auth/verify', { email, code }));
export const googleSignIn = async (idToken: string) => keep(await api<SessionBody>('POST', '/api/auth/google', { idToken }));

/** New pass with the server's current entitlement. Throws ApiError('signed_out', 401) when the session is gone. */
export async function refreshPass(): Promise<PassClaims> {
  const refreshToken = read(K.refresh);
  if (!refreshToken) throw new ApiError('signed_out', 401);
  return keep(await api<SessionBody>('POST', '/api/auth/refresh', { refreshToken }));
}

export async function signOut(): Promise<void> {
  const refreshToken = read(K.refresh);
  write(K.pass, null);
  write(K.refresh, null);
  if (refreshToken) await api('POST', '/api/auth/signout', { refreshToken }).catch(() => undefined);
}

export interface BillingOverview {
  account: { email: string; plan: 'trial' | 'paid'; until: number; trialEndsAt: number; paidUntil: number | null };
  plans: PlanOffer[];
  /** Midtrans is set up on the server (ADR-031). */
  onlinePayment?: boolean;
  payments?: PaidPeriod[];
  /** ADR-040: plan names on sale that include each feature. Absent on older servers. */
  featurePlans?: Partial<Record<FeatureId, string[]>>;
}
/** A payment on this account's ledger (online or recorded by the admin). */
export interface PaidPeriod {
  id: string;
  paidOn: string;
  amount: number;
  days: number;
  planName: string;
  endsAt: number;
}
export type CheckoutState = 'pending' | 'paid' | 'failed' | 'expired';
export interface CheckoutResult {
  orderId: string;
  status: CheckoutState;
  planName: string;
  amount: number;
  days: number;
  until: number;
}
/** A plan as set in the admin console, with today's price (ADR-014); the price charged at checkout (ADR-031). */
export interface PlanOffer {
  id: string;
  name: string;
  days: number;
  amount: number;
  regularAmount: number;
  promoEndsAt: number | null;
  note: string;
  badge: string;
  features: string[];
}
export interface CampaignPopup {
  id: string;
  title: string;
  body: string;
  imageUrl: string | null;
  linkUrl: string | null;
  ctaLabel: string;
  endsAt: number;
}
export const billingOverview = () => api<BillingOverview>('GET', '/api/billing', undefined, true);
/** Starts a Midtrans Snap payment; open `redirectUrl` to pay (ADR-031). */
export const startCheckout = (planId: string) => api<{ orderId: string; redirectUrl: string }>('POST', '/api/billing/checkout', { planId }, true);
/** After returning from Snap: the order's state, checked with Midtrans when still pending. */
export const checkoutStatus = (orderId: string) => api<CheckoutResult>('GET', `/api/billing/checkout/${encodeURIComponent(orderId)}`, undefined, true);
/** The live in-app campaigns, if any (public, cached at the edge for a minute): once per account, and on register open (ADR-020). */
export const appCampaign = () => api<{ popup: CampaignPopup | null; registerPopup?: CampaignPopup | null }>('GET', '/api/public/app');
/** Daily sales totals for this account (ADR-020). Bearer = refresh token; never rotates it. */
export const postDailyTotals = (body: { appVersion: string; rows: unknown[] }) => api<{ ok: true; saved: number }>('POST', '/api/merchant/daily', body, true);
/** Campaign pop-up events (ADR-037): queued on the device, sent in the background with the refresh token. */
export const postCampaignEvents = (body: { appVersion: string; device: string; visitorId: string | null; events: unknown[] }) =>
  api<{ ok: true; saved: number; dropped: number }>('POST', '/api/campaign-events', body, true);
