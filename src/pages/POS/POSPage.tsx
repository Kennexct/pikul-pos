import { PackageX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { ReceiptSheet } from '../../components/Receipt/ReceiptSheet';
import { LoadingScreen } from '../../components/ui/LoadingScreen';
import { Sheet } from '../../components/ui/Sheet';
import { SearchInput } from '../../components/ui/SearchInput';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { btnIcon } from '../../components/ui/styles';
import { Tabs } from '../../components/ui/Tabs';
import { useAppData } from '../../hooks/useAppData';
import { useCustomer } from '../../hooks/useCustomers';
import { calculateTotals, unitPriceWithOptions } from '../../lib/pricing';
import { getBusinessDate } from '../../lib/businessDate';
import { salePrice } from '../../lib/promo';
import { completeOrder, saveOpenOrder, type PaymentInput } from '../../services/orders';
import { useCartStore, type LinePrice } from '../../store/useCartStore';
import { hasVariants, isProductSoldOut, lineName, priceTarget } from '../../lib/productVariants';
import { usePracticeEnded } from '../../hooks/usePracticeCart';
import { countUnits, isMeasured } from '../../lib/quantity';
import type { Id, Order, OrderItem, Product, ProductVariant, SalesMode, SaleUnit, SelectedOption } from '../../types';
import { CartBar } from './components/CartBar';
import { CartPanel } from './components/CartPanel';
import { useRegisterGate } from './useRegisterGate';
import { CustomerPicker } from './components/CustomerPicker';
import { PaymentSheet } from './components/PaymentSheet';
import { ProductGrid } from './components/ProductGrid';
import { SaleEntrySheet } from './components/SaleEntrySheet';
import { SaveOrderSheet } from './components/SaveOrderSheet';
import { StockPriceSheet } from './components/StockPriceSheet';
import { useDiscountSheets, type DiscountTarget } from './useDiscountSheets';
import { OptionSheet } from './components/OptionSheet';
import { useStockOnMenu } from '../../hooks/useStockOnMenu';
import { t } from '../../i18n';
import { searchProducts } from '../../lib/productSearch';

/** What the entry sheet needs: a product being added, or a cart line being changed. */
interface EntryRequest {
  productId: Id;
  name: string;
  unit: SaleUnit | undefined;
  isPriceEditable: boolean;
  unitCost: number | undefined;
  options: SelectedOption[];
  variantId?: Id;
  variantName?: string;
  normalPrice: number;
  /** Normal price when `normalPrice` is a promo price (ADR-035). */
  promoFrom?: number;
  editing?: OrderItem;
}

const needsEntry = (product: Product): boolean => isMeasured(product.unit) || product.isPriceEditable === true;

type Panel = 'none' | 'cart' | 'discount' | 'customer' | 'payment' | 'save' | 'soldOut';
const ALL_CATEGORIES = 'all';

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : t('Terjadi kesalahan.'));

export function POSPage() {
  const { store, catalog, cashierId, cashierName, hasOwnerPowers } = useAppData();
  const cart = useCartStore();
  const [panel, setPanel] = useState<Panel>('none');
  /** Phone: discount/customer sheets opened from the cart sheet return to it when they close. */
  const [isFromCart, setIsFromCart] = useState(false);
  const customer = useCustomer(cart.customerId);
  const customerName = customer && !customer.deletedAt ? customer.name : null;
  const [optionProduct, setOptionProduct] = useState<Product | null>(null);
  const [entry, setEntry] = useState<EntryRequest | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [categoryId, setCategoryId] = useState<Id>(ALL_CATEGORIES);
  const [search, setSearch] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const gate = useRegisterGate(store, cashierId);

  const activeModes = useMemo(() => catalog?.salesModes.filter((m) => m.isActive) ?? [], [catalog]);
  const mode: SalesMode | undefined =
    activeModes.find((m) => m.id === cart.salesModeId) ?? activeModes.find((m) => m.isDefault) ?? activeModes[0];

  // ADR-041: Habis by stock (as sold out when the store does not sell out-of-stock items) and "Sisa N" labels.
  const stockView = useStockOnMenu(store, catalog?.products, catalog?.variantGroups);
  const menu = stockView.products;
  const productsById = useMemo(() => new Map(menu.map((p) => [p.id, p])), [menu]);

  /** Business date for promo prices (ADR-035); read on each render, so a promo starts or ends with the day. */
  const today = store ? getBusinessDate(new Date(), store) : '';

  /** Unit price of a cart line for a sales mode: product or variant price (promo included) plus add-ons (ADR-012). */
  const normalPriceFor = (item: OrderItem, salesMode: SalesMode): LinePrice => {
    const product = productsById.get(item.productId);
    if (!product) return { unitPrice: item.listPrice ?? item.unitPrice, ...(item.promoFrom !== undefined ? { promoFrom: item.promoFrom } : {}) };
    const variant = product.variants?.find((v) => v.id === item.variantId);
    const sale = salePrice(product, variant, salesMode, today);
    const unitPrice = unitPriceWithOptions(sale.price, item.options);
    return sale.promoFrom === undefined ? { unitPrice } : { unitPrice, promoFrom: unitPriceWithOptions(sale.promoFrom, item.options) };
  };

  /**
   * The cart's mode can vanish (hidden or deleted in Settings). Fall back to the default and, for a cart that is
   * not a saved order, re-price it — a saved order keeps the prices the customer was told.
   */
  const { salesModeId, setSalesMode, repriceItems, openOrderId } = cart;
  useEffect(() => {
    if (!mode || salesModeId === mode.id) return;
    setSalesMode(mode.id);
    if (salesModeId === null || openOrderId) return;
    repriceItems((item) => normalPriceFor(item, mode));
  }, [mode, salesModeId, setSalesMode, repriceItems, openOrderId, productsById]);

  /** Search matches product and variant names; the map holds the variants that matched (shown on the tile). */
  const matches = useMemo(() => searchProducts(menu, search), [menu, search]);
  const visibleProducts = useMemo(
    () => menu.filter((p) => p.isActive && (categoryId === ALL_CATEGORIES || p.categoryId === categoryId) && matches.has(p.id)),
    [menu, categoryId, matches],
  );
  const sellableProducts = useMemo(() => catalog?.products.filter((p) => p.isActive) ?? [], [catalog]);
  const soldOutCount = sellableProducts.filter(isProductSoldOut).length;
  const qtyByProduct = useMemo(() => {
    const map = new Map<Id, number>();
    cart.items.forEach((item) => map.set(item.productId, (map.get(item.productId) ?? 0) + countUnits([item])));
    return map;
  }, [cart.items]);
  const totals = useMemo(
    () => calculateTotals(cart.items, cart.orderDiscount, store ?? { taxPct: 0, servicePct: 0, isTaxInclusive: false }),
    [cart.items, cart.orderDiscount, store],
  );

  const discountSheets = useDiscountSheets({
    store,
    discounts: catalog?.discounts ?? [],
    totals,
    cashierId,
    hasOwnerPowers,
    onClose: () => setPanel(isFromCart ? 'cart' : 'none'),
  });
  usePracticeEnded(useCallback(() => setPanel('none'), []));

  if (!store || !catalog) return <LoadingScreen />;
  if (!mode) return <LoadingScreen message={t('Aktifkan minimal satu mode penjualan di Pengaturan.')} />;

  const groupsFor = (product: Product) =>
    product.variantGroupIds.flatMap((id) => catalog.variantGroups.filter((g) => g.id === id));

  /** The first item of a sale checks the register is open (ADR-017). */
  const handleSelectProduct = (product: Product) => (cart.items.length === 0 ? gate.guard(() => selectProduct(product)) : selectProduct(product));
  const selectProduct = (product: Product) => {
    if (isProductSoldOut(product)) {
      const raw = catalog.products.find((p) => p.id === product.id);
      if (raw && !isProductSoldOut(raw)) {
        toast.error(t('{0} habis di stok. Tambah stok di Kelola → Stok.', product.name)); // ADR-041: store does not sell out-of-stock items
        return;
      }
      setPanel('soldOut');
      return;
    }
    if (hasVariants(product) || groupsFor(product).length > 0) {
      setOptionProduct(product);
      return;
    }
    const sale = salePrice(product, undefined, mode, today);
    addOrAsk(product, undefined, [], sale.price, sale.promoFrom);
  };

  /** Measured and flexible-price products go through the entry sheet; everything else is added at once (ADR-011). */
  const addOrAsk = (product: Product, variant: ProductVariant | undefined, options: SelectedOption[], normalPrice: number, promoFrom?: number) => {
    stockView.warn(product, variant);
    const line = {
      productId: product.id,
      name: lineName(product, variant),
      unitCost: priceTarget(product, variant).costPrice,
      options,
      ...(variant ? { variantId: variant.id, variantName: variant.name } : {}),
      ...(promoFrom !== undefined ? { promoFrom } : {}),
    };
    if (needsEntry(product)) {
      setEntry({ ...line, unit: product.unit, isPriceEditable: product.isPriceEditable === true, normalPrice });
      return;
    }
    cart.addItem({ ...line, unitPrice: normalPrice });
  };

  const handleEditItem = (item: OrderItem) =>
    setEntry({
      productId: item.productId,
      name: item.nameSnapshot,
      unit: item.unit,
      isPriceEditable: item.listPrice !== undefined,
      unitCost: item.unitCost,
      options: item.options,
      ...(item.variantId ? { variantId: item.variantId, variantName: item.variantName } : {}),
      normalPrice: item.listPrice ?? item.unitPrice,
      ...(item.promoFrom !== undefined ? { promoFrom: item.promoFrom } : {}),
      editing: item,
    });

  const handleModeChange = (next: SalesMode) => {
    cart.setSalesMode(next.id);
    cart.repriceItems((item) => normalPriceFor(item, next));
  };

  const snapshot = () => {
    const { openOrderId, items, orderDiscount, customerId, label } = useCartStore.getState();
    return { openOrderId, items, orderDiscount, customerId, label };
  };
  const ctx = { store, salesMode: mode, cashierId };

  const handlePay = async (payment: PaymentInput) => {
    setIsSubmitting(true);
    try {
      const order = await completeOrder(snapshot(), ctx, payment);
      cart.clear();
      setPanel('none');
      if (store.settings.shouldAutoShowReceipt) setReceiptOrder(order);
      else toast.success(t('Lunas • {0}', order.receiptNo));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSave = async (label: string) => {
    setIsSubmitting(true);
    try {
      const order = await saveOpenOrder({ ...snapshot(), label }, ctx);
      cart.clear();
      setPanel('none');
      toast.success(t('Pesanan "{0}" disimpan', order.label));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const itemCount = cart.items.reduce((sum, item) => sum + item.qty, 0);
  const openSub = (next: 'discount' | 'customer') => {
    setIsFromCart(panel === 'cart');
    setPanel(next);
  };
  const closeSub = () => setPanel(isFromCart ? 'cart' : 'none');
  const openDiscount = (target: DiscountTarget) => {
    discountSheets.open(target);
    openSub('discount');
  };
  const openPay = () => gate.guard(() => setPanel('payment'));
  const openSave = () => gate.guard(() => setPanel('save'));

  const cartPanel = (
    <CartPanel
      totals={totals}
      modeName={mode.name}
      customerName={customerName}
      onEditItem={handleEditItem}
      onOpenCustomer={() => openSub('customer')}
      onOpenDiscount={() => openDiscount({ kind: 'order' })}
      onDiscountItem={(item) => openDiscount({ kind: 'item', itemId: item.id })}
      onSave={openSave}
      onPay={openPay}
    />
  );

  return (
    <div className="flex min-h-0 flex-1">
      <section aria-label={t('Produk')} className="flex min-w-0 flex-1 flex-col">
        {gate.banner}
        <div className="flex flex-col gap-3 border-b border-line bg-surface px-3 pt-3 md:px-5 md:pt-4">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-3">
            <div className="flex min-w-0 flex-1 gap-2">
              <SearchInput value={search} onChange={setSearch} placeholder={t('Cari menu atau varian…')} label={t('Cari produk')} />
              <button type="button" aria-label={t('Tandai stok habis')} title={t('Tandai stok habis')} onClick={() => setPanel('soldOut')} className={`${btnIcon} relative border-danger-200! bg-danger-50! text-danger-700! hover:bg-danger-200/50!`}>
                <PackageX aria-hidden size={20} />
                {soldOutCount > 0 && (
                  <span className="num absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-md bg-danger-600 px-1 text-caption font-semibold text-white ring-2 ring-surface">
                    {soldOutCount}
                  </span>
                )}
              </button>
            </div>
            <div className="scroll-x -mx-3 min-w-0 px-3 md:mx-0 md:max-w-[55%] md:px-0">
              <SegmentedControl
                label={t('Mode penjualan')}
                options={activeModes.map((m) => ({ value: m.id, label: m.name }))}
                value={mode.id}
                onChange={(id) => {
                  const next = activeModes.find((m) => m.id === id);
                  if (next) handleModeChange(next);
                }}
              />
            </div>
          </div>
          <Tabs
            label={t('Kategori')}
            value={categoryId}
            onChange={setCategoryId}
            items={[{ value: ALL_CATEGORIES, label: t('Semua') }, ...catalog.categories.map((c) => ({ value: c.id, label: c.name }))]}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 pb-24 md:p-5">
          <ProductGrid products={visibleProducts} salesMode={mode} today={today} qtyByProduct={qtyByProduct} matchedVariants={matches} stockNotes={stockView.notes} onSelect={handleSelectProduct} isMenuEmpty={sellableProducts.length === 0} />
        </div>
      </section>

      <aside aria-label={t('Keranjang')} className="hidden w-[38%] min-w-[340px] max-w-[420px] border-l border-line md:flex md:flex-col">
        {cartPanel}
      </aside>

      <CartBar itemCount={itemCount} total={totals.grandTotal} onOpen={() => setPanel('cart')} />

      <Sheet title={cart.openOrderId ? cart.label : t('Pesanan baru')} isOpen={panel === 'cart'} onClose={() => setPanel('none')} isFlush>
        <CartPanel
          totals={totals}
          modeName={mode.name}
          hasTitle={false}
          onEditItem={handleEditItem}
          customerName={customerName}
          onOpenCustomer={() => openSub('customer')}
          onOpenDiscount={() => openDiscount({ kind: 'order' })}
      onDiscountItem={(item) => openDiscount({ kind: 'item', itemId: item.id })}
          onSave={openSave}
          onPay={openPay}
        />
      </Sheet>

      {entry && (
        <SaleEntrySheet
          name={entry.name}
          unit={entry.unit}
          isPriceEditable={entry.isPriceEditable}
          normalPrice={entry.normalPrice}
          initial={entry.editing ? { qty: entry.editing.qty, unitPrice: entry.editing.unitPrice } : undefined}
          onClose={() => setEntry(null)}
          onConfirm={({ qty, unitPrice }) => {
            if (entry.editing) cart.updateItem(entry.editing.id, { qty, unitPrice });
            else {
              cart.addItem({
                productId: entry.productId,
                name: entry.name,
                unitPrice,
                unitCost: entry.unitCost,
                options: entry.options,
                ...(entry.variantId ? { variantId: entry.variantId, variantName: entry.variantName } : {}),
                qty,
                unit: entry.unit,
                listPrice: entry.isPriceEditable ? entry.normalPrice : undefined,
                ...(entry.promoFrom !== undefined && unitPrice === entry.normalPrice ? { promoFrom: entry.promoFrom } : {}),
              });
            }
            setEntry(null);
          }}
        />
      )}
      {optionProduct && (
        <OptionSheet
          product={optionProduct}
          groups={groupsFor(optionProduct)}
          mode={mode}
          today={today}
          onClose={() => setOptionProduct(null)}
          onConfirm={({ variant, options, unitPrice, promoFrom }) => {
            setOptionProduct(null);
            addOrAsk(optionProduct, variant, options, unitPrice, promoFrom);
          }}
        />
      )}
      {panel === 'discount' && discountSheets.sheet}
      {panel === 'customer' && (
        <CustomerPicker
          storeId={store.id}
          selectedId={customerName ? cart.customerId : null}
          onSelect={(picked) => {
            cart.setCustomer(picked?.id ?? null);
            closeSub();
          }}
          onClose={closeSub}
        />
      )}
      {panel === 'payment' && (
        <PaymentSheet
          total={totals.grandTotal}
          methods={catalog.paymentMethods}
          storeName={store.name}
          isSubmitting={isSubmitting}
          onConfirm={(payment) => void handlePay(payment)}
          onClose={() => setPanel('none')}
        />
      )}
      {panel === 'soldOut' && <StockPriceSheet products={sellableProducts} salesModes={activeModes} today={today} onClose={() => setPanel('none')} />}
      {panel === 'save' && (
        <SaveOrderSheet initialLabel={cart.label} isSubmitting={isSubmitting} onSave={(label) => void handleSave(label)} onClose={() => setPanel('none')} />
      )}
      {gate.sheet}
      {receiptOrder && (
        <ReceiptSheet order={receiptOrder} store={store} cashierName={cashierName} onClose={() => setReceiptOrder(null)} />
      )}
    </div>
  );
}
