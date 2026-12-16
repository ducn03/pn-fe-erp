import { apiClient, ENDPOINTS, type QueryParams } from '$core/api';
import type {
  ImportBatch,
  ImportResult,
  InvoiceRow,
  ReconciliationResponse,
  ReconciliationSearchParams,
  SaveSkuMappingInput,
  SkuMapping,
  UpdateInvoiceInput,
  WithdrawalItem
} from './ecommerce.types';

function toQueryParams(search?: ReconciliationSearchParams): QueryParams {
  const params: QueryParams = {};
  if (!search) {
    return params;
  }
  if (search.channel) params.channel = search.channel;
  if (search.reconcileStatus && search.reconcileStatus !== 'ALL') {
    params.reconcileStatus = search.reconcileStatus;
  }
  if (search.onlyDiscrepancy) params.onlyDiscrepancy = true;
  if (search.fromDate) params.fromDate = search.fromDate;
  if (search.toDate) params.toDate = search.toDate;
  if (search.keyword) params.keyword = search.keyword;
  return params;
}

export async function importTikTokExcel(orderFile?: File | null, incomeFile?: File | null): Promise<ImportResult> {
  const formData = new FormData();
  if (orderFile) {
    formData.append('orderFile', orderFile);
  }
  if (incomeFile) {
    formData.append('incomeFile', incomeFile);
  }
  return await apiClient.postFormData<ImportResult>(ENDPOINTS.ECOMMERCE.IMPORT_TIKTOK, formData);
}

export async function getImportBatches(): Promise<ImportBatch[]> {
  const data = await apiClient.getData<ImportBatch[]>(ENDPOINTS.ECOMMERCE.IMPORTS);
  return data || [];
}

export async function getReconciliation(search?: ReconciliationSearchParams): Promise<ReconciliationResponse> {
  return await apiClient.getData<ReconciliationResponse>(
    ENDPOINTS.ECOMMERCE.RECONCILIATION,
    toQueryParams(search)
  );
}

export async function getInvoices(search?: ReconciliationSearchParams): Promise<InvoiceRow[]> {
  const data = await apiClient.getData<InvoiceRow[]>(
    ENDPOINTS.ECOMMERCE.INVOICES,
    toQueryParams(search)
  );
  return data || [];
}

export async function updateInvoice(orderRecordId: number, input: UpdateInvoiceInput): Promise<InvoiceRow> {
  return await apiClient.putData<InvoiceRow>(ENDPOINTS.ECOMMERCE.INVOICE_BY_ID(orderRecordId), input);
}

export async function bulkUpdateInvoiceTax(
  orderRecordIds: number[],
  taxBasis: string,
  vatRate: number | null
): Promise<number> {
  return await apiClient.patchData<number>(ENDPOINTS.ECOMMERCE.INVOICE_BULK_TAX, {
    orderRecordIds,
    taxBasis,
    vatRate
  });
}

export async function exportTikTokExcel(search?: ReconciliationSearchParams): Promise<void> {
  const { blob, filename } = await apiClient.downloadBlob(
    ENDPOINTS.ECOMMERCE.EXPORT_TIKTOK,
    toQueryParams(search)
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'PremierNuts_TikTok_DoiChieu_HoaDon.xlsx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function getSkuMappings(channel?: string): Promise<SkuMapping[]> {
  const data = await apiClient.getData<SkuMapping[]>(ENDPOINTS.ECOMMERCE.SKU_MAPPINGS, { channel });
  return data || [];
}

export async function createSkuMapping(input: SaveSkuMappingInput): Promise<SkuMapping> {
  return await apiClient.postData<SkuMapping>(ENDPOINTS.ECOMMERCE.SKU_MAPPINGS, input);
}

export async function updateSkuMapping(id: number, input: SaveSkuMappingInput): Promise<SkuMapping> {
  return await apiClient.putData<SkuMapping>(ENDPOINTS.ECOMMERCE.SKU_MAPPING_BY_ID(id), input);
}

export async function getWithdrawals(channel?: string): Promise<WithdrawalItem[]> {
  const data = await apiClient.getData<WithdrawalItem[]>(ENDPOINTS.ECOMMERCE.WITHDRAWALS, { channel });
  return data || [];
}
