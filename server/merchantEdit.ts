import { isResponse, requireAdmin } from './adminAuth';
import { normalizeEmail } from './auth';
import { normalizePhone } from './signup';
import type { ApiResponse, Deps } from './types';

const bad = (error: string, status = 400): ApiResponse => ({ status, body: { error } });

/**
 * Admin → Merchant → "Ubah kontak" (ADR-030): the account email (used to sign in) and the WhatsApp Pikul uses
 * to reach the merchant. Sessions stay; the next pass refresh carries the new email.
 */
export async function adminMerchantContact(deps: Deps, auth: string | null, id: string, body: unknown): Promise<ApiResponse> {
  const admin = await requireAdmin(deps, auth);
  if (isResponse(admin)) return admin;
  const b = (body ?? {}) as Record<string, unknown>;
  const email = normalizeEmail(b.email);
  if (!email) return bad('invalid_email');
  const phone = normalizePhone(b.phone);
  if (!phone) return bad('invalid_phone');
  const before = await deps.repo.findAccountById(id);
  if (!before) return bad('not_found', 404);
  if (before.email === email && before.phone === phone) return { status: 200, body: { email, phone } };
  const now = deps.now();
  const r = await deps.repo.updateContact(id, { email, phone, at: now });
  if (r === 'missing') return bad('not_found', 404);
  if (r === 'taken') return bad('email_taken', 409);
  await deps.repo.addAudit({ at: now, email: admin.actor, action: 'merchant.contact', target: id, detail: { email: { from: before.email, to: email }, phone: { from: before.phone ?? '', to: phone } } });
  return { status: 200, body: { email, phone } };
}
