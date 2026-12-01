import { safeEqual, sha512 } from './crypto';
import type { PaymentKind } from './adminTypes';

/** Midtrans Snap (redirect mode, no snap.js) and Core status API (ADR-031). Only the server key is used. */

export interface SnapRequest {
  orderId: string;
  amount: number;
  itemId: string;
  itemName: string;
  email: string;
  name: string;
  phone: string;
  finishUrl: string;
}
export interface MidtransStatus {
  transactionStatus: string;
  fraudStatus: string | null;
  grossAmount: number;
  paymentType: string | null;
}
export interface Midtrans {
  serverKey: string;
  production: boolean;
  createSnap(r: SnapRequest): Promise<{ token: string; redirectUrl: string }>;
  getStatus(orderId: string): Promise<MidtransStatus | null>;
}

/** Notification signature: SHA-512(order_id + status_code + gross_amount + server_key). */
export async function validSignature(n: Record<string, unknown>, serverKey: string): Promise<boolean> {
  const { order_id, status_code, gross_amount, signature_key } = n;
  if (typeof order_id !== 'string' || typeof status_code !== 'string' || typeof gross_amount !== 'string' || typeof signature_key !== 'string') return false;
  return safeEqual(await sha512(order_id + status_code + gross_amount + serverKey), signature_key.toLowerCase());
}

/** settlement, or a card capture that passed fraud screening. */
export const isPaidStatus = (status: string, fraud: string | null) => status === 'settlement' || (status === 'capture' && (fraud === null || fraud === 'accept'));
export const isFailedStatus = (status: string) => status === 'deny' || status === 'cancel' || status === 'failure';

/** Midtrans payment_type → the ledger's payment kinds (migration 003 check). */
export function paymentKind(type: string | null): PaymentKind {
  if (type === 'qris') return 'qris';
  if (type === 'gopay' || type === 'shopeepay' || type === 'dana' || type === 'ovo') return 'ewallet';
  if (type === 'bank_transfer' || type === 'echannel' || type === 'permata' || type === 'bca_klikpay' || type === 'bri_epay') return 'transfer';
  return 'other';
}

/** Sandbox keys start with "SB-"; anything else talks to production. */
export const isProductionKey = (serverKey: string) => !serverKey.startsWith('SB-');

/** MIDTRANS_ENV=sandbox|production wins; otherwise the key prefix decides (newer generated keys may lack "SB-"). */
export function isProduction(serverKey: string, env?: string): boolean {
  if (env === 'sandbox') return false;
  if (env === 'production') return true;
  return isProductionKey(serverKey);
}

export function midtransClient(serverKey: string, fetchFn: typeof fetch = fetch, production = isProductionKey(serverKey)): Midtrans {
  const snapBase = production ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com';
  const apiBase = production ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';
  const headers = { Authorization: 'Basic ' + btoa(serverKey + ':'), Accept: 'application/json', 'Content-Type': 'application/json' };
  return {
    serverKey,
    production,
    async createSnap(r) {
      const res = await fetchFn(`${snapBase}/snap/v1/transactions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          transaction_details: { order_id: r.orderId, gross_amount: r.amount },
          item_details: [{ id: r.itemId, price: r.amount, quantity: 1, name: r.itemName.slice(0, 50) }],
          customer_details: { first_name: r.name.slice(0, 50) || undefined, email: r.email, phone: r.phone || undefined },
          callbacks: { finish: r.finishUrl },
          expiry: { unit: 'hours', duration: 24 },
        }),
      });
      if (!res.ok) throw new Error(`midtrans_snap_${res.status}`);
      const j = (await res.json()) as { token?: string; redirect_url?: string };
      if (!j.token || !j.redirect_url) throw new Error('midtrans_snap_shape');
      return { token: j.token, redirectUrl: j.redirect_url };
    },
    async getStatus(orderId) {
      const res = await fetchFn(`${apiBase}/v2/${encodeURIComponent(orderId)}/status`, { headers });
      if (!res.ok) return null;
      const j = (await res.json()) as { status_code?: string; transaction_status?: string; fraud_status?: string; gross_amount?: string; payment_type?: string };
      if (j.status_code === '404' || !j.transaction_status) return null;
      return { transactionStatus: j.transaction_status, fraudStatus: j.fraud_status ?? null, grossAmount: Math.round(Number(j.gross_amount)), paymentType: j.payment_type ?? null };
    },
  };
}

/**
 * Local dev and e2e only (DEV_MODE=1, MIDTRANS_SERVER_KEY=dev-…): Snap "redirects" straight back to the app, and
 * the status check reports the order as paid by QRIS, so the whole flow runs without Midtrans.
 */
export function devMidtrans(serverKey: string, appOrigin: string): Midtrans {
  const amounts = new Map<string, number>();
  return {
    serverKey,
    production: false,
    async createSnap(r) {
      amounts.set(r.orderId, r.amount);
      return { token: 'dev', redirectUrl: r.finishUrl.startsWith(appOrigin) ? r.finishUrl : appOrigin };
    },
    async getStatus(orderId) {
      const amount = amounts.get(orderId);
      return amount === undefined ? null : { transactionStatus: 'settlement', fraudStatus: null, grossAmount: amount, paymentType: 'qris' };
    },
  };
}
