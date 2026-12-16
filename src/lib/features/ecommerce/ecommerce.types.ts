export enum EcommerceChannel {
  TIKTOK_SHOP = 'TIKTOK_SHOP',
  SHOPEE = 'SHOPEE'
}

export enum ReconcileStatus {
  ALL = 'ALL',
  SETTLED = 'SETTLED',
  DELIVERED_NO_INCOME = 'DELIVERED_NO_INCOME',
  CANCELLED_REFUNDED = 'CANCELLED_REFUNDED',
  CANCELLED_NO_INCOME = 'CANCELLED_NO_INCOME',
  IN_TRANSIT = 'IN_TRANSIT'
}

export enum TaxBasis {
  VAT_INCLUDED = 'VAT_INCLUDED',
  VAT_EXCLUDED = 'VAT_EXCLUDED',
  NO_VAT = 'NO_VAT'
}

export interface ImportResult {
  channel: string;
  orderRowsProcessed: number;
  orderInserted: number;
  orderUpdated: number;
  incomeRowsProcessed: number;
  incomeMatched: number;
  withdrawalRowsProcessed: number;
  discrepancyOrders: number;
  message: string;
}

export interface ImportBatch {
  id: number;
  channel: string;
  fileType: string;
  fileName: string;
  periodFrom?: string;
  periodTo?: string;
  totalRows: number;
  insertedCount: number;
  updatedCount: number;
  discrepancyCount: number;
  summaryNote?: string;
  uploadedByName?: string;
  createdAt: string;
}

export interface ReconciliationSummary {
  totalOrders: number;
  deliveredOrders: number;
  settledOrders: number;
  pendingIncomeOrders: number;
  cancelledOrders: number;
  discrepancyOrders: number;
  deliveredQuantity: number;
  originalPriceTotal: number;
  sellerDiscountTotal: number;
  platformVoucherTotal: number;
  paymentDiscountTotal: number;
  afterDiscountTotal: number;
  buyerPaidTotal: number;
  netPlatformFeeTotal: number;
  settlementAmountTotal: number;
}

export interface ReconciliationRow {
  rowNo: number;
  orderRecordId: number;
  itemId?: number;
  orderId: string;
  firstLineOfOrder: boolean;
  orderItemCount: number;
  deliveredDate?: string;
  productName: string;
  sellerSku?: string;
  canonicalCode?: string;
  quantity: number;
  unit: string;
  originalPrice: number;
  sellerDiscount: number;
  platformVoucher: number;
  paymentDiscount: number;
  afterDiscountPrice: number;
  buyerPaid: number;
  shippingFeeBuyer: number;
  netPlatformFee?: number | null;
  settlementAmount?: number | null;
  priceDiff?: number | null;
  settlementDiff?: number | null;
  hasDiscrepancy: boolean;
  reconcileStatus: ReconcileStatus | string;
  sourceStatusLabel: string;
  sourceTraceLabel: string;
}

export interface ReconciliationResponse {
  summary: ReconciliationSummary;
  rows: ReconciliationRow[];
}

export interface ReconciliationSearchParams {
  channel?: string;
  reconcileStatus?: string;
  onlyDiscrepancy?: boolean;
  fromDate?: string;
  toDate?: string;
  keyword?: string;
}

export interface InvoiceRow {
  rowNo: number;
  orderRecordId: number;
  orderId: string;
  deliveredDate?: string;
  buyerInvoiceName?: string;
  buyerInvoiceAddress?: string;
  buyerTaxCode?: string;
  buyerVerified: boolean;
  productName: string;
  canonicalCode?: string;
  unit: string;
  quantity: number;
  referencePriceAfterSellerDiscount: number;
  buyerPaid: number;
  platformVoucher: number;
  taxBasis?: string;
  vatRate?: number | null;
  unitPriceBeforeVat?: number | null;
  amountBeforeVat?: number | null;
  vatAmount?: number | null;
  invoiceTotalAmount?: number | null;
  invoiceDate?: string;
  invoiceNumber?: string;
  invoiceNote?: string;
  pendingAction: string;
  reconcileStatus: string;
}

export interface UpdateInvoiceInput {
  buyerInvoiceName?: string;
  buyerInvoiceAddress?: string;
  buyerTaxCode?: string;
  buyerVerified?: boolean;
  taxBasis?: string;
  vatRate?: number | null;
  invoiceDate?: string | null;
  invoiceNumber?: string;
  invoiceNote?: string;
}

export interface SkuMapping {
  id: number;
  channel: string;
  sellerSku: string;
  canonicalCode: string;
  canonicalName: string;
  unit: string;
  defaultVatRate?: number | null;
  note?: string;
  status: string;
}

export interface SaveSkuMappingInput {
  channel?: string;
  sellerSku: string;
  canonicalCode?: string;
  canonicalName: string;
  unit?: string;
  defaultVatRate?: number | null;
  note?: string;
}

export interface WithdrawalItem {
  id: number;
  channel: string;
  txType: string;
  referenceId: string;
  requestedAt?: string;
  succeededAt?: string;
  amount: number;
  txStatus?: string;
  bankAccountMasked?: string;
}
