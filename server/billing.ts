import { enabledFeatures, FEATURE_IDS, loadPlanFeatures, type FeatureId, type PlanFeatures } from './features';
import { buildPayment, jakartaDate } from './ledger';
import { accountFromBearer, entitledUntil, planOf } from './auth';
import { offers, priceNow } from './catalog';
import type { Checkout } from './checkoutTypes';
import { randomToken, sha256 } from './crypto';
import { isFailedStatus, isPaidStatus, paymentKind, validSignature } from './midtrans';
import type { ApiResponse, Deps, PlanDef } from './types';

/** Subscription billing (ADR-015 plans, ADR-031 Midtrans Snap). Price and days always come from the server. */

const bad = (error: string, status = 400): ApiResponse => ({ status, body: { error } });
const HOUR_MS = 3_600_000;
const CHECKOUTS_PER_HOUR = 10;
/** A pending checkout for the same plan and price is reused for this long (Snap links last 24 h). */
const REUSE_MS = 12 * HOUR_MS;
export const ORDER_ID_RE = /^PKL-[0-9A-Z]{6,12}-[0-9A-F]{8}$/;

export const finishUrl = (deps: Deps, orderId: string) => `${deps.appOrigin}/app/pengaturan?tab=subscription&bayar=${encodeURIComponent(orderId)}`;

/** The ledger row id for an order: the same order can never be recorded twice (payments.id is the primary key). */
export async function paymentIdFor(orderId: string): Promise<string> {
  const h = await sha256(`midtrans:${orderId}`);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-${((parseInt(h[16] ?? '0', 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** ADR-040: for each feature, the names of the plans on sale that include it (the app's locked page lists them). */
function featurePlans(plans: readonly PlanDef[], map: PlanFeatures): Record<FeatureId, string[]> {
  const sold = [...plans].filter((p) => p.active).sort((x, y) => x.sort - y.sort);
  return Object.fromEntries(FEATURE_IDS.map((f) => [f, sold.filter((p) => enabledFeatures(map, p.id).includes(f)).map((p) => p.name)])) as Record<FeatureId, string[]>;
}

export async function overview(deps: Deps, auth: string | null): Promise<ApiResponse> {
  const a = await accountFromBearer(deps, auth);
  if (!a) return bad('signed_out', 401);
  const [plans, campaigns, payments, planFeatures] = await Promise.all([
    deps.repo.listPlans(),
    deps.repo.listCampaigns(),
    deps.repo.listPayments({ accountId: a.id, limit: 10 }),
    loadPlanFeatures(deps).catch(() => ({})),
  ]);
  return {
    status: 200,
    body: {
      account: { email: a.email, plan: planOf(a), until: entitledUntil(a), trialEndsAt: a.trialEndsAt, paidUntil: a.paidUntil },
      plans: offers(plans, campaigns, deps.now()),
      onlinePayment: Boolean(deps.midtrans),
      featurePlans: featurePlans(plans, planFeatures),
      payments: payments
        .filter((p) => p.cancelledAt === null)
        .map((p) => ({ id: p.id, paidOn: p.paidOn, amount: p.amount, days: p.days, planName: plans.find((x) => x.id === p.planId)?.name ?? '', endsAt: p.endsAt })),
    },
  };
}

/** Starts a Snap payment for one plan at today's price and returns the Midtrans page to open. */
export async function checkout(deps: Deps, auth: string | null, body: unknown): Promise<ApiResponse> {
  const a = await accountFromBearer(deps, auth);
  if (!a) return bad('signed_out', 401);
  if (!deps.midtrans) return bad('payments_off', 503);
  const planId = (body as { planId?: unknown } | null)?.planId;
  const plan = (await deps.repo.listPlans()).find((p) => p.id === planId && p.active);
  if (!plan) return bad('invalid_plan');
  const now = deps.now();
  const { amount } = priceNow(plan, await deps.repo.listCampaigns(), now);

  const open = (await deps.repo.listCheckouts(a.id, 5)).find((c) => c.status === 'pending' && c.planId === plan.id && c.amount === amount && c.days === plan.days && now - c.createdAt < REUSE_MS && c.redirectUrl);
  if (open) return { status: 200, body: { orderId: open.orderId, redirectUrl: open.redirectUrl } };

  const rateKey = `checkout:${a.id}`;
  if (!(await deps.repo.takeRate(rateKey, now - HOUR_MS, CHECKOUTS_PER_HOUR, now))) return bad('too_many_requests', 429);

  const orderId = `PKL-${now.toString(36)}-${randomToken(4)}`.toUpperCase();
  let snap: { redirectUrl: string };
  try {
    snap = await deps.midtrans.createSnap({
      orderId,
      amount,
      itemId: plan.id,
      itemName: `Pikul ${plan.name} (${plan.days} hari)`,
      email: a.email,
      name: a.ownerName || a.storeName || '',
      phone: a.phone ? `+${a.phone}` : '',
      finishUrl: finishUrl(deps, orderId),
    });
  } catch (err) {
    console.error('midtrans_snap_failed', err instanceof Error ? err.message : err);
    return bad('payment_unavailable', 502);
  }
  // Stored before the link is handed out, so every payment Midtrans can report has a checkout to match.
  await deps.repo.createCheckout({ orderId, accountId: a.id, planId: plan.id, planName: plan.name, amount, days: plan.days, status: 'pending', redirectUrl: snap.redirectUrl, paymentType: null, createdAt: now, updatedAt: now });
  return { status: 200, body: { orderId, redirectUrl: snap.redirectUrl } };
}

/** Records a confirmed checkout in the payments ledger once and extends paid_until (no trial or paid day is lost). */
async function applyPaid(deps: Deps, c: Checkout, paymentType: string | null): Promise<void> {
  if (c.status === 'paid') return;
  const id = await paymentIdFor(c.orderId);
  for (let attempt = 0; attempt < 3; attempt++) {
    if (await deps.repo.findPayment(id)) break;
    const account = await deps.repo.findAccountById(c.accountId);
    if (!account) return;
    const now = deps.now();
    const p = buildPayment(
      { planId: c.planId, amount: c.amount, days: c.days, method: paymentKind(paymentType), reference: c.orderId, paidOn: jakartaDate(now), note: `Midtrans${paymentType ? ` · ${paymentType}` : ''}` },
      account,
      now,
      id,
      'midtrans',
    );
    try {
      if (await deps.repo.recordPayment(p, account.paidUntil)) {
        await deps.repo.addAudit({ at: now, email: 'midtrans', action: 'payment.online', target: p.id, detail: { orderId: c.orderId, amount: c.amount, days: c.days, paymentType } });
        break;
      }
    } catch {
      // A parallel notification inserted the same id first: the next loop sees it.
    }
  }
  await deps.repo.setCheckoutStatus(c.orderId, 'paid', paymentType, deps.now());
}

async function applyStatus(deps: Deps, c: Checkout, s: { transactionStatus: string; fraudStatus: string | null; paymentType: string | null }) {
  if (isPaidStatus(s.transactionStatus, s.fraudStatus)) return applyPaid(deps, c, s.paymentType);
  if (c.status !== 'pending') return;
  if (isFailedStatus(s.transactionStatus)) await deps.repo.setCheckoutStatus(c.orderId, 'failed', s.paymentType, deps.now());
  else if (s.transactionStatus === 'expire') await deps.repo.setCheckoutStatus(c.orderId, 'expired', s.paymentType, deps.now());
}

/**
 * Midtrans HTTP notification (Settings → Payment → Notification URL). Unknown orders (the dashboard's test) get 200.
 * A notification is trusted when its signature and amount match; otherwise the order is confirmed with Midtrans'
 * status API using our key (covers keys whose notifications are signed differently). Anything else is refused so
 * Midtrans retries.
 */
export async function notification(deps: Deps, body: unknown): Promise<ApiResponse> {
  if (!deps.midtrans) return bad('payments_off', 503);
  const n = (body ?? {}) as Record<string, unknown>;
  if (typeof n.order_id !== 'string' || !n.order_id) return bad('invalid_notification');
  const c = await deps.repo.findCheckout(n.order_id);
  if (!c) return { status: 200, body: { ok: true, ignored: 'unknown_order' } };
  const signed = await validSignature(n, deps.midtrans.serverKey);
  if (signed && Math.round(Number(n.gross_amount)) === c.amount) {
    await applyStatus(deps, c, {
      transactionStatus: String(n.transaction_status ?? ''),
      fraudStatus: typeof n.fraud_status === 'string' ? n.fraud_status : null,
      paymentType: typeof n.payment_type === 'string' ? n.payment_type : null,
    });
    return { status: 200, body: { ok: true } };
  }
  const s = await deps.midtrans.getStatus(c.orderId).catch(() => null);
  if (s && s.grossAmount === c.amount) {
    await applyStatus(deps, c, s);
    return { status: 200, body: { ok: true, verified: 'status_api' } };
  }
  console.error('midtrans_notify_refused', c.orderId, signed ? 'amount_mismatch' : 'bad_signature');
  return signed ? bad('amount_mismatch') : bad('bad_signature', 403);
}

/** The app asks after returning from Snap; a pending order is checked with Midtrans directly in case the notification is late. */
export async function checkoutStatus(deps: Deps, auth: string | null, orderId: string): Promise<ApiResponse> {
  const a = await accountFromBearer(deps, auth);
  if (!a) return bad('signed_out', 401);
  const c = await deps.repo.findCheckout(orderId);
  if (!c || c.accountId !== a.id) return bad('not_found', 404);
  if (c.status === 'pending' && deps.midtrans) {
    const s = await deps.midtrans.getStatus(orderId).catch(() => null);
    if (s && s.grossAmount === c.amount) await applyStatus(deps, c, s);
  }
  const fresh = (await deps.repo.findCheckout(orderId))!;
  const account = (await deps.repo.findAccountById(a.id)) ?? a;
  return { status: 200, body: { orderId, status: fresh.status, planName: fresh.planName, amount: fresh.amount, days: fresh.days, until: entitledUntil(account) } };
}
