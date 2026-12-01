import { useState, type ReactNode } from 'react';
import toast from 'react-hot-toast';
import { t } from '../../i18n';
import { uuidv7 } from '../../lib/id';
import { lineGross } from '../../lib/pricing';
import { writeAudit } from '../../services/audit';
import { useCartStore } from '../../store/useCartStore';
import { requestOwnerApproval } from '../../store/usePinPromptStore';
import type { AppliedDiscount, Discount, Id, OrderTotals, Store } from '../../types';
import { DiscountSheet } from './components/DiscountSheet';

export type DiscountTarget = { kind: 'order' } | { kind: 'item'; itemId: Id };

interface Options {
  /** Undefined while loading: the hook is called before the page's loading screen. */
  store: Store | undefined;
  discounts: readonly Discount[];
  totals: OrderTotals;
  cashierId: Id;
  hasOwnerPowers: boolean;
  /** Called after applying or cancelling: the page decides where to go back to. */
  onClose: () => void;
}

/**
 * The order discount and the per-item discount (ADR-035) share one sheet. An owner-approved discount above the
 * cashier limit is written to the audit log before it is applied.
 */
export function useDiscountSheets({ store, discounts, totals, cashierId, hasOwnerPowers, onClose }: Options) {
  const [target, setTarget] = useState<DiscountTarget>({ kind: 'order' });
  const items = useCartStore((s) => s.items);
  const orderDiscount = useCartStore((s) => s.orderDiscount);
  const openOrderId = useCartStore((s) => s.openOrderId);
  const setOrderDiscount = useCartStore((s) => s.setOrderDiscount);
  const setItemDiscount = useCartStore((s) => s.setItemDiscount);

  const item = target.kind === 'item' ? items.find((i) => i.id === target.itemId) : undefined;
  const isItem = target.kind === 'item' && item !== undefined;
  const baseAmount = isItem ? lineGross(item) : totals.subtotal - totals.itemDiscountTotal;

  const apply = async (discount: AppliedDiscount | null) => {
    if (!store) return;
    try {
      if (discount?.approvedById) {
        await writeAudit({
          storeId: store.id,
          actorId: cashierId,
          entity: 'discount',
          entityId: openOrderId ?? uuidv7(),
          action: 'discount_override',
          payload: {
            approvedById: discount.approvedById,
            name: discount.name,
            type: discount.type,
            value: discount.value,
            baseAmount,
            ...(isItem ? { orderItemId: item.id, itemName: item.nameSnapshot } : {}),
          },
        });
      }
      if (isItem) setItemDiscount(item.id, discount);
      else setOrderDiscount(discount);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Terjadi kesalahan.'));
    }
  };

  const sheet: ReactNode =
    !store || (target.kind === 'item' && !item) ? null : (
      <DiscountSheet
        key={isItem ? item.id : 'order'}
        scope={isItem ? 'item' : 'order'}
        itemName={isItem ? item.nameSnapshot : undefined}
        presets={discounts.filter((d) => d.isActive && !d.deletedAt && d.scope === (isItem ? 'item' : 'order'))}
        current={isItem ? item.discount : orderDiscount}
        maxPercent={hasOwnerPowers ? null : store.settings.cashierMaxDiscountPct}
        baseAmount={baseAmount}
        onRequestOverride={async () => (await requestOwnerApproval(t('Diskon di atas batas kasir')))?.ownerId ?? null}
        onApply={(discount) => void apply(discount)}
        onClose={onClose}
      />
    );

  return { open: setTarget, sheet };
}
