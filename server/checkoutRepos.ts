import type { NeonQueryFunction } from '@neondatabase/serverless';
import type { Checkout, CheckoutRepo, CheckoutStatus } from './checkoutTypes';

type Row = Record<string, unknown>;
type Sql = NeonQueryFunction<false, false>;
const ms = (v: unknown) => new Date(v as string).getTime();
const iso = (v: number) => new Date(v).toISOString();

const checkout = (r: Row): Checkout => ({
  orderId: r.order_id as string,
  accountId: r.account_id as string,
  planId: r.plan_id as string,
  planName: r.plan_name as string,
  amount: Number(r.amount),
  days: Number(r.days),
  status: r.status as CheckoutStatus,
  redirectUrl: r.redirect_url as string,
  paymentType: (r.payment_type as string | null) ?? null,
  createdAt: ms(r.created_at),
  updatedAt: ms(r.updated_at),
});

/** Neon storage for online checkouts (migration 009). */
export function neonCheckoutRepo(sql: Sql): CheckoutRepo {
  return {
    async createCheckout(c) {
      await sql`insert into checkouts (order_id, account_id, plan_id, plan_name, amount, days, status, redirect_url, payment_type, created_at, updated_at)
        values (${c.orderId}, ${c.accountId}, ${c.planId}, ${c.planName}, ${c.amount}, ${c.days}, ${c.status}, ${c.redirectUrl}, ${c.paymentType}, ${iso(c.createdAt)}, ${iso(c.updatedAt)})`;
    },
    async findCheckout(orderId) {
      const [r] = (await sql`select * from checkouts where order_id = ${orderId}`) as Row[];
      return r ? checkout(r) : null;
    },
    async listCheckouts(accountId, limit) {
      const r = (await sql`select * from checkouts where account_id = ${accountId} order by created_at desc limit ${limit}`) as Row[];
      return r.map(checkout);
    },
    async setCheckoutStatus(orderId, status, paymentType, at) {
      const r = (await sql`update checkouts set status = ${status}, payment_type = coalesce(${paymentType}, payment_type), updated_at = ${iso(at)}
        where order_id = ${orderId} and status <> 'paid' returning order_id`) as Row[];
      return r.length === 1;
    },
  };
}

/** In-memory version for tests and local dev. */
export function memoryCheckoutRepo(): CheckoutRepo & { checkouts: Map<string, Checkout> } {
  const checkouts = new Map<string, Checkout>();
  return {
    checkouts,
    async createCheckout(c) {
      if (checkouts.has(c.orderId)) throw new Error('duplicate_order');
      checkouts.set(c.orderId, structuredClone(c));
    },
    async findCheckout(orderId) {
      const c = checkouts.get(orderId);
      return c ? structuredClone(c) : null;
    },
    async listCheckouts(accountId, limit) {
      return [...checkouts.values()].filter((c) => c.accountId === accountId).sort((a, b) => b.createdAt - a.createdAt).slice(0, limit).map((c) => structuredClone(c));
    },
    async setCheckoutStatus(orderId, status, paymentType, at) {
      const c = checkouts.get(orderId);
      if (!c || c.status === 'paid') return false;
      c.status = status;
      c.paymentType = paymentType ?? c.paymentType;
      c.updatedAt = at;
      return true;
    },
  };
}
