<script lang="ts">
  import { onMount } from 'svelte';
  import {
    Badge,
    Button,
    Card,
    Input,
    Modal,
    Select,
    Table,
    Tabs,
    toast,
    BADGE_VARIANTS,
    BUTTON_SIZES,
    BUTTON_VARIANTS,
    CARD_ACCENTS,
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
    InvoiceEditorDrawer,
    ReconcileStatus,
    ReconciliationDetailDrawer,
    TaxBasis,
    updateInvoice,
    updateSkuMapping,
    type ImportBatch,
    type InvoiceRow,
    type ReconciliationResponse,
    type ReconciliationRow,
    type ReconciliationSearchParams,
    type SkuMapping,
    type WithdrawalItem
  } from '$features/ecommerce';

  const TAB_RECONCILE = 'reconcile';
  const TAB_INVOICES = 'invoices';
  const TAB_HISTORY = 'history';
  const TAB_SKU = 'sku';

  const MODE_COMPACT = 'COMPACT';
  const MODE_EXCEL = 'EXCEL';

  const INV_FILTER_ALL = 'ALL';
  const INV_FILTER_MISSING_VAT = 'MISSING_VAT';
  const INV_FILTER_MISSING_NO = 'MISSING_NO';
  const INV_FILTER_ZERO = 'ZERO';
  const INV_FILTER_DONE = 'DONE';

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

  // View mode for reconciliation
  let reconViewMode = $state<string>(MODE_COMPACT);

  // Invoice quick filter pill
  let invoiceQuickFilter = $state<string>(INV_FILTER_ALL);
  let invoiceKeyword = $state('');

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

  // Slide-over Drawers
  let reconDrawerOpen = $state(false);
  let activeReconRow = $state<ReconciliationRow | null>(null);

  let invoiceDrawerOpen = $state(false);
  let activeInvoiceId = $state<number | null>(null);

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
    { value: ReconcileStatus.DELIVERED_NO_INCOME, label: 'Đã giao - chờ Income' },
    { value: ReconcileStatus.CANCELLED_REFUNDED, label: 'Đơn hủy / hoàn tiền' },
    { value: ReconcileStatus.CANCELLED_NO_INCOME, label: 'Đơn hủy chưa có Income' },
    { value: ReconcileStatus.IN_TRANSIT, label: 'Đang giao' }
  ];

  const taxBasisOptions: SelectOption[] = [
    { value: TaxBasis.VAT_INCLUDED, label: 'Đã gồm VAT' },
    { value: TaxBasis.VAT_EXCLUDED, label: 'Chưa gồm VAT' },
    { value: TaxBasis.NO_VAT, label: 'Không tính VAT' }
  ];

  let summary = $derived(reconciliation?.summary);
  let rows = $derived(reconciliation?.rows || []);

  // Invoice progress stats
  let invoiceStats = $derived.by(() => {
    const total = invoices.length;
    let doneCount = 0;
    let missingVatCount = 0;
    let missingNoCount = 0;
    let zeroCount = 0;
    for (const inv of invoices) {
      if (inv.pendingAction === 'Hoàn tất') {
        doneCount++;
      }
      if (!inv.taxBasis) {
        missingVatCount++;
      }
      if (StringHelper.isBlank(inv.invoiceNumber)) {
        missingNoCount++;
      }
      if (inv.referencePriceAfterSellerDiscount <= 0) {
        zeroCount++;
      }
    }
    let progressPercent = 0;
    if (total > 0) {
      progressPercent = Math.round((doneCount / total) * 100);
    }
    return { total, doneCount, missingVatCount, missingNoCount, zeroCount, progressPercent };
  });

  // Filtered invoices based on quick pills + instant search
  let filteredInvoices = $derived.by(() => {
    const kw = StringHelper.toLowerCase(StringHelper.trim(invoiceKeyword));
    return invoices.filter((inv) => {
      if (invoiceQuickFilter === INV_FILTER_MISSING_VAT && inv.taxBasis) {
        return false;
      }
      if (invoiceQuickFilter === INV_FILTER_MISSING_NO && StringHelper.isNotBlank(inv.invoiceNumber)) {
        return false;
      }
      if (invoiceQuickFilter === INV_FILTER_ZERO && inv.referencePriceAfterSellerDiscount > 0) {
        return false;
      }
      if (invoiceQuickFilter === INV_FILTER_DONE && inv.pendingAction !== 'Hoàn tất') {
        return false;
      }
      if (kw.length > 0) {
        const hay = StringHelper.toLowerCase(
          `${inv.orderId} ${inv.productName} ${inv.buyerInvoiceName || ''} ${inv.invoiceNumber || ''} ${inv.canonicalCode || ''}`
        );
        if (!hay.includes(kw)) {
          return false;
        }
      }
      return true;
    });
  });

  let activeInvoiceIndex = $derived.by(() => {
    if (activeInvoiceId === null) {
      return -1;
    }
    return filteredInvoices.findIndex((i) => i.orderRecordId === activeInvoiceId);
  });

  let activeInvoiceRow = $derived.by((): InvoiceRow | null => {
    if (activeInvoiceIndex >= 0 && activeInvoiceIndex < filteredInvoices.length) {
      return filteredInvoices[activeInvoiceIndex];
    }
    if (activeInvoiceId !== null) {
      const found = invoices.find((i) => i.orderRecordId === activeInvoiceId);
      if (found) {
        return found;
      }
    }
    return null;
  });

  let tabItems = $derived<TabItem[]>([
    { id: TAB_RECONCILE, label: 'Đối chiếu sàn', badge: rows.length },
    { id: TAB_INVOICES, label: 'Lập hóa đơn & VAT', badge: invoices.length },
    { id: TAB_HISTORY, label: 'Rút tiền & Lịch sử nhập', badge: importBatches.length },
    { id: TAB_SKU, label: 'Ánh xạ SKU', badge: skuMappings.length }
  ]);

  let allFilteredInvoicesSelected = $derived(
    filteredInvoices.length > 0 &&
      filteredInvoices.every((row) => selectedInvoiceIds.includes(row.orderRecordId))
  );

  let skuModalTitle = $derived.by(() => {
    if (editingSkuId !== null) {
      return 'Cập nhật ánh xạ SKU';
    }
    return 'Thêm ánh xạ SKU mới';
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

  function openReconDrawer(row: ReconciliationRow) {
    activeReconRow = row;
    reconDrawerOpen = true;
  }

  function openInvoiceDrawerById(orderRecordId: number) {
    activeTab = TAB_INVOICES;
    activeInvoiceId = orderRecordId;
    invoiceDrawerOpen = true;
  }

  function handleInvoiceSaved(updated: InvoiceRow, advanceNext: boolean) {
    // Capture next ID BEFORE updating list in case quick filter removes the saved row
    let nextId: number | null = null;
    if (advanceNext && activeInvoiceIndex >= 0) {
      const nextItem = filteredInvoices[activeInvoiceIndex + 1];
      if (nextItem) {
        nextId = nextItem.orderRecordId;
      }
    }

    invoices = invoices.map((row) => {
      if (row.orderRecordId === updated.orderRecordId) {
        return updated;
      }
      return row;
    });

    if (advanceNext && nextId !== null) {
      activeInvoiceId = nextId;
    } else if (!advanceNext) {
      invoiceDrawerOpen = false;
    }
  }

  function handleInvoiceNavigate(direction: 'prev' | 'next') {
    if (activeInvoiceIndex < 0) {
      return;
    }
    let nextIndex = activeInvoiceIndex;
    if (direction === 'prev') {
      nextIndex = activeInvoiceIndex - 1;
    } else {
      nextIndex = activeInvoiceIndex + 1;
    }
    if (nextIndex >= 0 && nextIndex < filteredInvoices.length) {
      activeInvoiceId = filteredInvoices[nextIndex].orderRecordId;
    }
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

  function toggleAllFilteredInvoices() {
    if (allFilteredInvoicesSelected) {
      selectedInvoiceIds = [];
    } else {
      selectedInvoiceIds = filteredInvoices.map((row) => row.orderRecordId);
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
      return;
    }
    applyingBulkTax = true;
    try {
      let rateDecimal: number | null = parsePercentToDecimal(bulkVatPercent);
      if (bulkTaxBasis === TaxBasis.NO_VAT) {
        rateDecimal = 0;
      }
      const updated = await bulkUpdateInvoiceTax(selectedInvoiceIds, bulkTaxBasis, rateDecimal);
      toast.success(`Đã chốt VAT cho ${updated} đơn hàng.`);
      await loadAllData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể cập nhật VAT hàng loạt'));
    } finally {
      applyingBulkTax = false;
    }
  }

  async function handleQuickBulkRetailVat8() {
    if (selectedInvoiceIds.length === 0) {
      return;
    }
    applyingBulkTax = true;
    try {
      for (const orderRecordId of selectedInvoiceIds) {
        const target = invoices.find((i) => i.orderRecordId === orderRecordId);
        await updateInvoice(orderRecordId, {
          buyerInvoiceName: target?.buyerInvoiceName || 'Khách lẻ không lấy hóa đơn',
          buyerVerified: true,
          taxBasis: TaxBasis.VAT_INCLUDED,
          vatRate: 0.08,
          invoiceDate: target?.invoiceDate || null,
          invoiceNumber: target?.invoiceNumber || '',
          invoiceNote: target?.invoiceNote || ''
        });
      }
      toast.success(`Đã gán Khách lẻ + VAT 8% cho ${selectedInvoiceIds.length} đơn.`);
      await loadAllData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể áp dụng nhanh hàng loạt'));
    } finally {
      applyingBulkTax = false;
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

  function getTotalDiscount(row: ReconciliationRow): number {
    return (row.sellerDiscount || 0) + (row.platformVoucher || 0) + (row.paymentDiscount || 0);
  }

  onMount(() => {
    loadAllData();
  });
</script>

<svelte:head>
  <title>Đối Chiếu &amp; Lập Hóa Đơn TMĐT | Premier Nuts ERP</title>
</svelte:head>

{#if !canView}
  <AccessDenied requiredPermission={PermissionCode.ECOMMERCE_VIEW} />
{:else}
  <div class="cockpit-page">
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

    <!-- Compact Financial KPI Strip -->
    {#if summary}
      <div class="kpi-strip">
        <div class="kpi-tile">
          <div class="kpi-tile__top">
            <span class="kpi-tile__label">Đơn đã giao</span>
            <span class="kpi-tile__badge">{summary.deliveredQuantity} SP</span>
          </div>
          <div class="kpi-tile__val">{summary.deliveredOrders} <span class="kpi-tile__unit">/ {summary.totalOrders} đơn</span></div>
          <div class="kpi-tile__sub">
            Khớp Income: <strong>{summary.settledOrders}</strong> · Chờ: {summary.pendingIncomeOrders} · Hủy: {summary.cancelledOrders}
          </div>
        </div>

        <div class="kpi-tile">
          <div class="kpi-tile__top">
            <span class="kpi-tile__label">Doanh thu sau chiết khấu</span>
          </div>
          <div class="kpi-tile__val">{formatVnd(summary.afterDiscountTotal)} đ</div>
          <div class="kpi-tile__sub">
            Giá gốc: {formatVnd(summary.originalPriceTotal)} đ · Khách trả: {formatVnd(summary.buyerPaidTotal)} đ
          </div>
        </div>

        <div class="kpi-tile">
          <div class="kpi-tile__top">
            <span class="kpi-tile__label">Phí sàn ròng TikTok</span>
          </div>
          <div class="kpi-tile__val kpi-tile__val--warn">{formatVnd(summary.netPlatformFeeTotal)} đ</div>
          <div class="kpi-tile__sub">
            Voucher sàn: {formatVnd(summary.platformVoucherTotal)} đ · GG bán: {formatVnd(summary.sellerDiscountTotal)} đ
          </div>
        </div>

        <div class="kpi-tile kpi-tile--highlight">
          <div class="kpi-tile__top">
            <span class="kpi-tile__label">Tiền thực nhận (Quyết toán)</span>
            {#if summary.discrepancyOrders === 0}
              <Badge variant={BADGE_VARIANTS.SUCCESS}>✓ Khớp 100%</Badge>
            {:else}
              <Badge variant={BADGE_VARIANTS.ERROR}>⚠ {summary.discrepancyOrders} đơn lệch</Badge>
            {/if}
          </div>
          <div class="kpi-tile__val kpi-tile__val--net">{formatVnd(summary.settlementAmountTotal)} đ</div>
          <div class="kpi-tile__sub">
            Tiến độ hóa đơn: <strong>{invoiceStats.doneCount}/{invoiceStats.total}</strong> ({invoiceStats.progressPercent}%)
          </div>
        </div>
      </div>
    {/if}

    <Tabs items={tabItems} bind:active={activeTab}>
      <!-- TAB 1: DOI CHIEU -->
      {#if activeTab === TAB_RECONCILE}
        <div class="toolbar-panel">
          <div class="toolbar-left">
            <input
              type="text"
              class="search-input"
              placeholder="Tìm mã đơn, tên sản phẩm, SKU..."
              bind:value={filterKeyword}
              onkeydown={(e) => {
                if (e.key === 'Enter') loadAllData();
              }}
            />
            <select class="compact-select" bind:value={filterStatus} onchange={loadAllData}>
              {#each statusOptions as opt (opt.value)}
                <option value={opt.value}>{opt.label}</option>
              {/each}
            </select>
            <input type="date" class="compact-date" bind:value={filterFromDate} onchange={loadAllData} title="Từ ngày giao" />
            <input type="date" class="compact-date" bind:value={filterToDate} onchange={loadAllData} title="Đến ngày giao" />
            <label class="toggle-chip" class:is-active={filterOnlyDiscrepancy}>
              <input type="checkbox" bind:checked={filterOnlyDiscrepancy} onchange={loadAllData} />
              <span>Chỉ đơn lệch</span>
            </label>
            <Button variant={BUTTON_VARIANTS.OUTLINE} size={BUTTON_SIZES.SM} onclick={resetFilters}>
              Đặt lại
            </Button>
          </div>

          <div class="segmented-control" role="group" aria-label="Chế độ xem bảng">
            <button
              type="button"
              class="seg-btn"
              class:is-active={reconViewMode === MODE_COMPACT}
              onclick={() => (reconViewMode = MODE_COMPACT)}
            >
              Xem gọn
            </button>
            <button
              type="button"
              class="seg-btn"
              class:is-active={reconViewMode === MODE_EXCEL}
              onclick={() => (reconViewMode = MODE_EXCEL)}
            >
              Full cột Excel
            </button>
          </div>
        </div>

        {#if rows.length === 0 && !loading}
          <Card>
            <div class="empty-state">
              <div class="empty-state__title">Chưa có dữ liệu đối chiếu TikTok Shop</div>
              <p class="empty-state__desc">
                Nhấn <strong>+ Nhập file Excel TikTok</strong> để tải lên file <code>Tất cả đơn hàng</code> và <code>Income</code>. Khi có file tuần/tháng mới, hệ thống tự động cập nhật (Upsert) mà không mất thông tin hóa đơn đã nhập.
              </p>
            </div>
          </Card>
        {:else if reconViewMode === MODE_COMPACT}
          <div class="table-hint">Bấm vào bất kỳ dòng đơn nào để xem chi tiết bóc tách giảm giá &amp; phí sàn bên phải.</div>
          <Table compact={true}>
            <thead>
              <tr>
                <th>Đơn hàng</th>
                <th>Sản phẩm</th>
                <th class="col-right">Sau chiết khấu</th>
                <th class="col-right">Khách trả</th>
                <th class="col-right">Phí sàn ròng</th>
                <th class="col-right">Thực nhận (QT)</th>
                <th class="col-center">Đối chiếu</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {#each rows as row (`${row.orderRecordId}-${row.itemId || row.rowNo}`)}
                <tr
                  class="clickable-row"
                  class:row-discrepancy={row.hasDiscrepancy}
                  onclick={() => openReconDrawer(row)}
                >
                  <td>
                    <div class="cell-primary mono-text">{row.orderId}</div>
                    <div class="cell-sub">
                      {DateHelper.formatDate(row.deliveredDate)}
                      {#if row.orderItemCount > 1}
                        <span class="pill-mini">{row.orderItemCount} dòng</span>
                      {/if}
                    </div>
                  </td>
                  <td class="product-col">
                    <div class="cell-primary">{row.productName}</div>
                    <div class="cell-sub">
                      {#if row.canonicalCode || row.sellerSku}
                        <span class="sku-code">{row.canonicalCode || row.sellerSku}</span> ·
                      {/if}
                      SL: <strong>{row.quantity}</strong> {row.unit}
                    </div>
                  </td>
                  <td class="col-right">
                    <div class="cell-primary">{formatVnd(row.afterDiscountPrice)} đ</div>
                    <div class="cell-sub">Gốc {formatVnd(row.originalPrice)} · Giảm {formatVnd(getTotalDiscount(row))}</div>
                  </td>
                  <td class="col-right">
                    <div class="cell-primary">{formatVnd(row.buyerPaid)} đ</div>
                  </td>
                  <td class="col-right">
                    <div class="cell-soft">{formatVnd(row.netPlatformFee)} đ</div>
                  </td>
                  <td class="col-right">
                    <div class="cell-net">{formatVnd(row.settlementAmount)} đ</div>
                  </td>
                  <td class="col-center">
                    {#if row.hasDiscrepancy}
                      <span class="match-pill match-pill--err">⚠ Lệch</span>
                    {:else}
                      <span class="match-pill match-pill--ok">✓ Khớp</span>
                    {/if}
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
                <tr class="summary-footer">
                  <td colspan="2">
                    <strong>TỔNG ĐƠN ĐÃ GIAO ({summary.deliveredOrders} đơn · {summary.deliveredQuantity} SP)</strong>
                  </td>
                  <td class="col-right">
                    <strong>{formatVnd(summary.afterDiscountTotal)} đ</strong>
                    <div class="cell-sub">Gốc {formatVnd(summary.originalPriceTotal)}</div>
                  </td>
                  <td class="col-right"><strong>{formatVnd(summary.buyerPaidTotal)} đ</strong></td>
                  <td class="col-right"><strong>{formatVnd(summary.netPlatformFeeTotal)} đ</strong></td>
                  <td class="col-right"><strong class="cell-net">{formatVnd(summary.settlementAmountTotal)} đ</strong></td>
                  <td colspan="2" class="col-center">
                    {#if summary.discrepancyOrders === 0}
                      <Badge variant={BADGE_VARIANTS.SUCCESS}>Khớp 100% (0 đ lệch)</Badge>
                    {:else}
                      <Badge variant={BADGE_VARIANTS.ERROR}>{summary.discrepancyOrders} đơn lệch</Badge>
                    {/if}
                  </td>
                </tr>
              </tfoot>
            {/if}
          </Table>
        {:else}
          <!-- FULL EXCEL MODE (17 columns for deep audit) -->
          <Table compact={true}>
            <thead>
              <tr>
                <th class="col-center">STT</th>
                <th>Mã đơn hàng</th>
                <th>Ngày giao</th>
                <th>Sản phẩm</th>
                <th class="col-right">SL</th>
                <th>ĐVT</th>
                <th class="col-right">Giá gốc</th>
                <th class="col-right">GG NB</th>
                <th class="col-right">Voucher sàn</th>
                <th class="col-right">GG TT</th>
                <th class="col-right">Sau CK</th>
                <th class="col-right">Khách trả</th>
                <th class="col-right">Phí sàn</th>
                <th class="col-right">Quyết toán</th>
                <th class="col-right">Lệch giá</th>
                <th class="col-right">Lệch QT</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {#each rows as row (`full-${row.orderRecordId}-${row.itemId || row.rowNo}`)}
                <tr
                  class="clickable-row"
                  class:row-discrepancy={row.hasDiscrepancy}
                  onclick={() => openReconDrawer(row)}
                >
                  <td class="col-center">{row.rowNo}</td>
                  <td class="mono-text nowrap">{row.orderId}</td>
                  <td class="nowrap">{DateHelper.formatDate(row.deliveredDate)}</td>
                  <td class="product-col">{row.productName}</td>
                  <td class="col-right">{row.quantity}</td>
                  <td>{row.unit}</td>
                  <td class="col-right">{formatVnd(row.originalPrice)}</td>
                  <td class="col-right">{formatVnd(row.sellerDiscount)}</td>
                  <td class="col-right">{formatVnd(row.platformVoucher)}</td>
                  <td class="col-right">{formatVnd(row.paymentDiscount)}</td>
                  <td class="col-right"><strong>{formatVnd(row.afterDiscountPrice)}</strong></td>
                  <td class="col-right">{formatVnd(row.buyerPaid)}</td>
                  <td class="col-right">{formatVnd(row.netPlatformFee)}</td>
                  <td class="col-right"><strong class="cell-net">{formatVnd(row.settlementAmount)}</strong></td>
                  <td class="col-right" class:cell-error={isDiffNonZero(row.priceDiff)}>{formatVnd(row.priceDiff)}</td>
                  <td class="col-right" class:cell-error={isDiffNonZero(row.settlementDiff)}>{formatVnd(row.settlementDiff)}</td>
                  <td><Badge variant={getReconcileBadgeVariant(row.reconcileStatus)}>{row.sourceStatusLabel}</Badge></td>
                </tr>
              {/each}
            </tbody>
            {#if summary}
              <tfoot>
                <tr class="summary-footer">
                  <td colspan="4"><strong>TỔNG CỘNG (Đơn đã giao)</strong></td>
                  <td class="col-right"><strong>{summary.deliveredQuantity}</strong></td>
                  <td></td>
                  <td class="col-right"><strong>{formatVnd(summary.originalPriceTotal)}</strong></td>
                  <td class="col-right"><strong>{formatVnd(summary.sellerDiscountTotal)}</strong></td>
                  <td class="col-right"><strong>{formatVnd(summary.platformVoucherTotal)}</strong></td>
                  <td class="col-right"><strong>{formatVnd(summary.paymentDiscountTotal)}</strong></td>
                  <td class="col-right"><strong>{formatVnd(summary.afterDiscountTotal)}</strong></td>
                  <td class="col-right"><strong>{formatVnd(summary.buyerPaidTotal)}</strong></td>
                  <td class="col-right"><strong>{formatVnd(summary.netPlatformFeeTotal)}</strong></td>
                  <td class="col-right"><strong class="cell-net">{formatVnd(summary.settlementAmountTotal)}</strong></td>
                  <td colspan="3"></td>
                </tr>
              </tfoot>
            {/if}
          </Table>
        {/if}

      <!-- TAB 2: LAP HOA DON (SMART INVOICE WORKSPACE) -->
      {:else if activeTab === TAB_INVOICES}
        <!-- Progress + 1-click filter pills -->
        <div class="invoice-header-bar">
          <div class="inv-progress-block">
            <div class="inv-progress-top">
              <span class="inv-progress-title">Tiến độ hoàn thiện hóa đơn kỳ này</span>
              <span class="inv-progress-num">
                <strong>{invoiceStats.doneCount}</strong> / {invoiceStats.total} đơn hoàn tất ({invoiceStats.progressPercent}%)
              </span>
            </div>
            <div class="inv-progress-track">
              <div class="inv-progress-fill" style={`width: ${invoiceStats.progressPercent}%;`}></div>
            </div>
          </div>

          <div class="inv-filter-row">
            <div class="pill-filters">
              <button
                type="button"
                class="filter-pill"
                class:is-active={invoiceQuickFilter === INV_FILTER_ALL}
                onclick={() => (invoiceQuickFilter = INV_FILTER_ALL)}
              >
                Tất cả <span>{invoiceStats.total}</span>
              </button>
              <button
                type="button"
                class="filter-pill"
                class:is-active={invoiceQuickFilter === INV_FILTER_MISSING_VAT}
                onclick={() => (invoiceQuickFilter = INV_FILTER_MISSING_VAT)}
              >
                Chưa chốt VAT <span>{invoiceStats.missingVatCount}</span>
              </button>
              <button
                type="button"
                class="filter-pill"
                class:is-active={invoiceQuickFilter === INV_FILTER_MISSING_NO}
                onclick={() => (invoiceQuickFilter = INV_FILTER_MISSING_NO)}
              >
                Chưa có số HĐ <span>{invoiceStats.missingNoCount}</span>
              </button>
              <button
                type="button"
                class="filter-pill"
                class:is-active={invoiceQuickFilter === INV_FILTER_ZERO}
                onclick={() => (invoiceQuickFilter = INV_FILTER_ZERO)}
              >
                Đơn 0đ / Hàng tặng <span>{invoiceStats.zeroCount}</span>
              </button>
              <button
                type="button"
                class="filter-pill"
                class:is-active={invoiceQuickFilter === INV_FILTER_DONE}
                onclick={() => (invoiceQuickFilter = INV_FILTER_DONE)}
              >
                Đã hoàn tất <span>{invoiceStats.doneCount}</span>
              </button>
            </div>

            <input
              type="text"
              class="search-input search-input--sm"
              placeholder="Tìm nhanh mã đơn, tên khách, số HĐ..."
              bind:value={invoiceKeyword}
            />
          </div>
        </div>

        <!-- Contextual Bulk Action Bar (only shows when checkboxes selected) -->
        {#if canManage && selectedInvoiceIds.length > 0}
          <div class="floating-bulk-bar">
            <div class="bulk-left">
              <span class="bulk-count">Đang chọn <strong>{selectedInvoiceIds.length}</strong> đơn</span>
              <Button
                variant={BUTTON_VARIANTS.PRIMARY}
                size={BUTTON_SIZES.SM}
                loading={applyingBulkTax}
                onclick={handleQuickBulkRetailVat8}
              >
                ⚡ Gán nhanh: Khách lẻ + VAT 8%
              </Button>
            </div>

            <div class="bulk-right">
              <select class="compact-select" bind:value={bulkTaxBasis}>
                {#each taxBasisOptions as opt (opt.value)}
                  <option value={opt.value}>{opt.label}</option>
                {/each}
              </select>
              {#if bulkTaxBasis !== TaxBasis.NO_VAT}
                <input
                  type="text"
                  class="vat-mini-input"
                  placeholder="VAT %"
                  bind:value={bulkVatPercent}
                />
              {/if}
              <Button
                variant={BUTTON_VARIANTS.SUCCESS}
                size={BUTTON_SIZES.SM}
                loading={applyingBulkTax}
                onclick={handleBulkApplyTax}
              >
                Chốt VAT
              </Button>
              <button type="button" class="clear-sel-btn" onclick={() => (selectedInvoiceIds = [])}>
                Bỏ chọn
              </button>
            </div>
          </div>
        {/if}

        <div class="table-hint">
          Bấm vào bất kỳ dòng đơn nào để mở bảng chỉnh hóa đơn bên phải — dùng nút <strong>Lưu &amp; Đơn tiếp theo →</strong> để chốt liên tục không cần đóng mở popup.
        </div>

        <Table compact={true}>
          <thead>
            <tr>
              {#if canManage}
                <th class="col-center" style="width: 36px;">
                  <input
                    type="checkbox"
                    checked={allFilteredInvoicesSelected}
                    onchange={toggleAllFilteredInvoices}
                    aria-label="Chọn tất cả hóa đơn đang hiển thị"
                  />
                </th>
              {/if}
              <th>Đơn hàng</th>
              <th>Người mua (HĐ)</th>
              <th>Sản phẩm</th>
              <th class="col-right">Giá tính thuế</th>
              <th class="col-right">Thuế VAT</th>
              <th>Số &amp; Ngày HĐ</th>
              <th>Tình trạng</th>
            </tr>
          </thead>
          <tbody>
            {#each filteredInvoices as inv (inv.orderRecordId)}
              <tr
                class="clickable-row"
                class:row-selected={activeInvoiceId === inv.orderRecordId && invoiceDrawerOpen}
                onclick={() => openInvoiceDrawerById(inv.orderRecordId)}
              >
                {#if canManage}
                  <td
                    class="col-center"
                    onclick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={selectedInvoiceIds.includes(inv.orderRecordId)}
                      onchange={() => toggleInvoiceSelection(inv.orderRecordId)}
                      aria-label={`Chọn đơn ${inv.orderId}`}
                    />
                  </td>
                {/if}
                <td>
                  <div class="cell-primary mono-text">{inv.orderId}</div>
                  <div class="cell-sub">{DateHelper.formatDate(inv.deliveredDate)}</div>
                </td>
                <td>
                  {#if StringHelper.isNotBlank(inv.buyerInvoiceName)}
                    <div class="cell-primary">{inv.buyerInvoiceName}</div>
                    {#if StringHelper.isNotBlank(inv.buyerTaxCode)}
                      <div class="cell-sub">MST: {inv.buyerTaxCode}</div>
                    {/if}
                  {:else}
                    <span class="pending-dot-label">
                      <span class="dot dot--amber"></span> Chưa xác nhận khách
                    </span>
                  {/if}
                </td>
                <td class="product-col">
                  <div class="cell-primary">{inv.productName}</div>
                  <div class="cell-sub">SL: <strong>{inv.quantity}</strong> {inv.unit}</div>
                </td>
                <td class="col-right">
                  <div class="cell-primary">{formatVnd(inv.referencePriceAfterSellerDiscount)} đ</div>
                  <div class="cell-sub">Khách trả: {formatVnd(inv.buyerPaid)} đ</div>
                </td>
                <td class="col-right">
                  {#if inv.taxBasis}
                    <div class="cell-primary">
                      {getTaxBasisLabel(inv.taxBasis)} ({formatVatPercent(inv.vatRate)})
                    </div>
                    <div class="cell-sub">
                      VAT: {formatVnd(inv.vatAmount)} đ · Tổng: {formatVnd(inv.invoiceTotalAmount)} đ
                    </div>
                  {:else}
                    <span class="pending-dot-label">
                      <span class="dot dot--amber"></span> Chưa chốt VAT
                    </span>
                  {/if}
                </td>
                <td>
                  {#if StringHelper.isNotBlank(inv.invoiceNumber)}
                    <div class="cell-primary mono-text">#{inv.invoiceNumber}</div>
                    <div class="cell-sub">{DateHelper.formatDate(inv.invoiceDate)}</div>
                  {:else}
                    <span class="cell-sub">Chưa phát hành</span>
                  {/if}
                </td>
                <td>
                  {#if inv.pendingAction === 'Hoàn tất'}
                    <Badge variant={BADGE_VARIANTS.SUCCESS}>✓ Hoàn tất</Badge>
                  {:else}
                    <Badge variant={BADGE_VARIANTS.WARNING}>{inv.pendingAction}</Badge>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </Table>

      <!-- TAB 3: WITHDRAWALS & IMPORT HISTORY -->
      {:else if activeTab === TAB_HISTORY}
        <div class="stacked-section">
          <Card
            title="Lịch sử rút tiền từ sàn (TikTok Withdrawal)"
            subtitle="Tự động bóc tách từ sheet Lịch sử rút tiền trong file Income"
            accent={CARD_ACCENTS.GREEN}
          >
            {#if withdrawals.length === 0}
              <p class="empty-state__desc">Chưa có giao dịch rút tiền nào được nhập.</p>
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
                      <td class="mono-text">{wd.referenceId}</td>
                      <td>{DateHelper.formatDateTime(wd.requestedAt)}</td>
                      <td>{DateHelper.formatDateTime(wd.succeededAt)}</td>
                      <td class="col-right"><strong>{formatVnd(wd.amount)} đ</strong></td>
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
              <p class="empty-state__desc">Chưa có lịch sử nhập file nào.</p>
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
        <Card accent={CARD_ACCENTS.ORANGE}>
          {#snippet header()}
            <div>
              <h3 class="card-title-inline">Bảng ánh xạ SKU sàn → Tên hàng chuẩn Premier Nuts</h3>
              <p class="card-subtitle-inline">Áp dụng tự động cho mọi đơn hàng nhập mới hoặc cập nhật định kỳ</p>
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
                  <td class="mono-text"><strong>{sku.sellerSku}</strong></td>
                  <td class="mono-text">{sku.canonicalCode}</td>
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

  <!-- SLIDE-OVER DRAWERS -->
  <ReconciliationDetailDrawer
    bind:open={reconDrawerOpen}
    row={activeReconRow}
    onOpenInvoice={openInvoiceDrawerById}
  />

  <InvoiceEditorDrawer
    bind:open={invoiceDrawerOpen}
    invoice={activeInvoiceRow}
    currentIndex={activeInvoiceIndex}
    totalCount={filteredInvoices.length}
    {canManage}
    onSaved={handleInvoiceSaved}
    onNavigate={handleInvoiceNavigate}
  />

  <!-- MODAL: IMPORT EXCEL TIKTOK -->
  <Modal bind:open={importModalOpen} title="Nhập file Excel TikTok Shop (Cập nhật định kỳ)" size="md">
    <div class="modal-form">
      <p class="modal-hint">
        Tải lên <strong>cả 2 file cùng lúc</strong> hoặc <strong>từng file riêng</strong>. Đơn hàng đã tồn tại sẽ được cập nhật thông minh (Upsert) và <strong>giữ nguyên 100% số hóa đơn, tên khách, VAT</strong> đã nhập.
      </p>

      <label class="dropzone-box" for="ecom-order-file">
        <span class="dropzone-title">1. File Danh sách đơn hàng (OrderSKUList)</span>
        <span class="dropzone-sub">Chọn file <code>Tất cả đơn hàng...xlsx</code></span>
        <input
          id="ecom-order-file"
          type="file"
          accept=".xlsx,.xls"
          class="dropzone-input"
          onchange={handleOrderFileChange}
        />
        {#if orderFile}
          <span class="dropzone-picked">✓ {orderFile.name}</span>
        {/if}
      </label>

      <label class="dropzone-box" for="ecom-income-file">
        <span class="dropzone-title">2. File Báo cáo thu nhập (Income + Rút tiền)</span>
        <span class="dropzone-sub">Chọn file <code>income_...xlsx</code></span>
        <input
          id="ecom-income-file"
          type="file"
          accept=".xlsx,.xls"
          class="dropzone-input"
          onchange={handleIncomeFileChange}
        />
        {#if incomeFile}
          <span class="dropzone-picked">✓ {incomeFile.name}</span>
        {/if}
      </label>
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
  .cockpit-page {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  /* Compact KPI Strip */
  .kpi-strip {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
    gap: 12px;
  }

  .kpi-tile {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    padding: 13px 16px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    box-shadow: var(--pn-shadow-sm);
  }

  .kpi-tile--highlight {
    border-left: 4px solid var(--pn-green);
    background: linear-gradient(135deg, #ffffff 0%, #f8fcf2 100%);
  }

  .kpi-tile__top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .kpi-tile__label {
    font-size: 11.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--pn-ink-soft);
  }

  .kpi-tile__badge {
    font-size: 11px;
    font-weight: 700;
    padding: 1px 7px;
    border-radius: var(--pn-radius-pill);
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
    color: var(--pn-ink);
  }

  .kpi-tile__val {
    font-size: 21px;
    font-weight: 800;
    color: var(--pn-ink);
    font-feature-settings: 'tnum';
    line-height: 1.2;
  }

  .kpi-tile__val--warn {
    color: var(--pn-warning);
  }

  .kpi-tile__val--net {
    color: var(--pn-green-dark);
  }

  .kpi-tile__unit {
    font-size: 13px;
    font-weight: 600;
    color: var(--pn-ink-soft);
  }

  .kpi-tile__sub {
    font-size: 12px;
    color: var(--pn-ink-soft);
  }

  /* Toolbar */
  .toolbar-panel {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    padding: 10px 14px;
    margin-bottom: 10px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }

  .toolbar-left {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    flex: 1;
  }

  .search-input {
    font-family: var(--pn-font-family);
    font-size: 13px;
    padding: 7px 12px;
    border: 1px solid var(--pn-line-dark);
    border-radius: var(--pn-radius);
    background: var(--pn-paper);
    color: var(--pn-ink);
    min-width: 220px;
    flex: 1 1 220px;
    max-width: 320px;
    outline: none;
  }

  .search-input--sm {
    max-width: 260px;
  }

  .search-input:focus,
  .compact-select:focus,
  .compact-date:focus,
  .vat-mini-input:focus {
    border-color: var(--pn-orange);
    box-shadow: 0 0 0 2px rgba(240, 130, 30, 0.16);
  }

  .compact-select,
  .compact-date {
    font-family: var(--pn-font-family);
    font-size: 13px;
    padding: 7px 10px;
    border: 1px solid var(--pn-line-dark);
    border-radius: var(--pn-radius);
    background: var(--pn-paper);
    color: var(--pn-ink);
    outline: none;
  }

  .toggle-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12.5px;
    font-weight: 600;
    padding: 6px 10px;
    border-radius: var(--pn-radius);
    border: 1px solid var(--pn-line-dark);
    background: var(--pn-sidebar-bg);
    color: var(--pn-ink);
    cursor: pointer;
  }

  .toggle-chip.is-active {
    border-color: var(--pn-error);
    background: var(--pn-error-bg);
    color: var(--pn-error);
  }

  .segmented-control {
    display: inline-flex;
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius);
    padding: 2px;
  }

  .seg-btn {
    border: none;
    background: transparent;
    padding: 6px 12px;
    border-radius: 5px;
    font-family: var(--pn-font-family);
    font-size: 12.5px;
    font-weight: 600;
    color: var(--pn-ink-soft);
    cursor: pointer;
    transition: all var(--pn-transition);
  }

  .seg-btn.is-active {
    background: var(--pn-paper);
    color: var(--pn-orange-hover);
    box-shadow: var(--pn-shadow-sm);
  }

  .table-hint {
    font-size: 12px;
    color: var(--pn-ink-soft);
    margin-bottom: 8px;
  }

  /* Table cells */
  .clickable-row {
    cursor: pointer;
    transition: background 0.14s ease;
  }

  .row-selected td {
    background: var(--pn-orange-mist) !important;
  }

  .row-discrepancy td {
    background: #fff5f5 !important;
  }

  .cell-primary {
    font-weight: 700;
    color: var(--pn-ink);
    line-height: 1.3;
  }

  .cell-sub {
    font-size: 11.5px;
    color: var(--pn-ink-soft);
    margin-top: 2px;
  }

  .cell-soft {
    font-weight: 600;
    color: var(--pn-ink-soft);
  }

  .cell-net {
    font-weight: 800;
    color: var(--pn-green-dark);
  }

  .cell-error {
    color: var(--pn-error);
    font-weight: 700;
  }

  .mono-text {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 12px;
  }

  .sku-code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .pill-mini {
    display: inline-block;
    margin-left: 5px;
    padding: 0 5px;
    font-size: 10.5px;
    font-weight: 700;
    border-radius: 4px;
    background: var(--pn-orange-light);
    color: var(--pn-orange-hover);
  }

  .product-col {
    max-width: 280px;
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

  .match-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11.5px;
    font-weight: 700;
    padding: 3px 9px;
    border-radius: var(--pn-radius-pill);
  }

  .match-pill--ok {
    background: var(--pn-success-bg);
    color: var(--pn-success);
  }

  .match-pill--err {
    background: var(--pn-error-bg);
    color: var(--pn-error);
  }

  .summary-footer td {
    background: var(--pn-cream);
    border-top: 2px solid var(--pn-orange);
  }

  /* Invoice Progress & Filter Pills */
  .invoice-header-bar {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    padding: 14px 16px;
    margin-bottom: 12px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .inv-progress-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 13px;
    margin-bottom: 6px;
  }

  .inv-progress-title {
    font-weight: 700;
    color: var(--pn-ink);
  }

  .inv-progress-num {
    color: var(--pn-ink-soft);
  }

  .inv-progress-track {
    height: 8px;
    border-radius: var(--pn-radius-pill);
    background: var(--pn-line);
    overflow: hidden;
  }

  .inv-progress-fill {
    height: 100%;
    background: var(--pn-green);
    border-radius: var(--pn-radius-pill);
    transition: width 0.25s ease;
  }

  .inv-filter-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }

  .pill-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .filter-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: var(--pn-radius-pill);
    border: 1px solid var(--pn-line-dark);
    background: var(--pn-sidebar-bg);
    color: var(--pn-ink-soft);
    font-family: var(--pn-font-family);
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    transition: all var(--pn-transition);
  }

  .filter-pill span {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    padding: 0 6px;
    border-radius: var(--pn-radius-pill);
    font-size: 11px;
    font-weight: 700;
  }

  .filter-pill.is-active {
    background: var(--pn-orange);
    border-color: var(--pn-orange);
    color: #ffffff;
  }

  .filter-pill.is-active span {
    background: rgba(255, 255, 255, 0.22);
    border-color: transparent;
    color: #ffffff;
  }

  /* Floating Bulk Bar */
  .floating-bulk-bar {
    background: #2b2116;
    color: #ffffff;
    border-radius: var(--pn-radius-lg);
    padding: 10px 16px;
    margin-bottom: 10px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    box-shadow: var(--pn-shadow-md);
  }

  .bulk-left,
  .bulk-right {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .bulk-count {
    font-size: 13px;
  }

  .vat-mini-input {
    width: 72px;
    font-family: var(--pn-font-family);
    font-size: 13px;
    padding: 7px 8px;
    border: 1px solid var(--pn-line-dark);
    border-radius: var(--pn-radius);
    background: var(--pn-paper);
    color: var(--pn-ink);
    outline: none;
  }

  .clear-sel-btn {
    background: transparent;
    border: none;
    color: #e2d5c4;
    font-family: var(--pn-font-family);
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    text-decoration: underline;
  }

  /* Subtle pending indicator (replaces ugly yellow cell background) */
  .pending-dot-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12.5px;
    color: var(--pn-ink-soft);
  }

  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .dot--amber {
    background: var(--pn-orange);
  }

  .stacked-section {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .card-title-inline {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .card-subtitle-inline {
    margin: 3px 0 0;
    font-size: 13px;
    color: var(--pn-ink-soft);
  }

  .empty-state {
    text-align: center;
    padding: 36px 20px;
  }

  .empty-state__title {
    font-size: 16px;
    font-weight: 700;
    color: var(--pn-ink);
    margin-bottom: 6px;
  }

  .empty-state__desc {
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
    padding: 11px 14px;
    border-radius: var(--pn-radius);
    background: var(--pn-cream);
    border: 1px solid var(--pn-line);
    font-size: 13px;
    color: var(--pn-ink);
  }

  .dropzone-box {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 14px 16px;
    border: 1.5px dashed var(--pn-line-dark);
    border-radius: var(--pn-radius-lg);
    background: var(--pn-sidebar-bg);
    cursor: pointer;
    transition: all var(--pn-transition);
  }

  .dropzone-box:hover {
    border-color: var(--pn-orange);
    background: var(--pn-orange-mist);
  }

  .dropzone-title {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .dropzone-sub {
    font-size: 12px;
    color: var(--pn-ink-soft);
  }

  .dropzone-input {
    margin-top: 6px;
    font-size: 12.5px;
  }

  .dropzone-picked {
    margin-top: 4px;
    font-size: 12.5px;
    font-weight: 700;
    color: var(--pn-green-dark);
  }

  .form-grid-2 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 12px;
  }
</style>
