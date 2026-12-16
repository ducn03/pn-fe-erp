<script lang="ts">
  import { onMount } from 'svelte';
  import {
    Badge,
    Button,
    Card,
    Input,
    Modal,
    Select,
    StatCard,
    Table,
    Tabs,
    toast,
    BADGE_VARIANTS,
    BUTTON_SIZES,
    BUTTON_VARIANTS,
    CARD_ACCENTS,
    STAT_TRENDS,
    type SelectOption,
    type TabItem
  } from '$ui';
  import { PermissionCode, UI_CONSTANTS } from '$core/constants';
  import { authStore } from '$core/stores';
  import { DateHelper, getErrorMessage, StringHelper } from '$core/utils';
  import { AccessDenied } from '$features/auth';
  import { AppPageHeader } from '$features/navigation';
  import {
    bulkUpdateInvoiceTax,
    createSkuMapping,
    EcommerceChannel,
    exportTikTokExcel,
    formatDecimal,
    formatVatPercent,
    formatVnd,
    getImportBatches,
    getInvoices,
    getReconcileBadgeVariant,
    getReconciliation,
    getSkuMappings,
    getTaxBasisLabel,
    getWithdrawals,
    importTikTokExcel,
    ReconcileStatus,
    TaxBasis,
    updateInvoice,
    updateSkuMapping,
    type ImportBatch,
    type InvoiceRow,
    type ReconciliationResponse,
    type ReconciliationSearchParams,
    type SkuMapping,
    type WithdrawalItem
  } from '$features/ecommerce';

  const TAB_RECONCILE = 'reconcile';
  const TAB_INVOICES = 'invoices';
  const TAB_HISTORY = 'history';
  const TAB_SKU = 'sku';

  let canView = $derived(
    authStore.isAdmin ||
      authStore.hasPermission(PermissionCode.ECOMMERCE_VIEW) ||
      authStore.hasPermission(PermissionCode.FINANCE_VIEW)
  );

  let canManage = $derived(
    authStore.isAdmin ||
      authStore.hasPermission(PermissionCode.ECOMMERCE_MANAGE) ||
      authStore.hasPermission(PermissionCode.FINANCE_MANAGE)
  );

  let activeTab = $state(TAB_RECONCILE);
  let loading = $state(false);
  let exporting = $state(false);

  // Data
  let reconciliation = $state<ReconciliationResponse | null>(null);
  let invoices = $state<InvoiceRow[]>([]);
  let withdrawals = $state<WithdrawalItem[]>([]);
  let importBatches = $state<ImportBatch[]>([]);
  let skuMappings = $state<SkuMapping[]>([]);

  // Filters
  let filterStatus = $state<string>(ReconcileStatus.ALL);
  let filterOnlyDiscrepancy = $state(false);
  let filterFromDate = $state('');
  let filterToDate = $state('');
  let filterKeyword = $state('');

  // Bulk invoice selection
  let selectedInvoiceIds = $state<number[]>([]);
  let bulkTaxBasis = $state<string>(TaxBasis.VAT_INCLUDED);
  let bulkVatPercent = $state<string>('8');
  let applyingBulkTax = $state(false);

  // Import modal
  let importModalOpen = $state(false);
  let orderFile = $state<File | null>(null);
  let incomeFile = $state<File | null>(null);
  let importing = $state(false);

  // Invoice edit modal
  let editInvoiceModalOpen = $state(false);
  let editingInvoice = $state<InvoiceRow | null>(null);
  let savingInvoice = $state(false);
  let invBuyerName = $state('');
  let invBuyerAddress = $state('');
  let invBuyerTaxCode = $state('');
  let invBuyerVerified = $state(false);
  let invTaxBasis = $state<string>(TaxBasis.VAT_INCLUDED);
  let invVatPercent = $state('8');
  let invDate = $state('');
  let invNumber = $state('');
  let invNote = $state('');

  // SKU modal
  let skuModalOpen = $state(false);
  let editingSkuId = $state<number | null>(null);
  let savingSku = $state(false);
  let skuSellerCode = $state('');
  let skuCanonicalCode = $state('');
  let skuCanonicalName = $state('');
  let skuUnit = $state('Gói');
  let skuDefaultVat = $state('8');
  let skuNote = $state('');

  const statusOptions: SelectOption[] = [
    { value: ReconcileStatus.ALL, label: 'Tất cả trạng thái' },
    { value: ReconcileStatus.SETTLED, label: 'Đã đối chiếu (Settled)' },
    { value: ReconcileStatus.DELIVERED_NO_INCOME, label: 'Đã giao - chờ quyết toán' },
    { value: ReconcileStatus.CANCELLED_REFUNDED, label: 'Đơn hủy / hoàn tiền' },
    { value: ReconcileStatus.CANCELLED_NO_INCOME, label: 'Đơn hủy chưa có Income' },
    { value: ReconcileStatus.IN_TRANSIT, label: 'Đang giao' }
  ];

  const taxBasisOptions: SelectOption[] = [
    { value: TaxBasis.VAT_INCLUDED, label: 'Đã gồm VAT (bóc ngược)' },
    { value: TaxBasis.VAT_EXCLUDED, label: 'Chưa gồm VAT (cộng thêm)' },
    { value: TaxBasis.NO_VAT, label: 'Không tính VAT (0%)' }
  ];

  let summary = $derived(reconciliation?.summary);
  let rows = $derived(reconciliation?.rows || []);

  let tabItems = $derived<TabItem[]>([
    {
      id: TAB_RECONCILE,
      label: 'Đối chiếu đơn & quyết toán',
      badge: rows.length
    },
    {
      id: TAB_INVOICES,
      label: 'Lập hóa đơn & Thuế VAT',
      badge: invoices.length
    },
    {
      id: TAB_HISTORY,
      label: 'Lịch sử rút tiền & Nhập file',
      badge: importBatches.length
    },
    {
      id: TAB_SKU,
      label: 'Ánh xạ SKU sản phẩm',
      badge: skuMappings.length
    }
  ]);

  let allInvoicesSelected = $derived(
    invoices.length > 0 && selectedInvoiceIds.length === invoices.length
  );

  let skuModalTitle = $derived.by(() => {
    if (editingSkuId !== null) {
      return 'Cập nhật ánh xạ SKU';
    }
    return 'Thêm ánh xạ SKU mới';
  });

  let editInvoiceModalTitle = $derived.by(() => {
    if (editingInvoice) {
      return `Cập nhật hóa đơn — Đơn ${editingInvoice.orderId}`;
    }
    return 'Cập nhật hóa đơn';
  });

  let kpiDeliveredValue = $derived.by(() => {
    if (!summary) {
      return '0';
    }
    return `${summary.deliveredOrders} đơn (${summary.deliveredQuantity} SP)`;
  });

  let kpiDeliveredChange = $derived.by(() => {
    if (!summary) {
      return undefined;
    }
    return `Đã đối chiếu: ${summary.settledOrders} | Chờ Income: ${summary.pendingIncomeOrders} | Hủy: ${summary.cancelledOrders}`;
  });

  let kpiAfterDiscountValue = $derived.by(() => {
    if (!summary) {
      return '0 đ';
    }
    return `${formatVnd(summary.afterDiscountTotal)} đ`;
  });

  let kpiAfterDiscountChange = $derived.by(() => {
    if (!summary) {
      return undefined;
    }
    return `Giá gốc: ${formatVnd(summary.originalPriceTotal)} đ`;
  });

  let kpiFeeValue = $derived.by(() => {
    if (!summary) {
      return '0 đ';
    }
    return `${formatVnd(summary.netPlatformFeeTotal)} đ`;
  });

  let kpiFeeChange = $derived.by(() => {
    if (!summary) {
      return undefined;
    }
    return `Khách trả: ${formatVnd(summary.buyerPaidTotal)} đ`;
  });

  let kpiSettlementValue = $derived.by(() => {
    if (!summary) {
      return '0 đ';
    }
    return `${formatVnd(summary.settlementAmountTotal)} đ`;
  });

  function buildSearchParams(): ReconciliationSearchParams {
    const params: ReconciliationSearchParams = {
      channel: EcommerceChannel.TIKTOK_SHOP
    };
    if (filterStatus && filterStatus !== ReconcileStatus.ALL) {
      params.reconcileStatus = filterStatus;
    }
    if (filterOnlyDiscrepancy) {
      params.onlyDiscrepancy = true;
    }
    if (StringHelper.isNotBlank(filterFromDate)) {
      params.fromDate = filterFromDate;
    }
    if (StringHelper.isNotBlank(filterToDate)) {
      params.toDate = filterToDate;
    }
    if (StringHelper.isNotBlank(filterKeyword)) {
      params.keyword = StringHelper.trim(filterKeyword);
    }
    return params;
  }

  async function loadAllData() {
    if (!canView) {
      return;
    }
    loading = true;
    try {
      const search = buildSearchParams();
      const [reconRes, invRes, wdRes, batchRes, skuRes] = await Promise.all([
        getReconciliation(search),
        getInvoices(search),
        getWithdrawals(EcommerceChannel.TIKTOK_SHOP),
        getImportBatches(),
        getSkuMappings(EcommerceChannel.TIKTOK_SHOP)
      ]);
      reconciliation = reconRes;
      invoices = invRes;
      withdrawals = wdRes;
      importBatches = batchRes;
      skuMappings = skuRes;
      selectedInvoiceIds = [];
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể tải dữ liệu đối chiếu sàn TMĐT'));
    } finally {
      loading = false;
    }
  }

  function resetFilters() {
    filterStatus = ReconcileStatus.ALL;
    filterOnlyDiscrepancy = false;
    filterFromDate = '';
    filterToDate = '';
    filterKeyword = '';
    loadAllData();
  }

  function handleOrderFileChange(event: Event) {
    const target = event.currentTarget as HTMLInputElement;
    if (target.files && target.files.length > 0) {
      orderFile = target.files[0];
    } else {
      orderFile = null;
    }
  }

  function handleIncomeFileChange(event: Event) {
    const target = event.currentTarget as HTMLInputElement;
    if (target.files && target.files.length > 0) {
      incomeFile = target.files[0];
    } else {
      incomeFile = null;
    }
  }

  async function handleImportSubmit() {
    if (!orderFile && !incomeFile) {
      toast.error('Vui lòng chọn ít nhất 1 file Excel (Đơn hàng hoặc Income TikTok).');
      return;
    }
    importing = true;
    try {
      const res = await importTikTokExcel(orderFile, incomeFile);
      toast.success(
        `${res.message} (Đơn: +${res.orderInserted} mới, ${res.orderUpdated} cập nhật | Income khớp: ${res.incomeMatched})`
      );
      importModalOpen = false;
      orderFile = null;
      incomeFile = null;
      await loadAllData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Nhập file Excel thất bại'));
    } finally {
      importing = false;
    }
  }

  async function handleExportExcel() {
    exporting = true;
    try {
      await exportTikTokExcel(buildSearchParams());
      toast.success('Đã xuất file Excel đối chiếu & lập hóa đơn thành công.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể xuất file Excel'));
    } finally {
      exporting = false;
    }
  }

  function toggleAllInvoices() {
    if (allInvoicesSelected) {
      selectedInvoiceIds = [];
    } else {
      selectedInvoiceIds = invoices.map((row) => row.orderRecordId);
    }
  }

  function toggleInvoiceSelection(orderRecordId: number) {
    if (selectedInvoiceIds.includes(orderRecordId)) {
      selectedInvoiceIds = selectedInvoiceIds.filter((id) => id !== orderRecordId);
    } else {
      selectedInvoiceIds = [...selectedInvoiceIds, orderRecordId];
    }
  }

  function parsePercentToDecimal(percentStr: string): number | null {
    if (StringHelper.isBlank(percentStr)) {
      return null;
    }
    const parsed = Number(StringHelper.trim(percentStr));
    if (Number.isNaN(parsed) || parsed < 0) {
      return null;
    }
    if (parsed > 1) {
      return parsed / 100;
    }
    return parsed;
  }

  async function handleBulkApplyTax() {
    if (selectedInvoiceIds.length === 0) {
      toast.error('Vui lòng chọn ít nhất 1 đơn hàng để chốt VAT hàng loạt.');
      return;
    }
    applyingBulkTax = true;
    try {
      let rateDecimal: number | null = parsePercentToDecimal(bulkVatPercent);
      if (bulkTaxBasis === TaxBasis.NO_VAT) {
        rateDecimal = 0;
      }
      const updated = await bulkUpdateInvoiceTax(selectedInvoiceIds, bulkTaxBasis, rateDecimal);
      toast.success(`Đã cập nhật VAT cho ${updated} đơn hàng.`);
      await loadAllData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể cập nhật VAT hàng loạt'));
    } finally {
      applyingBulkTax = false;
    }
  }

  function openEditInvoiceModal(row: InvoiceRow) {
    editingInvoice = row;
    invBuyerName = row.buyerInvoiceName || '';
    invBuyerAddress = row.buyerInvoiceAddress || '';
    invBuyerTaxCode = row.buyerTaxCode || '';
    invBuyerVerified = row.buyerVerified;
    invTaxBasis = row.taxBasis || TaxBasis.VAT_INCLUDED;
    if (row.vatRate !== null && row.vatRate !== undefined) {
      invVatPercent = String(Math.round(row.vatRate * 10000) / 100);
    } else {
      invVatPercent = '8';
    }
    invDate = row.invoiceDate || '';
    invNumber = row.invoiceNumber || '';
    invNote = row.invoiceNote || '';
    editInvoiceModalOpen = true;
  }

  async function handleSaveInvoice() {
    if (!editingInvoice) {
      return;
    }
    savingInvoice = true;
    try {
      let rateDecimal: number | null = parsePercentToDecimal(invVatPercent);
      if (invTaxBasis === TaxBasis.NO_VAT) {
        rateDecimal = 0;
      }
      await updateInvoice(editingInvoice.orderRecordId, {
        buyerInvoiceName: StringHelper.trim(invBuyerName),
        buyerInvoiceAddress: StringHelper.trim(invBuyerAddress),
        buyerTaxCode: StringHelper.trim(invBuyerTaxCode),
        buyerVerified: invBuyerVerified,
        taxBasis: invTaxBasis,
        vatRate: rateDecimal,
        invoiceDate: StringHelper.trimToNull(invDate),
        invoiceNumber: StringHelper.trim(invNumber),
        invoiceNote: StringHelper.trim(invNote)
      });
      toast.success(`Đã lưu thông tin hóa đơn cho đơn ${editingInvoice.orderId}`);
      editInvoiceModalOpen = false;
      await loadAllData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể cập nhật hóa đơn'));
    } finally {
      savingInvoice = false;
    }
  }

  function openCreateSkuModal() {
    editingSkuId = null;
    skuSellerCode = '';
    skuCanonicalCode = '';
    skuCanonicalName = '';
    skuUnit = 'Gói';
    skuDefaultVat = '8';
    skuNote = '';
    skuModalOpen = true;
  }

  function openEditSkuModal(sku: SkuMapping) {
    editingSkuId = sku.id;
    skuSellerCode = sku.sellerSku;
    skuCanonicalCode = sku.canonicalCode;
    skuCanonicalName = sku.canonicalName;
    skuUnit = sku.unit || 'Gói';
    if (sku.defaultVatRate !== null && sku.defaultVatRate !== undefined) {
      skuDefaultVat = String(Math.round(sku.defaultVatRate * 10000) / 100);
    } else {
      skuDefaultVat = '8';
    }
    skuNote = sku.note || '';
    skuModalOpen = true;
  }

  async function handleSaveSku() {
    if (StringHelper.isBlank(skuSellerCode) || StringHelper.isBlank(skuCanonicalName)) {
      toast.error('Vui lòng nhập Seller SKU và Tên sản phẩm chuẩn.');
      return;
    }
    savingSku = true;
    try {
      const payload = {
        channel: EcommerceChannel.TIKTOK_SHOP,
        sellerSku: StringHelper.trim(skuSellerCode),
        canonicalCode: StringHelper.trim(skuCanonicalCode),
        canonicalName: StringHelper.trim(skuCanonicalName),
        unit: StringHelper.trim(skuUnit) || 'Gói',
        defaultVatRate: parsePercentToDecimal(skuDefaultVat),
        note: StringHelper.trim(skuNote)
      };
      if (editingSkuId !== null) {
        await updateSkuMapping(editingSkuId, payload);
        toast.success('Đã cập nhật ánh xạ SKU thành công.');
      } else {
        await createSkuMapping(payload);
        toast.success('Đã thêm ánh xạ SKU mới.');
      }
      skuModalOpen = false;
      await loadAllData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể lưu ánh xạ SKU'));
    } finally {
      savingSku = false;
    }
  }

  function isDiffNonZero(val?: number | null): boolean {
    return val !== null && val !== undefined && Math.abs(val) > 0.001;
  }

  function isPendingInvoiceField(val?: string | number | null): boolean {
    if (val === null || val === undefined) {
      return true;
    }
    if (typeof val === 'string') {
      return StringHelper.isBlank(val);
    }
    return false;
  }

  function getDiscrepancyTrend() {
    if (summary && summary.discrepancyOrders > 0) {
      return STAT_TRENDS.DOWN;
    }
    return STAT_TRENDS.UP;
  }

  function getDiscrepancyChangeText(): string {
    if (!summary) {
      return '';
    }
    if (summary.discrepancyOrders > 0) {
      return `${summary.discrepancyOrders} đơn có chênh lệch`;
    }
    return '0 đơn chênh lệch — Khớp 100%';
  }

  onMount(() => {
    loadAllData();
  });
</script>

<svelte:head>
  <title>Đối Chiếu TMĐT (TikTok Shop) | Premier Nuts ERP</title>
</svelte:head>

{#if !canView}
  <AccessDenied requiredPermission={PermissionCode.ECOMMERCE_VIEW} />
{:else}
  <div class="ecom-page">
    <AppPageHeader>
      {#snippet actions()}
        <Button
          variant={BUTTON_VARIANTS.OUTLINE}
          size={BUTTON_SIZES.SM}
          onclick={loadAllData}
          loading={loading}
        >
          Làm mới
        </Button>
        <Button
          variant={BUTTON_VARIANTS.SECONDARY}
          size={BUTTON_SIZES.SM}
          onclick={handleExportExcel}
          loading={exporting}
          disabled={rows.length === 0}
        >
          Xuất Excel (.xlsx)
        </Button>
        {#if canManage}
          <Button
            variant={BUTTON_VARIANTS.PRIMARY}
            size={BUTTON_SIZES.SM}
            onclick={() => (importModalOpen = true)}
          >
            + Nhập file Excel TikTok
          </Button>
        {/if}
      {/snippet}
    </AppPageHeader>

    <!-- KPI Summary Row -->
    <div class="ecom-kpi-grid">
      <StatCard
        title="Đơn đã giao (Tổng SL)"
        value={kpiDeliveredValue}
        change={kpiDeliveredChange}
        trend={STAT_TRENDS.NEUTRAL}
        icon="📦"
      />
      <StatCard
        title="Giá trị sau chiết khấu"
        value={kpiAfterDiscountValue}
        change={kpiAfterDiscountChange}
        trend={STAT_TRENDS.NEUTRAL}
        icon="🏷️"
      />
      <StatCard
        title="Tổng phí sàn ròng"
        value={kpiFeeValue}
        change={kpiFeeChange}
        trend={STAT_TRENDS.NEUTRAL}
        icon="🧾"
      />
      <StatCard
        title="Tiền thực nhận (Quyết toán)"
        value={kpiSettlementValue}
        change={getDiscrepancyChangeText()}
        trend={getDiscrepancyTrend()}
        icon="💰"
      />
    </div>

    {#if summary && summary.discrepancyOrders > 0}
      <div class="ecom-alert-banner">
        <strong>Cảnh báo đối chiếu:</strong> Phát hiện {summary.discrepancyOrders} đơn hàng có chênh lệch giá hoặc chênh lệch quyết toán khác 0. Vui lòng lọc "Chỉ hiện đơn lệch" để kiểm tra.
      </div>
    {/if}

    <Tabs items={tabItems} bind:active={activeTab}>
      <!-- TAB 1: DOI CHIEU -->
      {#if activeTab === TAB_RECONCILE}
        <Card accent={CARD_ACCENTS.ORANGE} class="ecom-filter-card">
          <div class="filter-bar">
            <div class="filter-item filter-item--keyword">
              <Input
                label="Tìm kiếm"
                placeholder="Mã đơn hàng, tên sản phẩm, SKU..."
                bind:value={filterKeyword}
              />
            </div>
            <div class="filter-item">
              <Select
                label="Trạng thái đối chiếu"
                options={statusOptions}
                bind:value={filterStatus}
              />
            </div>
            <div class="filter-item">
              <Input label="Từ ngày giao" type="date" bind:value={filterFromDate} />
            </div>
            <div class="filter-item">
              <Input label="Đến ngày giao" type="date" bind:value={filterToDate} />
            </div>
            <div class="filter-actions">
              <label class="checkbox-label">
                <input type="checkbox" bind:checked={filterOnlyDiscrepancy} />
                <span>Chỉ hiện đơn lệch</span>
              </label>
              <div class="filter-btns">
                <Button variant={BUTTON_VARIANTS.PRIMARY} size={BUTTON_SIZES.SM} onclick={loadAllData}>
                  Lọc dữ liệu
                </Button>
                <Button variant={BUTTON_VARIANTS.OUTLINE} size={BUTTON_SIZES.SM} onclick={resetFilters}>
                  Đặt lại
                </Button>
              </div>
            </div>
          </div>
        </Card>

        {#if rows.length === 0 && !loading}
          <Card>
            <div class="empty-box">
              <p class="empty-title">Chưa có dữ liệu đối chiếu TikTok Shop</p>
              <p class="empty-desc">
                Nhấn <strong>+ Nhập file Excel TikTok</strong> ở góc trên để tải lên file <code>Tất cả đơn hàng</code> và file <code>Income</code>. Khi có file mới hằng tuần/hằng tháng, hệ thống sẽ tự động cập nhật (Upsert) mà không mất thông tin hóa đơn đã nhập.
              </p>
            </div>
          </Card>
        {:else}
          <Table compact={true}>
            <thead>
              <tr>
                <th class="col-center">STT</th>
                <th>Mã đơn hàng</th>
                <th>Ngày giao</th>
                <th>Sản phẩm (SKU chuẩn)</th>
                <th class="col-right">SL</th>
                <th>ĐVT</th>
                <th class="col-right">Giá gốc</th>
                <th class="col-right">GG người bán</th>
                <th class="col-right">Voucher sàn</th>
                <th class="col-right">GG thanh toán</th>
                <th class="col-right">Sau chiết khấu</th>
                <th class="col-right">Khách trả</th>
                <th class="col-right">Phí sàn ròng</th>
                <th class="col-right">Tiền quyết toán</th>
                <th class="col-right">Lệch giá</th>
                <th class="col-right">Lệch QT</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {#each rows as row (`${row.orderRecordId}-${row.itemId || row.rowNo}`)}
                <tr class:row-discrepancy={row.hasDiscrepancy}>
                  <td class="col-center">{row.rowNo}</td>
                  <td class="mono-cell">
                    {row.orderId}
                    {#if row.orderItemCount > 1}
                      <span class="multi-sku-tag">({row.orderItemCount} dòng)</span>
                    {/if}
                  </td>
                  <td class="nowrap">{DateHelper.formatDate(row.deliveredDate)}</td>
                  <td class="product-cell">
                    <div class="product-name">{row.productName}</div>
                    {#if row.canonicalCode || row.sellerSku}
                      <div class="product-sku">{row.canonicalCode || row.sellerSku}</div>
                    {/if}
                  </td>
                  <td class="col-right">{row.quantity}</td>
                  <td>{row.unit}</td>
                  <td class="col-right">{formatVnd(row.originalPrice)}</td>
                  <td class="col-right">{formatVnd(row.sellerDiscount)}</td>
                  <td class="col-right">{formatVnd(row.platformVoucher)}</td>
                  <td class="col-right">{formatVnd(row.paymentDiscount)}</td>
                  <td class="col-right strong-cell">{formatVnd(row.afterDiscountPrice)}</td>
                  <td class="col-right">{formatVnd(row.buyerPaid)}</td>
                  <td class="col-right">{formatVnd(row.netPlatformFee)}</td>
                  <td class="col-right strong-cell">{formatVnd(row.settlementAmount)}</td>
                  <td class="col-right" class:cell-error={isDiffNonZero(row.priceDiff)}>
                    {formatVnd(row.priceDiff)}
                  </td>
                  <td class="col-right" class:cell-error={isDiffNonZero(row.settlementDiff)}>
                    {formatVnd(row.settlementDiff)}
                  </td>
                  <td>
                    <Badge variant={getReconcileBadgeVariant(row.reconcileStatus)}>
                      {row.sourceStatusLabel}
                    </Badge>
                  </td>
                </tr>
              {/each}
            </tbody>
            {#if summary}
              <tfoot>
                <tr class="summary-footer-row">
                  <td colspan="4" class="strong-cell">
                    TỔNG CỘNG (Đơn đã giao — không gồm đơn hủy)
                  </td>
                  <td class="col-right strong-cell">{summary.deliveredQuantity}</td>
                  <td></td>
                  <td class="col-right strong-cell">{formatVnd(summary.originalPriceTotal)}</td>
                  <td class="col-right strong-cell">{formatVnd(summary.sellerDiscountTotal)}</td>
                  <td class="col-right strong-cell">{formatVnd(summary.platformVoucherTotal)}</td>
                  <td class="col-right strong-cell">{formatVnd(summary.paymentDiscountTotal)}</td>
                  <td class="col-right strong-cell">{formatVnd(summary.afterDiscountTotal)}</td>
                  <td class="col-right strong-cell">{formatVnd(summary.buyerPaidTotal)}</td>
                  <td class="col-right strong-cell">{formatVnd(summary.netPlatformFeeTotal)}</td>
                  <td class="col-right strong-cell">{formatVnd(summary.settlementAmountTotal)}</td>
                  <td colspan="3" class="col-center">
                    {#if summary.discrepancyOrders === 0}
                      <Badge variant={BADGE_VARIANTS.SUCCESS}>Khớp 100%</Badge>
                    {:else}
                      <Badge variant={BADGE_VARIANTS.ERROR}>{summary.discrepancyOrders} đơn lệch</Badge>
                    {/if}
                  </td>
                </tr>
              </tfoot>
            {/if}
          </Table>
        {/if}

      <!-- TAB 2: LAP HOA DON -->
      {:else if activeTab === TAB_INVOICES}
        {#if canManage}
          <Card accent={CARD_ACCENTS.GREEN} class="ecom-filter-card">
            <div class="bulk-tax-bar">
              <div class="bulk-tax-info">
                <strong>Chốt VAT hàng loạt:</strong> Đang chọn <strong>{selectedInvoiceIds.length}</strong> / {invoices.length} đơn đã giao
              </div>
              <div class="bulk-tax-controls">
                <div class="bulk-ctrl">
                  <Select options={taxBasisOptions} bind:value={bulkTaxBasis} />
                </div>
                {#if bulkTaxBasis !== TaxBasis.NO_VAT}
                  <div class="bulk-ctrl bulk-ctrl--small">
                    <Input placeholder="VAT % (vd: 8)" bind:value={bulkVatPercent} />
                  </div>
                {/if}
                <Button
                  variant={BUTTON_VARIANTS.SUCCESS}
                  size={BUTTON_SIZES.SM}
                  onclick={handleBulkApplyTax}
                  loading={applyingBulkTax}
                  disabled={selectedInvoiceIds.length === 0}
                >
                  Áp dụng VAT
                </Button>
              </div>
            </div>
          </Card>
        {/if}

        <Table compact={true}>
          <thead>
            <tr>
              {#if canManage}
                <th class="col-center">
                  <input
                    type="checkbox"
                    checked={allInvoicesSelected}
                    onchange={toggleAllInvoices}
                    aria-label="Chọn tất cả hóa đơn"
                  />
                </th>
              {/if}
              <th class="col-center">STT</th>
              <th>Mã đơn hàng</th>
              <th>Ngày giao</th>
              <th>Người mua (HĐ)</th>
              <th>Sản phẩm</th>
              <th class="col-right">SL</th>
              <th class="col-right">Khách trả</th>
              <th>Cơ sở thuế</th>
              <th class="col-right">VAT</th>
              <th class="col-right">Trước VAT</th>
              <th class="col-right">Tiền VAT</th>
              <th class="col-right">Tổng tiền HĐ</th>
              <th>Số HĐ / Ngày HĐ</th>
              <th>Việc còn cần làm</th>
              {#if canManage}
                <th class="col-center">Thao tác</th>
              {/if}
            </tr>
          </thead>
          <tbody>
            {#each invoices as inv (inv.orderRecordId)}
              <tr>
                {#if canManage}
                  <td class="col-center">
                    <input
                      type="checkbox"
                      checked={selectedInvoiceIds.includes(inv.orderRecordId)}
                      onchange={() => toggleInvoiceSelection(inv.orderRecordId)}
                      aria-label={`Chọn đơn ${inv.orderId}`}
                    />
                  </td>
                {/if}
                <td class="col-center">{inv.rowNo}</td>
                <td class="mono-cell">{inv.orderId}</td>
                <td class="nowrap">{DateHelper.formatDate(inv.deliveredDate)}</td>
                <td class:cell-missing={isPendingInvoiceField(inv.buyerInvoiceName)}>
                  {inv.buyerInvoiceName || 'Khách lẻ chưa xác nhận'}
                </td>
                <td class="product-cell">{inv.productName}</td>
                <td class="col-right">{inv.quantity}</td>
                <td class="col-right strong-cell">{formatVnd(inv.buyerPaid)}</td>
                <td class:cell-missing={isPendingInvoiceField(inv.taxBasis)}>
                  {getTaxBasisLabel(inv.taxBasis)}
                </td>
                <td class="col-right" class:cell-missing={inv.vatRate === null || inv.vatRate === undefined}>
                  {formatVatPercent(inv.vatRate)}
                </td>
                <td class="col-right">{formatDecimal(inv.amountBeforeVat)}</td>
                <td class="col-right">{formatDecimal(inv.vatAmount)}</td>
                <td class="col-right strong-cell">{formatDecimal(inv.invoiceTotalAmount)}</td>
                <td class:cell-missing={isPendingInvoiceField(inv.invoiceNumber)}>
                  {#if inv.invoiceNumber}
                    <div><strong>{inv.invoiceNumber}</strong></div>
                    <div class="sub-text">{DateHelper.formatDate(inv.invoiceDate)}</div>
                  {:else}
                    {UI_CONSTANTS.EMPTY_PLACEHOLDER}
                  {/if}
                </td>
                <td>
                  {#if inv.pendingAction === 'Hoàn tất'}
                    <Badge variant={BADGE_VARIANTS.SUCCESS}>Hoàn tất</Badge>
                  {:else}
                    <Badge variant={BADGE_VARIANTS.WARNING}>{inv.pendingAction}</Badge>
                  {/if}
                </td>
                {#if canManage}
                  <td class="col-center">
                    <Button
                      variant={BUTTON_VARIANTS.OUTLINE}
                      size={BUTTON_SIZES.SM}
                      onclick={() => openEditInvoiceModal(inv)}
                    >
                      Chỉnh sửa
                    </Button>
                  </td>
                {/if}
              </tr>
            {/each}
          </tbody>
        </Table>

      <!-- TAB 3: WITHDRAWALS & IMPORT HISTORY (Stacked vertically, never side-by-side) -->
      {:else if activeTab === TAB_HISTORY}
        <div class="stacked-section">
          <Card
            title="Lịch sử rút tiền từ sàn (TikTok Withdrawal)"
            subtitle="Tự động bóc tách từ sheet Lịch sử rút tiền trong file Income"
            accent={CARD_ACCENTS.GREEN}
          >
            {#if withdrawals.length === 0}
              <p class="empty-desc">Chưa có giao dịch rút tiền nào được nhập.</p>
            {:else}
              <Table compact={true}>
                <thead>
                  <tr>
                    <th>Loại giao dịch</th>
                    <th>Mã tham chiếu</th>
                    <th>Thời gian yêu cầu</th>
                    <th>Thời gian thành công</th>
                    <th class="col-right">Số tiền (VNĐ)</th>
                    <th>Trạng thái</th>
                    <th>Tài khoản nhận</th>
                  </tr>
                </thead>
                <tbody>
                  {#each withdrawals as wd (wd.id)}
                    <tr>
                      <td><Badge variant={BADGE_VARIANTS.NEUTRAL}>{wd.txType}</Badge></td>
                      <td class="mono-cell">{wd.referenceId}</td>
                      <td>{DateHelper.formatDateTime(wd.requestedAt)}</td>
                      <td>{DateHelper.formatDateTime(wd.succeededAt)}</td>
                      <td class="col-right strong-cell">{formatVnd(wd.amount)}</td>
                      <td>{wd.txStatus || UI_CONSTANTS.EMPTY_PLACEHOLDER}</td>
                      <td>{wd.bankAccountMasked || UI_CONSTANTS.EMPTY_PLACEHOLDER}</td>
                    </tr>
                  {/each}
                </tbody>
              </Table>
            {/if}
          </Card>

          <Card
            title="Nhật ký nhập file Excel định kỳ"
            subtitle="Theo dõi các lần tải file OrderSKUList & Income lên hệ thống"
            accent={CARD_ACCENTS.ORANGE}
          >
            {#if importBatches.length === 0}
              <p class="empty-desc">Chưa có lịch sử nhập file nào.</p>
            {:else}
              <Table compact={true}>
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Loại file</th>
                    <th>Tên file</th>
                    <th class="col-right">Tổng dòng</th>
                    <th class="col-right">Thêm mới</th>
                    <th class="col-right">Cập nhật</th>
                    <th class="col-right">Đơn lệch</th>
                    <th>Người nhập</th>
                  </tr>
                </thead>
                <tbody>
                  {#each importBatches as batch (batch.id)}
                    <tr>
                      <td class="nowrap">{DateHelper.formatDateTime(batch.createdAt)}</td>
                      <td><Badge variant={BADGE_VARIANTS.PRIMARY}>{batch.fileType}</Badge></td>
                      <td>{batch.fileName}</td>
                      <td class="col-right">{batch.totalRows}</td>
                      <td class="col-right">{batch.insertedCount}</td>
                      <td class="col-right">{batch.updatedCount}</td>
                      <td class="col-right">{batch.discrepancyCount}</td>
                      <td>{batch.uploadedByName || UI_CONSTANTS.EMPTY_PLACEHOLDER}</td>
                    </tr>
                  {/each}
                </tbody>
              </Table>
            {/if}
          </Card>
        </div>

      <!-- TAB 4: SKU MAPPING -->
      {:else if activeTab === TAB_SKU}
        <Card
          title="Bảng ánh xạ SKU sàn → Tên hàng chuẩn Premier Nuts"
          subtitle="Chuẩn hóa tên sản phẩm khi đối chiếu và xuất hóa đơn (ví dụ: HC250 → Hạt Chia 250g)"
          accent={CARD_ACCENTS.ORANGE}
        >
          {#snippet header()}
            <div>
              <h3 class="card-title-inline">Bảng ánh xạ SKU sàn TMĐT</h3>
              <p class="card-subtitle-inline">Áp dụng tự động cho mọi đơn hàng nhập mới hoặc cập nhật</p>
            </div>
            {#if canManage}
              <Button variant={BUTTON_VARIANTS.PRIMARY} size={BUTTON_SIZES.SM} onclick={openCreateSkuModal}>
                + Thêm SKU
              </Button>
            {/if}
          {/snippet}

          <Table compact={true}>
            <thead>
              <tr>
                <th>Seller SKU (Trên sàn)</th>
                <th>Mã chuẩn</th>
                <th>Tên sản phẩm chuẩn</th>
                <th>ĐVT</th>
                <th class="col-right">VAT mặc định</th>
                <th>Ghi chú</th>
                {#if canManage}
                  <th class="col-center">Thao tác</th>
                {/if}
              </tr>
            </thead>
            <tbody>
              {#each skuMappings as sku (sku.id)}
                <tr>
                  <td class="mono-cell strong-cell">{sku.sellerSku}</td>
                  <td class="mono-cell">{sku.canonicalCode}</td>
                  <td>{sku.canonicalName}</td>
                  <td>{sku.unit}</td>
                  <td class="col-right">{formatVatPercent(sku.defaultVatRate)}</td>
                  <td>{sku.note || UI_CONSTANTS.EMPTY_PLACEHOLDER}</td>
                  {#if canManage}
                    <td class="col-center">
                      <Button
                        variant={BUTTON_VARIANTS.OUTLINE}
                        size={BUTTON_SIZES.SM}
                        onclick={() => openEditSkuModal(sku)}
                      >
                        Sửa
                      </Button>
                    </td>
                  {/if}
                </tr>
              {/each}
            </tbody>
          </Table>
        </Card>
      {/if}
    </Tabs>
  </div>

  <!-- MODAL: IMPORT EXCEL TIKTOK -->
  <Modal bind:open={importModalOpen} title="Nhập file Excel TikTok Shop (Cập nhật định kỳ)" size="md">
    <div class="modal-form">
      <p class="modal-hint">
        Bạn có thể tải lên <strong>cả 2 file cùng lúc</strong> hoặc <strong>từng file riêng lẻ</strong>. Các đơn hàng trùng mã <code>Order ID</code> sẽ được tự động cập nhật (Upsert) mà <strong>không làm mất số hóa đơn, tên khách hay VAT</strong> mà kế toán đã nhập.
      </p>

      <div class="file-field">
        <label class="file-label" for="ecom-order-file">
          1. File Danh sách đơn hàng (<code>Tất cả đơn hàng...xlsx</code> / sheet <code>OrderSKUList</code>)
        </label>
        <input
          id="ecom-order-file"
          type="file"
          accept=".xlsx,.xls"
          class="file-input"
          onchange={handleOrderFileChange}
        />
        {#if orderFile}
          <span class="file-selected">Đã chọn: {orderFile.name}</span>
        {/if}
      </div>

      <div class="file-field">
        <label class="file-label" for="ecom-income-file">
          2. File Báo cáo thu nhập (<code>income_...xlsx</code> / sheet <code>Chi tiết đơn hàng</code> &amp; <code>Lịch sử rút tiền</code>)
        </label>
        <input
          id="ecom-income-file"
          type="file"
          accept=".xlsx,.xls"
          class="file-input"
          onchange={handleIncomeFileChange}
        />
        {#if incomeFile}
          <span class="file-selected">Đã chọn: {incomeFile.name}</span>
        {/if}
      </div>
    </div>

    {#snippet footer()}
      <Button variant={BUTTON_VARIANTS.OUTLINE} onclick={() => (importModalOpen = false)}>
        Hủy
      </Button>
      <Button variant={BUTTON_VARIANTS.PRIMARY} onclick={handleImportSubmit} loading={importing}>
        Nhập &amp; Đối chiếu tự động
      </Button>
    {/snippet}
  </Modal>

  <!-- MODAL: EDIT INVOICE -->
  <Modal
    bind:open={editInvoiceModalOpen}
    title={editInvoiceModalTitle}
    size="md"
  >
    <div class="modal-form">
      <div class="form-grid-2">
        <Input label="Tên người mua trên hóa đơn" bind:value={invBuyerName} placeholder="VD: Khách lẻ không lấy hóa đơn" />
        <Input label="Mã số thuế (nếu xuất công ty)" bind:value={invBuyerTaxCode} placeholder="VD: 0312345678" />
      </div>
      <Input label="Địa chỉ người mua" bind:value={invBuyerAddress} placeholder="Địa chỉ xuất hóa đơn..." />
      <label class="checkbox-label">
        <input type="checkbox" bind:checked={invBuyerVerified} />
        <span>Đã xác nhận thông tin người mua</span>
      </label>

      <div class="form-grid-2">
        <Select label="Cơ sở tính thuế VAT" options={taxBasisOptions} bind:value={invTaxBasis} />
        <Input
          label="Thuế suất VAT (%)"
          bind:value={invVatPercent}
          placeholder="8 hoặc 10"
          disabled={invTaxBasis === TaxBasis.NO_VAT}
        />
      </div>

      <div class="form-grid-2">
        <Input label="Số hóa đơn" bind:value={invNumber} placeholder="VD: 0000123" />
        <Input label="Ngày xuất hóa đơn" type="date" bind:value={invDate} />
      </div>
      <Input label="Ghi chú kế toán" bind:value={invNote} placeholder="Ghi chú nội bộ..." />
    </div>

    {#snippet footer()}
      <Button variant={BUTTON_VARIANTS.OUTLINE} onclick={() => (editInvoiceModalOpen = false)}>
        Hủy
      </Button>
      <Button variant={BUTTON_VARIANTS.PRIMARY} onclick={handleSaveInvoice} loading={savingInvoice}>
        Lưu thông tin hóa đơn
      </Button>
    {/snippet}
  </Modal>

  <!-- MODAL: SKU MAPPING -->
  <Modal bind:open={skuModalOpen} title={skuModalTitle} size="md">
    <div class="modal-form">
      <div class="form-grid-2">
        <Input label="Seller SKU (trên TikTok)" required={true} bind:value={skuSellerCode} placeholder="VD: HC250" />
        <Input label="Mã chuẩn nội bộ" bind:value={skuCanonicalCode} placeholder="VD: CHIA250" />
      </div>
      <Input label="Tên sản phẩm chuẩn" required={true} bind:value={skuCanonicalName} placeholder="VD: Hạt Chia 250g" />
      <div class="form-grid-2">
        <Input label="Đơn vị tính" bind:value={skuUnit} placeholder="Gói / Hũ / Hộp" />
        <Input label="VAT mặc định (%)" bind:value={skuDefaultVat} placeholder="8" />
      </div>
      <Input label="Ghi chú" bind:value={skuNote} placeholder="Ghi chú quy đổi SKU..." />
    </div>

    {#snippet footer()}
      <Button variant={BUTTON_VARIANTS.OUTLINE} onclick={() => (skuModalOpen = false)}>
        Hủy
      </Button>
      <Button variant={BUTTON_VARIANTS.PRIMARY} onclick={handleSaveSku} loading={savingSku}>
        Lưu ánh xạ SKU
      </Button>
    {/snippet}
  </Modal>
{/if}

<style>
  .ecom-page {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .ecom-kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 16px;
  }

  .ecom-alert-banner {
    background: var(--pn-error-bg);
    border: 1px solid var(--pn-error);
    color: var(--pn-error);
    padding: 12px 16px;
    border-radius: var(--pn-radius);
    font-size: 13.5px;
  }

  :global(.ecom-filter-card) {
    margin-bottom: 16px;
  }

  .filter-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: flex-end;
  }

  .filter-item {
    min-width: 170px;
    flex: 1 1 170px;
  }

  .filter-item--keyword {
    flex: 2 1 240px;
  }

  .filter-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 14px;
  }

  .filter-btns {
    display: flex;
    gap: 8px;
  }

  .checkbox-label {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--pn-ink);
    cursor: pointer;
  }

  .col-center {
    text-align: center;
  }

  .col-right {
    text-align: right;
    font-feature-settings: 'tnum';
    white-space: nowrap;
  }

  .nowrap {
    white-space: nowrap;
  }

  .mono-cell {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 12px;
    white-space: nowrap;
  }

  .multi-sku-tag {
    display: inline-block;
    margin-left: 4px;
    font-size: 11px;
    color: var(--pn-orange);
    font-weight: 600;
  }

  .product-cell {
    min-width: 180px;
    max-width: 260px;
  }

  .product-name {
    font-weight: 600;
    color: var(--pn-ink);
  }

  .product-sku {
    font-size: 11.5px;
    color: var(--pn-ink-soft);
  }

  .strong-cell {
    font-weight: 700;
  }

  .sub-text {
    font-size: 11.5px;
    color: var(--pn-ink-soft);
  }

  .row-discrepancy {
    background: #fff4f2 !important;
  }

  .cell-error {
    color: var(--pn-error);
    font-weight: 700;
  }

  .cell-missing {
    background: #fef9e7;
    color: var(--pn-ink-soft);
  }

  .summary-footer-row td {
    background: var(--pn-cream);
    border-top: 2px solid var(--pn-orange);
    font-size: 13px;
  }

  .bulk-tax-bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }

  .bulk-tax-info {
    font-size: 13.5px;
    color: var(--pn-ink);
  }

  .bulk-tax-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .bulk-ctrl {
    min-width: 210px;
  }

  .bulk-ctrl--small {
    min-width: 110px;
    max-width: 120px;
  }

  .bulk-ctrl :global(.pn-select-group),
  .bulk-ctrl :global(.pn-input-group) {
    margin-bottom: 0;
  }

  .stacked-section {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .card-title-inline {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .card-subtitle-inline {
    margin: 4px 0 0;
    font-size: 13px;
    color: var(--pn-ink-soft);
  }

  .empty-box {
    text-align: center;
    padding: 36px 20px;
  }

  .empty-title {
    margin: 0 0 8px;
    font-size: 16px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .empty-desc {
    margin: 0;
    font-size: 13.5px;
    color: var(--pn-ink-soft);
    line-height: 1.6;
  }

  .modal-form {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .modal-hint {
    margin: 0;
    padding: 12px 14px;
    border-radius: var(--pn-radius);
    background: var(--pn-cream);
    border: 1px solid var(--pn-line);
    font-size: 13px;
    color: var(--pn-ink);
  }

  .file-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 14px;
    border: 1px dashed var(--pn-line-dark);
    border-radius: var(--pn-radius);
    background: var(--pn-sidebar-bg);
  }

  .file-label {
    font-size: 13px;
    font-weight: 600;
    color: var(--pn-ink);
  }

  .file-input {
    font-size: 13px;
  }

  .file-selected {
    font-size: 12px;
    font-weight: 600;
    color: var(--pn-green);
  }

  .form-grid-2 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 12px;
  }
</style>
