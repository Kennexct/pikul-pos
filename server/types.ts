import type { CampaignEventRepo } from './campaignEventTypes';
import type { AdminRepo } from './adminTypes';
import type { CheckoutRepo } from './checkoutTypes';
import type { Midtrans } from './midtrans';
import type { ReceiptRepo } from './receiptTypes';
import type { SyncRepo } from './syncTypes';

/** A plan Kenny sets in the admin console (ADR-014). `id` is a fixed slug; payments point at it. */
export interface PlanDef {
  id: string;
  name: string;
  amount: number; // integer Rupiah
  days: number;
  note: string;
  badge: string;
  features: string[];
  active: boolean; // shown on the landing page and in the app, and sellable
  sort: number;
  updatedAt: number;
}

/** A scheduled pop-up banner for the landing page and/or the merchant app, optionally with a promo price (ADR-014). */
export interface Campaign {
  id: string;
  name: string; // internal
  title: string; // heading, and the banner's alt text
  body: string;
  imageUrl: string | null; // uploaded (/api/public/images/<id>) or https
  linkUrl: string | null; // the whole banner opens this when set
  ctaLabel: string; // button under the banner; shown only with a link
  showOnLanding: boolean;
  showInApp: boolean; // once per merchant account, after sign-in / next app open
  showOnRegister: boolean; // first register opening of each business day (ADR-020)
  startsAt: number;
  endsAt: number;
  enabled: boolean;
  archived: boolean;
  planId: string | null;
  promoAmount: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface StoredImage {
  id: string;
  mime: 'image/png' | 'image/jpeg' | 'image/webp';
  data: Uint8Array;
  createdAt: number;
}

export interface AdminAuditEntry {
  at: number;
  email: string;
  action: string;
  target: string;
  detail: unknown;
}

/** Default free trial for new sign-ups when the admin has not set one (ADR-030: `app_settings.trial_days`). */
export const TRIAL_DAYS = 14;
export const MIN_TRIAL_DAYS = 1;
export const MAX_TRIAL_DAYS = 90;
export const DAY_MS = 86_400_000;

export interface Account {
  id: string;
  email: string;
  googleSub: string | null;
  createdAt: number;
  trialEndsAt: number;
  paidUntil: number | null; // entitlement beyond the trial: payments ledger, manual or Midtrans (ADR-031)
  /** Sign-up profile (ADR-023). Empty on accounts made before v0.18. */
  ownerName?: string;
  storeName?: string;
  phone?: string; // digits, starts with 62
  city?: string; // sign-ups before v0.24 only
  address?: string; // v0.24 sign-up (ADR-030), optional
  /** When the admin last changed the email or WhatsApp; the admin's WhatsApp then wins over the shop phone in the console. */
  contactEditedAt?: number | null;
}

/** What the merchant types on the sign-up page (ADR-023). */
export interface MerchantProfile {
  ownerName: string;
  storeName: string;
  phone: string;
  city: string;
  address: string;
}

export interface LoginCode {
  email: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
  sentAt: number;
}

export interface RefreshToken {
  tokenHash: string;
  accountId: string;
  expiresAt: number;
}

export interface Repo extends AdminRepo, SyncRepo, ReceiptRepo, CheckoutRepo, CampaignEventRepo {
  findAccountByEmail(email: string): Promise<Account | null>;
  findAccountById(id: string): Promise<Account | null>;
  /** Inserts; returns false when the email is taken. */
  createAccount(a: Account, passwordHash?: string | null): Promise<boolean>;
  getPasswordHash(id: string): Promise<string | null>;
  setPasswordHash(id: string, hash: string, at: number): Promise<void>;
  setGoogleSub(id: string, sub: string): Promise<void>;
  setPaidUntil(id: string, paidUntil: number): Promise<void>;
  /** Admin edit of email and WhatsApp (ADR-030). 'taken' when another account has the email. */
  updateContact(id: string, c: { email: string; phone: string; at: number }): Promise<'ok' | 'taken' | 'missing'>;

  getLoginCode(email: string): Promise<LoginCode | null>;
  putLoginCode(c: LoginCode): Promise<void>;
  /** Uses one of the code's attempts atomically (ADR-039). Null when there is no live code or no attempt left. */
  claimCodeAttempt(email: string, now: number, maxAttempts: number): Promise<{ codeHash: string } | null>;
  deleteLoginCode(email: string): Promise<void>;

  putRefreshToken(t: RefreshToken): Promise<void>;
  findRefreshToken(tokenHash: string): Promise<RefreshToken | null>;
  takeRefreshToken(tokenHash: string): Promise<RefreshToken | null>; // read and delete (rotation)
  deleteRefreshTokens(accountId: string): Promise<void>;

  listPlans(): Promise<PlanDef[]>;
  putPlan(p: PlanDef): Promise<void>;
  listCampaigns(): Promise<Campaign[]>; // not archived
  findCampaign(id: string): Promise<Campaign | null>;
  putCampaign(c: Campaign): Promise<void>;
  putImage(i: StoredImage): Promise<void>;
  getImage(id: string): Promise<StoredImage | null>;
  addAudit(e: AdminAuditEntry): Promise<void>;
}

/** A receipt email to a customer (ADR-028). */
export interface ReceiptMail {
  to: string;
  /** Shown as "<fromName> via Pikul". */
  fromName: string;
  replyTo: string | null;
  subject: string;
  html: string;
  text: string;
  png: Uint8Array;
  fileName: string;
}

/** Why a 6-digit code is sent: forgot password / code sign-in, or confirming a new sign-up (ADR-029). */
export type CodePurpose = 'signin' | 'signup';

export interface Mailer {
  sendLoginCode(email: string, code: string, purpose?: CodePurpose): Promise<void>;
  /** Absent on mailers that cannot send receipts (tests). */
  sendReceipt?(m: ReceiptMail): Promise<void>;
}

export interface PassSigner {
  sign(claims: { sub: string; email: string; plan: 'trial' | 'paid'; until: number; features?: string[] }): Promise<string>;
}

export interface GoogleVerifier {
  verify(idToken: string): Promise<{ sub: string; email: string } | null>;
}

export interface Deps {
  repo: Repo;
  mailer: Mailer;
  signer: PassSigner;
  google: GoogleVerifier | null;
  now: () => number;
  appOrigin: string;
  /** False when no mail provider is configured: forgot-password by email is hidden (ADR-023) and sign-up needs no email code (ADR-029). */
  emailEnabled: boolean;
  /** ADMIN_PASSWORD (ADR-020). Null or shorter than 12 characters = console closed. */
  adminPassword: string | null;
  /** MIDTRANS_SERVER_KEY set (ADR-031). Absent or null = online payment off; the app shows the plans only. */
  midtrans?: Midtrans | null;
}

/** Per-request facts the router needs besides the body. */
export interface RequestCtx {
  ip: string;
  query: URLSearchParams;
}

export interface ApiResponse {
  status: number;
  body: unknown;
  /** Edge-cacheable for this many seconds (public GETs only). */
  cacheSeconds?: number;
  /** Set on admin writes so the wrapper can drop the cached public landing data. */
  purgePublic?: boolean;
  /** Text body such as CSV; `body` is ignored when set. */
  text?: { contentType: string; content: string; filename?: string };
  /** Binary body (images); `body` is ignored when set. */
  raw?: { contentType: string; bytes: Uint8Array };
}
