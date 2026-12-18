/**
 * Pikul domain types — single source of truth for client, local DB and sync.
 * Money is ALWAYS integer Rupiah (no decimals). IDs are client-generated UUIDv7.
 */

export type Id = string;
export type Rupiah = number;
/** ISO-8601 timestamp string (UTC). */
export type IsoDateTime = string;
/** Business date in store timezone, YYYY-MM-DD. */
export type BusinessDate = string;

export const ROLES = ['owner', 'cashier'] as const;
export type Role = (typeof ROLES)[number];

export const ORDER_STATUSES = ['open', 'paid', 'void', 'refunded', 'partial_refund', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_TYPES = ['cash', 'qris', 'transfer', 'ewallet', 'other'] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

export const REFERENCE_MODES = ['off', 'optional', 'required'] as const;
export type ReferenceMode = (typeof REFERENCE_MODES)[number];

export const PRICE_RULES = ['none', 'mode_price', 'markup'] as const;
export type PriceRule = (typeof PRICE_RULES)[number];

export const DISCOUNT_TYPES = ['percent', 'fixed'] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export const DISCOUNT_SCOPES = ['item', 'order'] as const;
export type DiscountScope = (typeof DISCOUNT_SCOPES)[number];

export const REFUND_KINDS = ['void', 'refund'] as const;
export type RefundKind = (typeof REFUND_KINDS)[number];

export const REFUND_REASONS = ['wrong_input', 'customer_cancel', 'out_of_stock', 'other'] as const;
export type RefundReason = (typeof REFUND_REASONS)[number];

export const PERMISSION_LEVELS = ['owner_only', 'cashier_with_pin', 'cashier'] as const;
export type PermissionLevel = (typeof PERMISSION_LEVELS)[number];

/** Fields every synced record carries. */
export interface SyncMeta {
  id: Id;
  storeId: Id;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  deletedAt?: IsoDateTime | null;
  /** Cash records only (orders, refunds, expenses, closings): the device whose drawer they belong to (ADR-026). */
  deviceId?: Id;
}

export interface Store {
  id: Id;
  /** Set on every save since v0.19 so device sync can pick the latest (ADR-025). */
  updatedAt?: IsoDateTime;
  name: string;
  address: string;
  phone: string;
  logoUrl?: string;
  timezone: 'Asia/Jakarta' | 'Asia/Makassar' | 'Asia/Jayapura';
  /** HH:mm — orders before this time count toward the previous business day. */
  dayCutoff: string;
  receiptHeader: string;
  receiptFooter: string;
  receiptPaperMm: 58 | 80;
  /** Start of every receipt number, e.g. "BKS" → BKS-20261123-A10001. Absent = "INV". */
  receiptPrefix?: string;
  taxPct: number;
  servicePct: number;
  isTaxInclusive: boolean;
  settings: StoreRules;
}

export interface StoreRules {
  voidPermission: PermissionLevel;
  refundPermission: PermissionLevel;
  refundWindowDays: number;
  cashierMaxDiscountPct: number;
  isReasonRequired: boolean;
  shouldAutoShowReceipt: boolean;
  /** Shows "Dijual per" (kg, ons, liter…) in the product form (ADR-011). Absent on older stores = off. */
  isWeightSaleEnabled?: boolean;
  /** Who may change menu prices from the cashier's "Stok & harga" sheet (ADR-036). Absent = owner PIN. */
  priceChangePermission?: PermissionLevel;
  /** Habis by stock can still be sold (ADR-041). Absent = on. */
  sellWhenOutOfStock?: boolean;
  /** Who may record stock in and opname (ADR-041). Absent = owner PIN. */
  stockPermission?: PermissionLevel;
}

/** What one unit of quantity means. `pcs` = pieces (whole numbers); the rest are measured (decimals). */
export type SaleUnit = 'pcs' | 'kg' | 'ons' | 'g' | 'l' | 'm';

export interface StoreMember extends SyncMeta {
  userId: Id | null;
  role: Role;
  displayName: string;
  /** `pbkdf2-sha256$<iterations>$<salt>$<hash>` (ADR-003); empty string = no PIN set. Never the PIN itself. */
  pinHash: string;
  /** Owner only: hash of the one-time recovery code shown when the PIN was set. */
  recoveryHash?: string;
}

export interface Category extends SyncMeta {
  name: string;
  sortOrder: number;
}

export interface Product extends SyncMeta {
  categoryId: Id | null;
  name: string;
  basePrice: Rupiah;
  /** Sold by weight or measure; prices and cost are per this unit. Absent = pieces (ADR-011). */
  unit?: SaleUnit;
  /** "Harga bisa diubah saat jual": the seller may type the price at the cashier (ADR-011). */
  isPriceEditable?: boolean;
  /** "Harga modal": optional cost of one unit, copied onto each sold item (ADR-007). */
  costPrice?: Rupiah;
  photoUrl?: string;
  sku?: string;
  isActive: boolean;
  /** "Habis": shown but not sellable at the cashier until switched back (ADR-006). */
  isSoldOut?: boolean;
  sortOrder: number;
  /** Add-on groups (ADR-012: stored as "variant groups"; the interface calls them add-ons). */
  variantGroupIds: Id[];
  /** salesModeId -> price override (e.g. Takeaway cup cost). */
  modePrices: Record<Id, Rupiah>;
  /** Real variants (Kopi → Latte, Americano…), each with its own full price. Absent/empty = no variants (ADR-012). */
  variants?: ProductVariant[];
  /** "Harga promo" (ADR-035): a lower price for a period. Absent = no promo. */
  promo?: ProductPromo;
  /** Stock used by one unit sold (ADR-041). A product that counts itself = its own stock item × 1. Absent = not tracked. */
  recipe?: RecipeLine[];
}

/** One stock item used per unit sold, in the item's base unit (g, ml or pcs) (ADR-041). */
export interface RecipeLine {
  stockItemId: Id;
  qty: number;
}

/** A promo price on a product (ADR-035). Dates are business dates in the store's time zone, both inclusive. */
export interface ProductPromo {
  price?: Rupiah; // products without variants, default mode
  variantPrices?: Record<Id, Rupiah>; // variantId -> promo price; no entry = no promo for that variant
  startsOn?: BusinessDate; // absent = already running
  endsOn?: BusinessDate; // absent = until switched off
}

/** One variant of a product, sold as its own item: "Kopi – Latte" (ADR-012). */
export interface ProductVariant {
  id: Id;
  name: string;
  /** Full price for the default (Dine In) mode. */
  price: Rupiah;
  /** salesModeId -> price for "per product" modes such as Takeaway. */
  modePrices?: Record<Id, Rupiah>;
  costPrice?: Rupiah;
  isSoldOut?: boolean;
  sortOrder: number;
  /** Replaces the product's recipe for this variant (ADR-041). */
  recipe?: RecipeLine[];
}

/** Option of an add-on group (ADR-012: the type keeps its historical name). */
export interface VariantOption {
  id: Id;
  name: string;
  priceDelta: Rupiah;
  sortOrder: number;
  /** Added to the item's recipe when this add-on is chosen (ADR-041). */
  recipe?: RecipeLine[];
}

/** An add-on group: Es, Gula, Ukuran… (ADR-012: the type keeps its historical name). */
export interface VariantGroup extends SyncMeta {
  name: string;
  isRequired: boolean;
  selectType: 'single' | 'multi';
  min: number;
  max: number;
  options: VariantOption[];
}

export interface SalesMode extends SyncMeta {
  name: string;
  isDefault: boolean;
  isActive: boolean;
  priceRule: PriceRule;
  markupPct: number;
  sortOrder: number;
}

export interface PaymentMethod extends SyncMeta {
  name: string;
  type: PaymentType;
  referenceMode: ReferenceMode;
  referenceLabel: string;
  qrisImageUrl?: string;
  isActive: boolean;
  sortOrder: number;
}

export interface Discount extends SyncMeta {
  name: string;
  scope: DiscountScope;
  type: DiscountType;
  value: number;
  isActive: boolean;
}

export interface Customer extends SyncMeta {
  name: string;
  phone?: string;
  /** For sending receipts by email (ADR-028); lower case. */
  email?: string;
  note?: string;
}

/** Discount applied to a line or order — snapshot, not a reference. */
export interface AppliedDiscount {
  discountId: Id | null;
  name: string;
  type: DiscountType;
  value: number;
  /** Owner who approved a discount above the cashier limit (ADR-004). */
  approvedById?: Id | null;
}

export interface SelectedOption {
  groupId: Id;
  optionId: Id;
  name: string;
  priceDelta: Rupiah;
}

export interface OrderItem {
  id: Id;
  productId: Id;
  nameSnapshot: string;
  unitPrice: Rupiah;
  /** Cost of one unit when it was added to the cart; absent when the product had no cost price (ADR-007). */
  unitCost?: Rupiah;
  /** Normal unit price when sold, kept only for flexible-price products; differs from `unitPrice` when the seller changed it (ADR-011). */
  listPrice?: Rupiah;
  /** Normal unit price (add-ons included) when the item was sold at a promo price; `unitPrice` is the promo price (ADR-035). */
  promoFrom?: Rupiah;
  /** Set when a product variant was sold; `nameSnapshot` is then "Product – Variant" (ADR-012). */
  variantId?: Id;
  variantName?: string;
  /** Absent = pieces. For a measured unit, `qty` is a decimal weight/length/volume (ADR-011). */
  unit?: SaleUnit;
  qty: number;
  options: SelectedOption[];
  discount: AppliedDiscount | null;
  note: string;
}

export interface OrderPayment {
  id: Id;
  paymentMethodId: Id;
  methodNameSnapshot: string;
  methodType: PaymentType;
  amount: Rupiah;
  reference?: string;
  cashReceived?: Rupiah;
  change?: Rupiah;
}

export interface OrderTotals {
  subtotal: Rupiah;
  itemDiscountTotal: Rupiah;
  orderDiscountTotal: Rupiah;
  serviceTotal: Rupiah;
  taxTotal: Rupiah;
  grandTotal: Rupiah;
}

export interface Order extends SyncMeta {
  receiptNo: string;
  status: OrderStatus;
  salesModeId: Id;
  salesModeNameSnapshot: string;
  customerId: Id | null;
  /** Customer's name when the order was saved (ADR-005); null when no customer. */
  customerNameSnapshot?: string | null;
  /** Open-order label: table number or free text ("Mas jaket merah"). */
  label: string;
  items: OrderItem[];
  orderDiscount: AppliedDiscount | null;
  payments: OrderPayment[];
  totals: OrderTotals;
  cashierId: Id;
  businessDate: BusinessDate;
  openedAt: IsoDateTime;
  paidAt: IsoDateTime | null;
}

export interface RefundItem {
  orderItemId: Id;
  qty: number;
  amount: Rupiah;
}

export interface Refund extends SyncMeta {
  orderId: Id;
  /** Business day the refund happened (store tz + cut-off) — refunds count on this day (ADR-002). */
  businessDate: BusinessDate;
  kind: RefundKind;
  amount: Rupiah;
  items: RefundItem[];
  reasonCode: RefundReason;
  reasonNote: string;
  actorId: Id;
  approvedById: Id | null;
}

export interface AuditEvent extends SyncMeta {
  entity: string;
  entityId: Id;
  action: string;
  actorId: Id;
  payload: Record<string, unknown>;
}

export type ExpenseCategory = 'ingredients' | 'wages' | 'rent' | 'utilities' | 'transport' | 'supplies' | 'other';

/** Money that left the business (ADR-007). No edit: delete and record again. */
export interface Expense extends SyncMeta {
  businessDate: BusinessDate;
  category: ExpenseCategory;
  amount: Rupiah;
  note: string;
  /** Paid with cash from the drawer — reduces the expected cash at close of day. */
  isFromDrawer: boolean;
  actorId: Id;
}

export interface ClosingMethodTotal {
  name: string;
  type: PaymentType;
  amount: Rupiah;
}

/** "Tutup kasir": the drawer figures at closing time plus the counted cash. Immutable (ADR-007). */
export interface DayClosing extends SyncMeta {
  businessDate: BusinessDate;
  /** Shift of the day on this device, from 1 (ADR-027). Absent on closings made before shifts = 1. */
  shiftNo?: number;
  openingCash: Rupiah;
  cashSales: Rupiah;
  cashRefunds: Rupiah;
  drawerExpenses: Rupiah;
  expectedCash: Rupiah;
  countedCash: Rupiah;
  /** countedCash − expectedCash: negative = short, positive = over. */
  difference: Rupiah;
  netSales: Rupiah;
  transactions: number;
  expensesTotal: Rupiah;
  byMethod: ClosingMethodTotal[];
  openOrderCount: number;
  openOrderAmount: Rupiah;
  note: string;
  closedById: Id;
  closedAt: IsoDateTime;
}

/** Base unit a stock item is counted in (ADR-041); the display unit may be kg or l. */
export type StockUnit = 'g' | 'ml' | 'pcs';
export type StockDisplayUnit = 'g' | 'kg' | 'ml' | 'l' | 'pcs';

/** "Bahan" or a product that counts itself (ADR-041). Definition only: quantity and cost come from the moves. */
export interface StockItem extends SyncMeta {
  name: string;
  kind: 'ingredient' | 'product';
  unit: StockUnit;
  displayUnit: StockDisplayUnit;
  /** "Menipis" at or below this, in base units. 0 = no warning. */
  minQty: number;
  productId?: Id;
  variantId?: Id;
  isActive: boolean;
}

export const STOCK_MOVE_KINDS = ['initial', 'in', 'sale', 'void', 'refund', 'opname'] as const;
export type StockMoveKind = (typeof STOCK_MOVE_KINDS)[number];

/** One change of stock. Append-only, never edited (ADR-041). */
export interface StockMove extends SyncMeta {
  stockItemId: Id;
  /** Base units, + in / − out. */
  qty: number;
  kind: StockMoveKind;
  /** Rupiah per base unit, on moves that bring stock in at a known cost. */
  unitCost?: number;
  /** Whole Rupiah: qty × cost at that moment. */
  value: Rupiah;
  refId?: Id;
  reason?: string;
  note: string;
  businessDate: BusinessDate;
  actorId: Id;
}

/** Device-only cache of a stock item's state, rebuilt from the moves (ADR-041). */
export interface StockLevel {
  stockItemId: Id;
  storeId: Id;
  onHand: number;
  avgCost: number;
  /** False until a move brought stock in: such items never show Habis. */
  isStocked: boolean;
}

/** Local outbox row waiting to be pushed to the server. */
export interface OutboxEntry {
  seq?: number;
  table: SyncTable;
  recordId: Id;
  op: 'upsert';
  queuedAt: IsoDateTime;
  attempts: number;
  lastError?: string;
}

export const SYNC_TABLES = [
  'categories',
  'products',
  'variantGroups',
  'salesModes',
  'paymentMethods',
  'discounts',
  'customers',
  'orders',
  'refunds',
  'auditEvents',
  'storeMembers',
  'expenses',
  'dayClosings',
  'stores',
  'stockItems',
  'stockMoves',
] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

export type { ReceiptEmailRow, ReceiptShareRow } from './receiptRows';

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

/** A campaign pop-up view, click or close waiting to be sent to Pikul (ADR-037). Device-only, never backed up. */
export interface CampaignEventRow {
  id: Id; // UUIDv7, so a resent batch never counts twice
  campaignId: string;
  surface: 'landing' | 'app' | 'register';
  kind: 'impression' | 'click' | 'dismiss';
  at: number;
}
