export type Role = 'ADMIN' | 'EMPLEADO' | 'CLIENTE' | 'CONTADOR';
export type TenantSubscriptionStatus = 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED';
export type ProductType = 'SIMPLE' | 'COMPUESTO';
export type SaleUnit = 'UNIT' | 'KG';
export type ReceiptType = 'TICKET' | 'FACTURA';
export type BusinessLocationType = 'BRANCH' | 'WAREHOUSE' | 'STORE';
export type DeliveryMethod = 'PICKUP' | 'LOCAL_DELIVERY' | 'TRANSPORT';
export type DeliveryStatus = 'NONE' | 'PENDING' | 'PREPARING' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED';
export type PaymentMethod =
  | 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA' | 'QR' | 'DEBITO' | 'CREDITO'
  | 'QR_NACION' | 'QR_MERCADOPAGO' | 'TARJETA_DEBITO' | 'TARJETA_CREDITO' | 'CUENTA_CORRIENTE';
export type SaleStatus = 'COMPLETED' | 'PENDING' | 'CANCELLED';
export type DiscountType = 'PERCENTAGE' | 'FIXED';
export type ClientCategory = 'Price' | 'Cliente' | 'Mayorista';
export type DocumentType = 'DNI' | 'CUIT';
export type ClientIvaCondition =
  | 'IVA RESPONSABLE INSCRIPTO'
  | 'RESPONSABLE MONOTRIBUTO'
  | 'CONSUMIDOR FINAL'
  | 'IVA SUJETO EXENTO'
  | 'IVA NO RESPONSABLE';
export type MovementType = 'TRANSFER' | 'INGRESS' | 'ADJUSTMENT' | 'SALE' | 'SALE_CANCEL';
export type AccountMovementType = 'DEBT' | 'PAYMENT' | 'ADJUSTMENT_POSITIVE' | 'ADJUSTMENT_NEGATIVE' | 'CREDIT_NOTE';

export type SupplierAccountMovementType = 'COMPRA' | 'PAGO' | 'AJUSTE_POSITIVO' | 'AJUSTE_NEGATIVO';
export type CashSessionStatus = 'OPEN' | 'CLOSED';
export type CashMovementType = 'OPENING' | 'SALE_CASH' | 'PAYMENT_RECEIVED' | 'EXPENSE' | 'WITHDRAWAL' | 'DEPOSIT' | 'ADJUSTMENT';
export type PromotionType = 'PRODUCT_DISCOUNT' | 'CATEGORY_DISCOUNT' | 'CART_DISCOUNT';
export type PurchaseOrderStatus = 'DRAFT' | 'SENT' | 'PARTIAL' | 'RECEIVED' | 'CANCELLED';
export type GoalMetric = 'REVENUE' | 'GROSS_PROFIT' | 'UNITS_SOLD' | 'SALES_COUNT';
export type StockCountStatus = 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type NotificationType = 'LOW_STOCK' | 'DEBT_ALERT' | 'GOAL_REACHED' | 'PROMOTION_EXPIRING' | 'CASH_SESSION_OPEN' | 'SYSTEM' | 'ONBOARDING_PENDING' | 'PRINTER_NOT_CONFIGURED' | 'STOCK_FALLBACK' | 'ORDER_NEW' | 'ORDER_PAID' | 'ORDER_TRANSFER_PROOF';

export interface QuickAccessFolder {
  id: string;
  name: string;
  color: string;
  items: string[];
}

export interface QuickAccessConfig {
  pinned: string[];
  folders: QuickAccessFolder[];
  loose: string[];
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  isActive?: boolean;
  tenantId?: string | null;
  tenantSlug?: string | null;
  tenantName?: string | null;
  client?: Client | null;
  createdAt?: string;
  updatedAt?: string;
  lastLoginAt?: string | null;
  quickAccessConfig?: QuickAccessConfig | null;
  defaultBusinessLocationId?: string | null;
  defaultBusinessLocation?: { id: string; name: string } | null;
  restrictToDefaultLocation?: boolean;
  // Contador con cuenta en otro negocio y acceso a este (GET /users): aca
  // solo se activa/desactiva o se quita su acceso.
  external?: boolean;
}

// Negocio al que puede entrar la cuenta (GET /auth/tenants) -- un contador
// puede tener varios (ver backend services/tenantAccess.service.ts).
export interface TenantOption {
  tenantId: string;
  slug: string;
  name: string;
  role: Role;
  isHome: boolean;
}

export interface ProductCategory {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  isActive: boolean;
  _count?: { products: number };
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductComponent {
  id?: string;
  compositeId?: string;
  componentId: string;
  quantity?: number | null;
  quantityKg?: number | null;
  component?: Product;
}

export interface VariantOption {
  name: string;
  values: string[];
}

export interface ProductStock {
  id: string;
  productId: string;
  businessLocationId: string;
  businessLocation?: BusinessLocation;
  quantity: number;
  quantityKg: number;
  minQuantity?: number | null;
  minQuantityKg?: number | null;
}

export interface Product {
  id: string;
  name: string;
  description?: string | null;
  sku?: string | null;
  type: ProductType;
  categoryId?: string | null;
  category?: ProductCategory | string | null;
  supplierId?: string | null;
  supplier?: Supplier | null;
  price: number;
  clientPrice: number;
  wholesalePrice: number;
  purchasePrice?: number | null;
  ivaRate?: number;
  pricePerKg?: number | null;
  clientPricePerKg?: number | null;
  wholesalePricePerKg?: number | null;
  stock?: ProductStock[];
  saleUnit: SaleUnit;
  imageUrl?: string | null;
  imageId?: string | null;
  isService?: boolean;
  unlimitedStock?: boolean;
  isActive?: boolean;
  components?: ProductComponent[];
  usedIn?: ProductComponent[];
  // Variantes (talle, color, sabor...): el padre (hasVariants) agrupa y no
  // se vende; cada variante es un Product con parentId, su SKU, precio,
  // costo, foto y stock.
  parentId?: string | null;
  hasVariants?: boolean;
  variantOptions?: VariantOption[] | null;
  variantAttributes?: Record<string, string> | null;
  variantLabel?: string | null;
  customPrice?: boolean;
  customCost?: boolean;
  variants?: Product[];
  parent?: Pick<Product, 'id' | 'name' | 'sku' | 'imageUrl' | 'variantOptions' | 'hasVariants'> | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface BusinessLocation {
  id: string;
  name: string;
  type: BusinessLocationType;
  addressStreet?: string | null;
  addressNumber?: string | null;
  addressCity?: string | null;
  addressProvince?: string | null;
  addressPostalCode?: string | null;
  addressNotes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  isDefault: boolean;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Client {
  id: string;
  nombre: string;
  apellido?: string | null;
  dni?: string | null;
  documentType?: DocumentType;
  ivaCondition?: ClientIvaCondition | string | null;
  telefono?: string | null;
  gmail?: string | null;
  addressStreet?: string | null;
  addressNumber?: string | null;
  addressFloor?: string | null;
  addressApartment?: string | null;
  addressCity?: string | null;
  addressProvince?: string | null;
  addressPostalCode?: string | null;
  addressNotes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  category: ClientCategory;
  userId?: string | null;
  user?: User | null;
  currentBalance: number;
  creditLimit?: number | null;
  isAccountEnabled?: boolean;
  loyaltyAccount?: { points: number; transactions?: LoyaltyTransaction[] } | null;
  priceListId?: string | null;
  priceList?: PriceList | null;
  createdAt?: string;
  updatedAt?: string;
  _count?: { sales?: number; accountMovements?: number };
}

export interface PriceList {
  id: string;
  name: string;
  description?: string | null;
  isDefault: boolean;
  isActive: boolean;
  items?: PriceListItem[];
  _count?: { items?: number; clients?: number };
  createdAt?: string;
  updatedAt?: string;
}

export interface PriceListItem {
  id: string;
  priceListId: string;
  productId: string;
  product?: Product;
  price: number;
  pricePerKg?: number | null;
}

export interface SaleDiscount {
  id?: string;
  label?: string | null;
  type: DiscountType;
  value: number;
  applied: boolean;
  order?: number;
}

export interface LoyaltyTransaction {
  id: string;
  loyaltyAccountId: string;
  type: 'EARN' | 'REDEEM' | 'EXPIRE' | 'ADJUSTMENT';
  points: number;
  reference?: string | null;
  description?: string | null;
  createdAt: string;
}

export interface SaleItem {
  id: string;
  saleId?: string;
  productId: string;
  product?: Product;
  quantity: number;
  quantityKg?: number | null;
  price: number;
  subtotal?: number;
  ivaRate?: number | null;
  purchasePriceSnapshot?: number | null;
  profit?: number | null;
  productNameSnapshot?: string | null;
  productSkuSnapshot?: string | null;
  boxContents?: { id: string; productId: string; product?: Product; quantity?: number | null; quantityKg?: number | null }[];
}

export interface SalePayment {
  id?: string;
  method: PaymentMethod;
  amount: number;
  reference?: string | null;
  notes?: string | null;
  createdAt?: string;
}

export interface Sale {
  id: string;
  subtotal: number;
  total: number;
  businessLocationId?: string | null;
  businessLocation?: BusinessLocation | null;
  stockLocationId?: string | null;
  stockLocationRef?: BusinessLocation | null;
  deliveryMethod?: DeliveryMethod;
  deliveryStatus?: DeliveryStatus;
  deliveryAddressSnapshot?: string | null;
  deliveryDistanceKm?: number | null;
  deliveryPricePerKm?: number | null;
  deliveryCost?: number | null;
  grossProfit?: number | null;
  receiptType: ReceiptType;
  paymentMethod: PaymentMethod;
  status: SaleStatus;
  discountType?: DiscountType | null;
  discountValue?: number | null;
  priceListId?: string | null;
  priceList?: PriceList | null;
  discountsAccumulate?: boolean;
  discounts?: SaleDiscount[];
  promotionId?: string | null;
  promotionDiscount?: number | null;
  isAccountSale?: boolean;
  accountDebtAmount?: number;
  items: SaleItem[];
  payments?: SalePayment[];
  clientId?: string | null;
  client?: Client | null;
  userId?: string | null;
  user?: User | null;
  createdAt: string;
  quotationExpiresAt?: string | null;
  quotationExpiredAt?: string | null;
  quotationPdfUrl?: string | null;
  invoiceAfip?: {
    id?: string;
    cae?: string;
    pdfUrl?: string | null;
    creditNotes?: { resultado: string; cae?: string | null }[];
  };
  pdfUrl?: string | null;
}

export interface CartItem {
  product: Product;
  quantity: number;
  quantityKg?: number;
  manualPrice?: number;
  // manualPrice vino de la lista de precios elegida (no lo tipeo el
  // usuario): se recalcula si cambia la lista o el cliente.
  fromPriceList?: boolean;
  priceType: 'price' | 'wholesalePrice';
}

export interface StockMovement {
  id: string;
  productId: string;
  product?: Product;
  user?: User;
  type: MovementType;
  fromLocationId?: string | null;
  toLocationId?: string | null;
  fromLocation?: { id: string; name: string } | null;
  toLocation?: { id: string; name: string } | null;
  quantity?: number | null;
  quantityKg?: number | null;
  reason?: string | null;
  reference?: string | null;
  createdAt: string;
}

export interface Alert {
  id: string;
  productId: string;
  product?: Product;
  message?: string;
  resolved?: boolean;
  createdAt: string;
  productName?: string;
}

export interface FinanceEntry {
  id: string;
  type: 'INGRESO' | 'EGRESO';
  amount: number;
  description?: string | null;
  category: string;
  // Opcional: cuenta del plan de cuentas configurable por tenant (ver
  // FinanceAccount). category se mantiene siempre, esto es aditivo.
  financeAccountId?: string | null;
  financeAccount?: FinanceAccount | null;
  paymentMethod?: PaymentMethod | null;
  date: string;
  createdAt: string;
}

/** Plan de cuentas configurable por tenant (aditivo a CategoryFinance). */
export interface FinanceAccount {
  id: string;
  tenantId?: string | null;
  name: string;
  type: 'INGRESO' | 'EGRESO';
  isSystem: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AccountMovement {
  id: string;
  clientId: string;
  client?: Client;
  saleId?: string | null;
  sale?: Sale | null;
  userId?: string | null;
  user?: User | null;
  type: AccountMovementType;
  amount: number;
  previousBalance: number;
  newBalance: number;
  paymentMethod?: PaymentMethod | null;
  reference?: string | null;
  description?: string | null;
  date: string;
  createdAt: string;
}

export interface Purchase {
  id: string;
  supplierId?: string | null;
  supplier?: Supplier | null;
  purchaseOrderId?: string | null;
  date: string;
  totalAmount: number;
  invoiceNumber?: string | null;
  description?: string | null;
  businessLocationId?: string | null;
  businessLocation?: BusinessLocation | null;
  items?: PurchaseItem[];
  createdAt: string;
  updatedAt: string;
  // Datos fiscales del comprobante recibido, para el Libro IVA Digital.
  providerCuit?: string | null;
  // A nombre de que dueno (ArcaConfig) quedo esta compra -- solo se usa con
  // multi-facturacion habilitada, ver backend Purchase.arcaConfigId.
  arcaConfigId?: string | null;
  invoiceType?: number | null;
  invoicePointOfSale?: number | null;
  nonTaxedAmount?: number;
  exemptAmount?: number;
  ivaPerceptionAmount?: number;
  nationalTaxPerceptionAmount?: number;
  iibbPerceptionAmount?: number;
  municipalPerceptionAmount?: number;
  internalTaxAmount?: number;
}

export interface PurchaseItem {
  id: string;
  purchaseId: string;
  productId: string;
  product?: Product;
  quantity: number;
  quantityKg?: number | null;
  unitCost: number;
  subtotal: number;
  ivaRate?: number;
}

export interface Supplier {
  id: string;
  name: string;
  cuit?: string | null;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
  isActive: boolean;
  currentBalance: number;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierAccountMovement {
  id: string;
  supplierId: string;
  supplier?: Supplier;
  purchaseId?: string | null;
  purchase?: Purchase | null;
  userId?: string | null;
  user?: User | null;
  type: SupplierAccountMovementType;
  amount: number;
  previousBalance: number;
  newBalance: number;
  paymentMethod?: PaymentMethod | null;
  reference?: string | null;
  description?: string | null;
  date: string;
  createdAt: string;
}

export interface CashSession {
  id: string;
  tenantId?: string | null;
  userId: string;
  user?: User;
  businessLocationId?: string | null;
  businessLocation?: BusinessLocation | null;
  status: CashSessionStatus;
  openingBalance: number;
  expectedBalance?: number;
  actualBalance?: number | null;
  difference?: number | null;
  openedAt: string;
  closedAt?: string | null;
  notes?: string | null;
  closeNotes?: string | null;
  movements?: CashMovement[];
}

export interface CashMovement {
  id: string;
  cashSessionId: string;
  type: CashMovementType;
  amount: number;
  description?: string | null;
  reference?: string | null;
  createdAt: string;
}

export interface Promotion {
  id: string;
  name: string;
  description?: string | null;
  type: PromotionType;
  discountType: DiscountType;
  discountValue: number;
  minAmount?: number | null;
  productIds?: string[];
  categoryIds?: string[];
  startsAt?: string | null;
  endsAt?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseOrder {
  id: string;
  supplierId?: string | null;
  supplier?: Supplier | null;
  status: PurchaseOrderStatus;
  notes?: string | null;
  expectedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  items?: PurchaseOrderItem[];
}

export interface PurchaseOrderItem {
  id: string;
  purchaseOrderId: string;
  productId: string;
  product?: Product;
  quantity: number;
  unitCost?: number | null;
}

export type ReturnItemDirection = 'RETURNED' | 'EXCHANGE_OUT';

export interface ReturnItem {
  id: string;
  returnId: string;
  productId: string;
  product?: { name: string; sku?: string | null } | null;
  saleItemId?: string | null;
  direction: ReturnItemDirection;
  quantity: number;
  quantityKg?: number | null;
  unitPrice: number;
  subtotal: number;
}

export interface Return {
  id: string;
  saleId: string;
  sale?: Sale | null;
  clientId?: string | null;
  client?: { nombre: string; apellido: string } | null;
  userId?: string | null;
  user?: { name: string } | null;
  /** Valor de lo devuelto (suma de items direction RETURNED). */
  total: number;
  reason?: string | null;
  refundMethod?: PaymentMethod | null;
  refundAmount?: number | null;
  creditAmount?: number | null;
  chargeAmount?: number | null;
  chargeMethod?: PaymentMethod | null;
  items?: ReturnItem[];
  createdAt: string;
}

export type ReturnSettlementType = 'REFUND' | 'CREDIT' | 'DEBT';

export type RepairOrderStatus =
  | 'RECEIVED' | 'BUDGETED' | 'APPROVED' | 'REJECTED' | 'IN_PROGRESS' | 'READY' | 'DELIVERED' | 'CANCELLED';
export type RepairOrderItemType = 'PART' | 'LABOR';

export interface RepairOrderItem {
  id: string;
  repairOrderId?: string;
  type: RepairOrderItemType;
  productId?: string | null;
  product?: { id: string; name: string; sku?: string | null } | null;
  description: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  ivaRate: number;
  createdAt?: string;
}

export interface RepairOrder {
  id: string;
  clientId?: string | null;
  client?: Client | null;
  userId?: string | null;
  user?: { id: string; name: string } | null;
  businessLocationId?: string | null;
  businessLocation?: { id: string; name: string } | null;
  deviceType: string;
  deviceBrand?: string | null;
  deviceModel?: string | null;
  deviceSerial?: string | null;
  deviceAccessories?: string | null;
  deviceConditionNotes?: string | null;
  reportedIssue: string;
  diagnosis?: string | null;
  status: RepairOrderStatus;
  totalAmount: number;
  approvalToken?: string | null;
  approvalTokenExpiresAt?: string | null;
  budgetedAt?: string | null;
  approvedAt?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  estimatedDeliveryDate?: string | null;
  receivedAt?: string;
  deliveredAt?: string | null;
  saleId?: string | null;
  sale?: { id: string; total: number; status: SaleStatus; invoiceStatus?: string; receiptType: ReceiptType; createdAt: string } | null;
  notes?: string | null;
  items: RepairOrderItem[];
  createdAt: string;
  updatedAt?: string;
}

export type RoomStatus = 'LIBRE' | 'OCUPADA' | 'LIMPIEZA' | 'MANTENIMIENTO' | 'FUERA_DE_SERVICIO';
export type ReservationStatus = 'RESERVADA' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELADA' | 'NO_SHOW';

export interface RoomType {
  id: string;
  name: string;
  nightlyRate: number;
  capacity: number;
  description?: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Room {
  id: string;
  businessLocationId?: string | null;
  businessLocation?: { id: string; name: string } | null;
  roomTypeId: string;
  roomType: RoomType;
  number: string;
  floor?: string | null;
  status: RoomStatus;
  notes?: string | null;
  isActive: boolean;
  // Direccion propia (para una cabaña/unidad sin sucursal cargada).
  addressStreet?: string | null;
  addressCity?: string | null;
  addressProvince?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  imageUrl?: string | null;
  imageId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Reservation {
  id: string;
  businessLocationId?: string | null;
  roomId: string;
  room: Room;
  clientId?: string | null;
  client?: Client | null;
  userId?: string | null;
  user?: { id: string; name: string } | null;
  guestName: string;
  guestPhone?: string | null;
  checkInDate: string;
  checkOutDate: string;
  actualCheckInAt?: string | null;
  actualCheckOutAt?: string | null;
  nightlyRateSnapshot: number;
  totalAmount: number;
  status: ReservationStatus;
  notes?: string | null;
  saleId?: string | null;
  sale?: { id: string; total: number; status: SaleStatus; invoiceStatus?: string; receiptType: ReceiptType; createdAt: string } | null;
  createdAt: string;
  updatedAt?: string;
}

export interface NotificationPreference {
  type: NotificationType;
  group: string;
  label: string;
  description: string;
  inApp: boolean;
  push: boolean;
}

export interface Notification {
  id: string;
  userId?: string | null;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown> | null;
  isRead: boolean;
  createdAt: string;
}

export interface PlatformAdmin {
  id: string;
  email: string;
  name: string;
  isActive: boolean;
}

export interface TenantPaymentLog {
  id: string;
  tenantId: string;
  platformAdminId?: string | null;
  platformAdmin?: { id: string; name: string; email: string } | null;
  previousStatus: TenantSubscriptionStatus;
  newStatus: TenantSubscriptionStatus;
  note?: string | null;
  paidUntil?: string | null;
  createdAt: string;
}

// Pago del servicio por transferencia informado por el tenant desde
// /suscripcion, pendiente de que lo confirme el super-admin (ver backend
// billing.service.ts#reportTransfer / platformTenant.service.ts#reviewTransferReport).
export type TransferReportStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface TenantTransferReport {
  id: string;
  tenantId?: string;
  planId: string;
  amount: number;
  reference: string;
  payerName?: string | null;
  note?: string | null;
  status: TransferReportStatus;
  reviewNote?: string | null;
  reviewedAt?: string | null;
  platformAdmin?: { id: string; name: string } | null;
  createdAt: string;
}

// Con que puede pagar el servicio cada negocio, elegido desde
// /platform-admin (ver backend enum BillingPaymentMethod).
export type BillingPaymentMethod = 'ANY' | 'MERCADOPAGO' | 'TRANSFER';

// Cuantos dias antes del vencimiento sale cada cartel de pago, editable
// desde /platform-admin/cobros (ver backend platformSettings.service.ts).
export interface BillingReminders {
  payWindowDays: number;
  urgentDays: number;
}

export interface TransferInfo {
  enabled: boolean;
  holder: string | null;
  cuit: string | null;
  bank: string | null;
  cbu: string | null;
  alias: string | null;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  subscriptionStatus: TenantSubscriptionStatus;
  planId: string;
  paidUntil?: string | null;
  suspendedAt?: string | null;
  trialEndsAt?: string | null;
  contactPhone?: string | null;
  mpPreapprovalId?: string | null;
  mpSubscriptionAmount?: number | null;
  billingPaymentMethod?: BillingPaymentMethod;
  // Precio mensual especial cargado a mano desde /platform-admin (ver
  // backend billing.service.ts#getMonthlyPrice). Null = precio normal.
  customMonthlyPrice?: number | null;
  notes?: string | null;
  createdAt: string;
  // Override de modulos por este tenant puntual, por encima del plan (ver
  // backend Tenant.featureOverrides / planFeature.service.ts). Modulos
  // verticales como "hoteleria" arrancan apagados en todos los planes y se
  // prenden desde aca, tenant por tenant.
  featureOverrides?: Partial<Record<PlanFeatureKey, boolean>> | null;
  // Flujo de cobro alternativo del POS (modal de metodo + monto recibido +
  // vuelto al confirmar), prendido por tenant puntual desde /platform-admin.
  // Default false -- ver backend Tenant.posCheckoutModalEnabled.
  posCheckoutModalEnabled?: boolean;
  // Multi-facturacion: hasta 4 ArcaConfig (duenos/CUIT) para este tenant,
  // prendido por tenant puntual desde /platform-admin. Default false -- ver
  // backend Tenant.multiInvoicingEnabled.
  multiInvoicingEnabled?: boolean;
  paymentLogs?: TenantPaymentLog[];
  transferReports?: TenantTransferReport[];
  pendingTransferCount?: number;
  users?: User[];
  // Uso real (ver platformTenant.service.ts): calculados server-side, no
  // son columnas de la tabla Tenant.
  lastLoginAt?: string | null;
  salesCount?: number;
  lastSaleAt?: string | null;
  totalRevenue?: number;
  productsCount?: number;
}

export type SalesLeadStatus = 'PENDIENTE' | 'VISITADO' | 'INTERESADO' | 'NO_INTERESADO' | 'CLIENTE';
export type SalesLeadContactRole = 'DUENO' | 'EMPLEADO';

// CRM chico de prospeccion en persona (platform-admin > CRM) - ver
// backend salesLead.service.ts. Nada de esto pertenece a un Tenant todavia.
export interface SalesLead {
  id: string;
  businessName: string;
  address?: string | null;
  contactName?: string | null;
  phone?: string | null;
  notes?: string | null;
  status: SalesLeadStatus;
  // Con quien se hablo - null = todavia no se cargo/no se sabe. Si es
  // EMPLEADO, el frontend resalta "preguntar por el dueño" (derivado de
  // esto, no es un campo aparte).
  contactRole?: SalesLeadContactRole | null;
  createdByAdmin?: { id: string; name: string } | null;
  // Tenant real creado a partir de este prospecto (ver "Crear cuenta demo"
  // en el CRM) - se completa junto con status='CLIENTE'.
  convertedTenantId?: string | null;
  createdAt: string;
  updatedAt: string;
}

// Debe matchear PlanFeatureKey en backend/src/config/billing.ts -- un modulo
// por item de navConfig.ts (salvo guia/ayuda, que no son "features" de
// negocio). Ver store/planFeatures.ts y components/AppLayout.tsx.
export type PlanFeatureKey =
  | 'dashboard' | 'pos' | 'ventas' | 'productos' | 'categorias' | 'clientes' | 'stock' | 'alertas'
  | 'caja' | 'servicios' | 'remitos' | 'facturacion' | 'devoluciones' | 'compras' | 'ordenesCompra' | 'proveedores'
  | 'conteoStock' | 'finanzas' | 'gastosRecurrentes' | 'tipoCambio' | 'cuentasCorrientes' | 'reportes'
  | 'objetivosVentas' | 'promociones' | 'fidelidad' | 'usuarios' | 'auditoria' | 'sucursales'
  | 'arca' | 'empresa' | 'printbox' | 'hoteleria' | 'gastronomia' | 'tiendaOnline';

export interface BillingPlan {
  id: string;
  name: string;
  priceArs: number;
  regularPriceArs: number;
  currency: string;
  tagline: string;
  highlighted: boolean;
  limits: { maxBusinessLocations: number | null; maxProducts: number | null; maxUsers: number | null };
  features: Record<PlanFeatureKey, boolean>;
}

export type PrintboxDeviceStatus = 'PENDING_PAIRING' | 'ACTIVE' | 'REVOKED';
export type PrintboxDeviceKind = 'ESP32' | 'DESKTOP_AGENT';

export interface PrintboxDevice {
  id: string;
  name: string;
  kind: PrintboxDeviceKind;
  status: PrintboxDeviceStatus;
  hardwareId?: string | null;
  printerIp?: string | null;
  remoteHost?: string | null;
  pairingCode?: string | null;
  pairingCodeExpiresAt?: string | null;
  lastSeenAt?: string | null;
  createdAt: string;
  updatedAt: string;
  board?: PrintboxBoard | null;
  firmwareVersion?: number | null;
}

export type PrintboxBoard = 'ESP32_S3' | 'ESP32_CLASSIC';

export interface PrintboxFirmware {
  id: string;
  board: PrintboxBoard;
  version: number;
  sha256: string;
  sizeBytes: number;
  fileUrl: string;
  notes?: string | null;
  createdAt: string;
}
