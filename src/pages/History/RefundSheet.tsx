import { Minus, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet } from '../../components/ui/Sheet';
import { Switch } from '../../components/ui/Switch';
import { localDb } from '../../db/localDb';
import { defaultRestock } from '../../services/stock';
import { btnIcon, btnLink, btnPrimary, btnSecondary, sectionTitle } from '../../components/ui/styles';
import { formatRupiah } from '../../lib/money';
import { buildRefundItems, remainingQtyByItem } from '../../lib/refunds';
import type { ReasonInput } from '../../services/refunds';
import type { Id, Order, Refund } from '../../types';
import { ReasonPicker } from './ReasonPicker';
import { t } from '../../i18n';
import { formatQuantity, isMeasured, perUnit } from '../../lib/quantity';

interface RefundSheetProps {
  order: Order;
  refunds: Refund[];
  isSubmitting: boolean;
  onConfirm: (selections: Array<{ orderItemId: Id; qty: number }>, reason: ReasonInput, restock: boolean) => void;
  onClose: () => void;
}

/** M11 partial/full refund: choose qty per line; amount is previewed with the same logic the service uses. */
export function RefundSheet({ order, refunds, isSubmitting, onConfirm, onClose }: RefundSheetProps) {
  const remaining = useMemo(() => remainingQtyByItem(order, refunds), [order, refunds]);
  const [qty, setQty] = useState<Record<Id, number>>({});
  const [reason, setReason] = useState<ReasonInput>({ code: 'customer_cancel', note: '' });
  // ADR-041: put the refunded items back in stock (default on only when every item is a product that counts itself).
  const tracksStock = useLiveQuery(async () => (await localDb.stockMoves.where('refId').equals(order.id).count()) > 0, [order.id]);
  const restockDefault = useLiveQuery(() => defaultRestock(order), [order.id]);
  const [restockChoice, setRestock] = useState<boolean | null>(null);
  const restock = restockChoice ?? restockDefault ?? false;

  const selections = useMemo(
    () => Object.entries(qty).map(([orderItemId, q]) => ({ orderItemId, qty: q })).filter((s) => s.qty > 0),
    [qty],
  );
  const preview = useMemo(() => {
    if (selections.length === 0) return null;
    try {
      return buildRefundItems(order, selections, refunds);
    } catch {
      return null;
    }
  }, [order, refunds, selections]);

  const selectAll = () => setQty(Object.fromEntries(Array.from(remaining.entries())));
  const change = (id: Id, delta: number) =>
    setQty((prev) => ({ ...prev, [id]: Math.min(remaining.get(id) ?? 0, Math.max(0, (prev[id] ?? 0) + delta)) }));
  const method = order.payments[0]?.methodNameSnapshot ?? t('pembayaran awal');

  return (
    <Sheet
      title={t('Refund item')}
      subtitle={order.receiptNo}
      isOpen
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className={btnSecondary}>{t('Kembali')}</button>
          <button type="button" disabled={!preview || isSubmitting} onClick={() => onConfirm(selections, reason, tracksStock === true && restock)} className={`${btnPrimary} flex-1 justify-between!`}>
            <span>{isSubmitting ? t('Memproses…') : t('Refund via {0}', method)}</span>
            <span className="num">{preview ? formatRupiah(preview.amount) : t('Rp0')}</span>
          </button>
        </div>
      }
    >
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className={sectionTitle}>{t('Item dikembalikan')}</h3>
        <button type="button" onClick={selectAll} className={btnLink}>
          {t('Pilih semua')}
        </button>
      </div>
      <ul className="mb-5 divide-y divide-line rounded-lg border border-line">
        {order.items.map((item) => {
          const left = remaining.get(item.id) ?? 0;
          const selected = qty[item.id] ?? 0;
          // A weighed line goes back whole (ADR-011); pieces one at a time.
          const step = isMeasured(item.unit) ? left : 1;
          return (
            <li key={item.id} className={`flex items-center gap-3 px-3.5 py-2.5 ${left === 0 ? 'opacity-50' : ''}`}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-semibold">{item.nameSnapshot}</p>
                <p className="num text-meta text-muted">
                  {formatRupiah(item.unitPrice)}{perUnit(item.unit)} · {left === 0 ? t('sudah direfund') : t('sisa {0} dari {1}', formatQuantity(left, item.unit), formatQuantity(item.qty, item.unit))}
                </p>
              </div>
              <button type="button" aria-label={t('Kurangi refund {0}', item.nameSnapshot)} disabled={selected === 0} onClick={() => change(item.id, -step)} className={btnIcon}>
                <Minus aria-hidden size={18} />
              </button>
              <span className="num min-w-7 text-center text-body font-semibold">{formatQuantity(selected, item.unit)}</span>
              <button type="button" aria-label={t('Tambah refund {0}', item.nameSnapshot)} disabled={selected >= left} onClick={() => change(item.id, step)} className={btnIcon}>
                <Plus aria-hidden size={18} />
              </button>
            </li>
          );
        })}
      </ul>
      {order.orderDiscount || order.totals.serviceTotal > 0 || order.totals.taxTotal > 0 ? (
        <p className="-mt-3 mb-5 text-meta text-muted">{t('Diskon, service dan pajak ikut dikembalikan secara proporsional.')}</p>
      ) : null}
      <ReasonPicker value={reason} onChange={setReason} />
      {tracksStock && (
        <div className="mt-4">
          <Switch checked={restock} onChange={setRestock} label={t('Kembalikan ke stok')} description={t('Nyalakan bila barangnya kembali utuh (minuman botol). Makanan yang sudah dimasak biasanya tidak.')} />
        </div>
      )}
    </Sheet>
  );
}
