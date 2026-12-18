import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { PageHeader } from '../../components/Layout/PageHeader';
import { LoadingScreen } from '../../components/ui/LoadingScreen';
import { useAppData } from '../../hooks/useAppData';
import { usePeriodData } from '../../hooks/usePeriodData';
import { getBusinessDate } from '../../lib/businessDate';
import { formatRange } from '../../lib/dateRange';
import { useDateRange } from '../../hooks/useDateRange';
import { summarize } from '../../lib/reports';
import { canRefund, canVoid, refundOrder, voidOrder, type Eligibility, type ReasonInput, type RefundContext } from '../../services/refunds';
import { requestOwnerApproval, type OwnerApproval } from '../../store/usePinPromptStore';
import { useSessionStore } from '../../store/useSessionStore';
import type { Id, Order } from '../../types';
import { EMPTY_FILTER, HistoryFilters, isFilterEmpty, type HistoryFilter } from './HistoryFilters';
import { HistoryList } from './HistoryList';
import { HistorySummary } from './HistorySummary';
import { OrderDetailSheet } from './OrderDetailSheet';
import { RefundSheet } from './RefundSheet';
import { VoidSheet } from './VoidSheet';
import { t } from '../../i18n';

type Action = 'detail' | 'void' | 'refund';

function matchesFilter(order: Order, filter: HistoryFilter): boolean {
  const query = filter.query.trim().toLowerCase();
  return (
    (filter.status === 'all' || order.status === filter.status) &&
    (filter.paymentMethodId === 'all' || order.payments.some((p) => p.paymentMethodId === filter.paymentMethodId)) &&
    (filter.salesModeId === 'all' || order.salesModeId === filter.salesModeId) &&
    (query === '' ||
      order.receiptNo.toLowerCase().includes(query) ||
      order.label.toLowerCase().includes(query) ||
      (order.customerNameSnapshot ?? '').toLowerCase().includes(query))
  );
}

type NamedOption = { id: Id; name: string };

/** Filter choices: what exists now, plus removed methods/modes that still appear in this period's sales. */
function withRemoved(current: readonly NamedOption[], seen: readonly NamedOption[]): NamedOption[] {
  const known = new Set(current.map((c) => c.id));
  const removed = new Map<Id, NamedOption>();
  for (const item of seen) if (!known.has(item.id)) removed.set(item.id, { id: item.id, name: `${item.name} (dihapus)` });
  return [...current, ...removed.values()];
}

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : t('Terjadi kesalahan.'));

/** M10 sales history + M11 void/refund entry point. */
export function HistoryPage() {
  const { store, catalog, access } = useAppData();
  const storeId = useSessionStore((s) => s.storeId);
  const cashier = useSessionStore((s) => s.cashier);
  const today = store ? getBusinessDate(new Date(), store) : new Date().toISOString().slice(0, 10);

  const dateRange = useDateRange(today);
  const { range } = dateRange;
  const [filter, setFilter] = useState<HistoryFilter>(EMPTY_FILTER);
  const [selected, setSelected] = useState<{ id: Id; action: Action } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  /** One-time owner approval for the action sheet that is open (ADR-004); cleared when it closes. */
  const [approval, setApproval] = useState<OwnerApproval | null>(null);

  const history = usePeriodData(storeId, range);

  const filtered = useMemo(() => history?.sales.filter((o) => matchesFilter(o, filter)) ?? [], [history, filter]);
  const methodOptions = useMemo(
    () => withRemoved(catalog?.paymentMethods ?? [], (history?.sales ?? []).flatMap((o) => o.payments.map((p) => ({ id: p.paymentMethodId, name: p.methodNameSnapshot })))),
    [catalog, history],
  );
  const modeOptions = useMemo(
    () => withRemoved(catalog?.salesModes ?? [], (history?.sales ?? []).map((o) => ({ id: o.salesModeId, name: o.salesModeNameSnapshot }))),
    [catalog, history],
  );
  // ADR-002: refunds count on their own day; a filter applies to a refund through its original order.
  const summary = useMemo(() => {
    const refunds = (history?.refundsInRange ?? []).filter((r) => {
      const original = history?.ordersById.get(r.orderId);
      return original ? matchesFilter(original, filter) : isFilterEmpty(filter);
    });
    return summarize(filtered, refunds);
  }, [filtered, history, filter]);

  if (!store || !catalog || !cashier) return <LoadingScreen />;

  const ctx: RefundContext = { store, actorId: cashier.memberId, access };
  const actionCtx: RefundContext = { ...ctx, access: approval ?? access };
  const order = selected ? history?.ordersById.get(selected.id) : undefined;
  const refunds = (order && history?.refundsByOrder.get(order.id)) || [];
  const voidEligibility: Eligibility = order ? canVoid(order, refunds, ctx) : { ok: false, reason: '' };
  const refundEligibility: Eligibility = order ? canRefund(order, ctx) : { ok: false, reason: '' };

  const backToDetail = () => {
    setApproval(null);
    setSelected((prev) => (prev ? { ...prev, action: 'detail' } : prev));
  };

  /** Opens the void/refund sheet; asks for the owner PIN first when that is the only thing missing. */
  const begin = async (action: 'void' | 'refund', eligibility: Eligibility, reason: string) => {
    if (!order) return;
    if (!eligibility.ok) {
      if (!eligibility.needsOwnerPin) return;
      const granted = await requestOwnerApproval(reason);
      if (!granted) return;
      setApproval(granted);
    }
    setSelected({ id: order.id, action });
  };

  const run = async (task: () => Promise<unknown>, success: string) => {
    setIsSubmitting(true);
    try {
      await task();
      toast.success(success);
      backToDetail();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVoid = (reason: ReasonInput) => order && void run(() => voidOrder(order.id, reason, actionCtx), t('{0} di-void', order.receiptNo));
  const handleRefund = (selections: Array<{ orderItemId: Id; qty: number }>, reason: ReasonInput, restock: boolean) =>
    order && void run(() => refundOrder(order.id, selections, reason, actionCtx, restock), t('Refund berhasil dicatat'));

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <PageHeader title={t('Riwayat penjualan')}
        helpTopic="riwayat" description={formatRange(range)}>
        <HistoryFilters
          dateRange={dateRange}
          today={today}
          filter={filter}
          onFilterChange={setFilter}
          paymentMethods={methodOptions}
          salesModes={modeOptions}
        />
      </PageHeader>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 md:px-8 md:py-6">
        {history === undefined ? (
          <LoadingScreen />
        ) : (
          <div className="flex flex-col gap-4">
            <HistorySummary summary={summary} />
            <HistoryList orders={filtered} onSelect={(id) => setSelected({ id, action: 'detail' })} />
          </div>
        )}
      </div>

      {order && selected?.action === 'detail' && (
        <OrderDetailSheet
          order={order}
          refunds={refunds}
          store={store}
          cashierName={history?.memberName.get(order.cashierId) ?? '—'}
          voidEligibility={voidEligibility}
          refundEligibility={refundEligibility}
          onVoid={() => void begin('void', voidEligibility, t('Void {0}', order.receiptNo))}
          onRefund={() => void begin('refund', refundEligibility, t('Refund {0}', order.receiptNo))}
          onClose={() => setSelected(null)}
        />
      )}
      {order && selected?.action === 'void' && (
        <VoidSheet order={order} isSubmitting={isSubmitting} onConfirm={handleVoid} onClose={backToDetail} />
      )}
      {order && selected?.action === 'refund' && (
        <RefundSheet order={order} refunds={refunds} isSubmitting={isSubmitting} onConfirm={handleRefund} onClose={backToDetail} />
      )}
    </section>
  );
}
