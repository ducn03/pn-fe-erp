<script lang="ts">
  import { goto } from '$app/navigation';
  import {
    Badge,
    Button,
    Card,
    Input,
    Select,
    Table,
    toast,
    BADGE_VARIANTS,
    BUTTON_SIZES,
    BUTTON_VARIANTS,
    CARD_ACCENTS,
    type SelectOption
  } from '$ui';
  import { PermissionCode, UI_CONSTANTS } from '$core/constants';
  import { authStore } from '$core/stores';
  import { DateHelper, getErrorMessage, StringHelper } from '$core/utils';
  import { AccessDenied } from '$features/auth';
  import { AppPageHeader } from '$features/navigation';
  import {
    EcommerceChannel,
    formatDecimal,
    formatVnd,
    getInvoices,
    getReconcileBadgeVariant,
    getReconciliation,
    ReconcileStatus,
    TaxBasis,
    updateInvoice,
    type InvoiceRow,
    type ReconciliationRow
  } from '$features/ecommerce';

  interface Props {
    data: { orderRecordId: string };
  }

  let { data }: Props = $props();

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

  let loading = $state(false);
  let allRows = $state<ReconciliationRow[]>([]);
  let allInvoices = $state<InvoiceRow[]>([]);

  // Invoice form state
  let saving = $state(false);
  let buyerName = $state('');
  let buyerAddress = $state('');
  let buyerTaxCode = $state('');
  let buyerVerified = $state(false);
  let taxBasis = $state<string>(TaxBasis.VAT_INCLUDED);
  let vatPercent = $state('8');
  let invoiceDate = $state('');
  let invoiceNumber = $state('');
  let invoiceNote = $state('');

  const taxBasisOptions: SelectOption[] = [
    { value: TaxBasis.VAT_INCLUDED, label: 'Đã gồm VAT (bóc ngược từ giá bán)' },
    { value: TaxBasis.VAT_EXCLUDED, label: 'Chưa gồm VAT (cộng thêm thuế)' },
    { value: TaxBasis.NO_VAT, label: 'Không tính VAT (0%)' }
  ];

  let targetRecordId = $derived(Number(data.orderRecordId));

  let orderLines = $derived(
    allRows.filter((r) => r.orderRecordId === targetRecordId)
  );

  let primaryRow = $derived.by((): ReconciliationRow | null => {
    if (orderLines.length === 0) {
      return null;
    }
    const first = orderLines.find((r) => r.firstLineOfOrder);
    if (first) {
      return first;
    }
    return orderLines[0];
  });

  let invoiceRow = $derived.by((): InvoiceRow | null => {
    const found = allInvoices.find((i) => i.orderRecordId === targetRecordId);
    if (found) {
      return found;
    }
    return null;
  });

  // Order sequence for Prev / Next full-page navigation
  let uniqueOrderIds = $derived.by(() => {
    const ids: number[] = [];
    for (const r of allRows) {
      if (!ids.includes(r.orderRecordId)) {
        ids.push(r.orderRecordId);
      }
    }
    return ids;
  });

  let currentOrderPos = $derived(uniqueOrderIds.indexOf(targetRecordId));
  let prevOrderRecordId = $derived.by((): number | null => {
    if (currentOrderPos > 0) {
      return uniqueOrderIds[currentOrderPos - 1];
    }
    return null;
  });
  let nextOrderRecordId = $derived.by((): number | null => {
    if (currentOrderPos >= 0 && currentOrderPos < uniqueOrderIds.length - 1) {
      return uniqueOrderIds[currentOrderPos + 1];
    }
    return null;
  });

  // Aggregated order-level financial totals across SKU lines
  let orderTotals = $derived.by(() => {
    let quantity = 0;
    let originalPrice = 0;
    let sellerDiscount = 0;
    let platformVoucher = 0;
    let paymentDiscount = 0;
    let afterDiscount = 0;
    let buyerPaid = 0;
    let shippingFeeBuyer = 0;

    for (const line of orderLines) {
      quantity += line.quantity || 0;
      originalPrice += line.originalPrice || 0;
      sellerDiscount += line.sellerDiscount || 0;
      platformVoucher += line.platformVoucher || 0;
      paymentDiscount += line.paymentDiscount || 0;
      afterDiscount += line.afterDiscountPrice || 0;
      buyerPaid += line.buyerPaid || 0;
      if (line.firstLineOfOrder) {
        shippingFeeBuyer = line.shippingFeeBuyer || 0;
      }
    }

    return {
      quantity,
      originalPrice,
      sellerDiscount,
      platformVoucher,
      paymentDiscount,
      totalDiscount: sellerDiscount + platformVoucher + paymentDiscount,
      afterDiscount,
      buyerPaid,
      shippingFeeBuyer,
      netPlatformFee: primaryRow?.netPlatformFee,
      settlementAmount: primaryRow?.settlementAmount,
      priceDiff: primaryRow?.priceDiff,
      settlementDiff: primaryRow?.settlementDiff
    };
  });

  let isCancelled = $derived(
    primaryRow !== null &&
      (primaryRow.reconcileStatus === ReconcileStatus.CANCELLED_REFUNDED ||
        primaryRow.reconcileStatus === ReconcileStatus.CANCELLED_NO_INCOME)
  );

  let headerTitle = $derived.by(() => {
    if (!primaryRow) {
      return `Đơn hàng #${data.orderRecordId}`;
    }
    return `Đối chiếu — Đơn ${primaryRow.orderId}`;
  });

  let headerSubtitle = $derived.by(() => {
    if (!primaryRow) {
      return 'Chi tiết đối chiếu và lập hóa đơn sàn TikTok Shop';
    }
    let posText = '';
    if (currentOrderPos >= 0 && uniqueOrderIds.length > 0) {
      posText = `Đơn ${currentOrderPos + 1}/${uniqueOrderIds.length} • `;
    }
    return `${posText}Ngày giao: ${DateHelper.formatDate(primaryRow.deliveredDate)} • ${primaryRow.sourceTraceLabel}`;
  });

  let leafLabel = $derived.by(() => {
    if (primaryRow) {
      return `Đơn ${primaryRow.orderId}`;
    }
    return `#${data.orderRecordId}`;
  });

  function syncInvoiceForm(inv: InvoiceRow | null) {
    if (!inv) {
      buyerName = '';
      buyerAddress = '';
      buyerTaxCode = '';
      buyerVerified = false;
      taxBasis = TaxBasis.VAT_INCLUDED;
      vatPercent = '8';
      invoiceDate = '';
      invoiceNumber = '';
      invoiceNote = '';
      return;
    }
    buyerName = inv.buyerInvoiceName || '';
    buyerAddress = inv.buyerInvoiceAddress || '';
    buyerTaxCode = inv.buyerTaxCode || '';
    buyerVerified = inv.buyerVerified;
    taxBasis = inv.taxBasis || TaxBasis.VAT_INCLUDED;
    if (inv.vatRate !== null && inv.vatRate !== undefined) {
      vatPercent = String(Math.round(inv.vatRate * 10000) / 100);
    } else {
      vatPercent = '8';
    }
    invoiceDate = inv.invoiceDate || '';
    invoiceNumber = inv.invoiceNumber || '';
    invoiceNote = inv.invoiceNote || '';
  }

  $effect(() => {
    syncInvoiceForm(invoiceRow);
  });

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

  let liveTaxPreview = $derived.by(() => {
    if (!invoiceRow) {
      return { unitBeforeVat: 0, beforeVat: 0, vatAmount: 0, total: 0 };
    }
    const refPrice = invoiceRow.referencePriceAfterSellerDiscount || 0;
    const qty = Math.max(invoiceRow.quantity || 1, 1);

    if (taxBasis === TaxBasis.NO_VAT) {
      const rounded = Math.round(refPrice);
      return {
        unitBeforeVat: Math.round((rounded / qty) * 100) / 100,
        beforeVat: rounded,
        vatAmount: 0,
        total: rounded
      };
    }

    const rate = parsePercentToDecimal(vatPercent);
    if (rate === null) {
      return { unitBeforeVat: 0, beforeVat: 0, vatAmount: 0, total: 0 };
    }

    if (taxBasis === TaxBasis.VAT_INCLUDED) {
      const beforeVat = Math.round(refPrice / (1 + rate));
      const vatAmount = Math.round(refPrice - beforeVat);
      return {
        unitBeforeVat: Math.round((beforeVat / qty) * 100) / 100,
        beforeVat,
        vatAmount,
        total: beforeVat + vatAmount
      };
    }

    const beforeVat = Math.round(refPrice);
    const vatAmount = Math.round(beforeVat * rate);
    return {
      unitBeforeVat: Math.round((beforeVat / qty) * 100) / 100,
      beforeVat,
      vatAmount,
      total: beforeVat + vatAmount
    };
  });

  function isNonZero(val?: number | null): boolean {
    return val !== null && val !== undefined && Math.abs(val) > 0.001;
  }

  function applyRetailPreset() {
    buyerName = 'Khách lẻ không lấy hóa đơn';
    buyerVerified = true;
  }

  function applyTaxPreset(basis: string, pct: string) {
    taxBasis = basis;
    vatPercent = pct;
  }

  function setTodayDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    invoiceDate = `${y}-${m}-${d}`;
  }

  async function loadOrderData() {
    if (!canView) {
      return;
    }
    loading = true;
    try {
      const [reconRes, invRes] = await Promise.all([
        getReconciliation({ channel: EcommerceChannel.TIKTOK_SHOP }),
        getInvoices({ channel: EcommerceChannel.TIKTOK_SHOP })
      ]);
      allRows = reconRes.rows || [];
      allInvoices = invRes || [];
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể tải dữ liệu chi tiết đơn hàng'));
    } finally {
      loading = false;
    }
  }

  async function handleSaveInvoice(goNext: boolean) {
    if (!invoiceRow || !canManage) {
      return;
    }
    saving = true;
    try {
      let rateDecimal: number | null = parsePercentToDecimal(vatPercent);
      if (taxBasis === TaxBasis.NO_VAT) {
        rateDecimal = 0;
      }
      const updated = await updateInvoice(invoiceRow.orderRecordId, {
        buyerInvoiceName: StringHelper.trim(buyerName),
        buyerInvoiceAddress: StringHelper.trim(buyerAddress),
        buyerTaxCode: StringHelper.trim(buyerTaxCode),
        buyerVerified,
        taxBasis,
        vatRate: rateDecimal,
        invoiceDate: StringHelper.trimToNull(invoiceDate),
        invoiceNumber: StringHelper.trim(invoiceNumber),
        invoiceNote: StringHelper.trim(invoiceNote)
      });
      allInvoices = allInvoices.map((row) => {
        if (row.orderRecordId === updated.orderRecordId) {
          return updated;
        }
        return row;
      });
      toast.success(`Đã lưu thông tin hóa đơn cho đơn ${updated.orderId}`);
      if (goNext && nextOrderRecordId !== null) {
        goto(`/ecommerce/${nextOrderRecordId}`);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể lưu hóa đơn'));
    } finally {
      saving = false;
    }
  }

  $effect(() => {
    if (canView && allRows.length === 0 && !loading) {
      loadOrderData();
    }
  });
</script>

<svelte:head>
  <title>{headerTitle} | Premier Nuts ERP</title>
</svelte:head>

{#if !canView}
  <AccessDenied requiredPermission={PermissionCode.ECOMMERCE_VIEW} />
{:else}
  <div class="order-detail-page">
    <AppPageHeader title={headerTitle} subtitle={headerSubtitle} {leafLabel}>
      {#snippet actions()}
        <Button
          variant={BUTTON_VARIANTS.OUTLINE}
          size={BUTTON_SIZES.SM}
          onclick={() => goto('/ecommerce')}
        >
          ← Danh sách đối chiếu
        </Button>
        <Button
          variant={BUTTON_VARIANTS.OUTLINE}
          size={BUTTON_SIZES.SM}
          disabled={prevOrderRecordId === null}
          onclick={() => {
            if (prevOrderRecordId !== null) {
              goto(`/ecommerce/${prevOrderRecordId}`);
            }
          }}
        >
          ← Đơn trước
        </Button>
        <Button
          variant={BUTTON_VARIANTS.OUTLINE}
          size={BUTTON_SIZES.SM}
          disabled={nextOrderRecordId === null}
          onclick={() => {
            if (nextOrderRecordId !== null) {
              goto(`/ecommerce/${nextOrderRecordId}`);
            }
          }}
        >
          Đơn sau →
        </Button>
        <Button
          variant={BUTTON_VARIANTS.OUTLINE}
          size={BUTTON_SIZES.SM}
          loading={loading}
          onclick={loadOrderData}
        >
          Làm mới
        </Button>
      {/snippet}
    </AppPageHeader>

    {#if loading && !primaryRow}
      <Card>
        <div class="state-box">Đang tải chi tiết đơn hàng...</div>
      </Card>
    {:else if !primaryRow}
      <Card>
        <div class="state-box">
          <p>Không tìm thấy đơn hàng với mã bản ghi <strong>#{data.orderRecordId}</strong>.</p>
          <Button variant={BUTTON_VARIANTS.PRIMARY} size={BUTTON_SIZES.SM} onclick={() => goto('/ecommerce')}>
            Quay về danh sách đối chiếu
          </Button>
        </div>
      </Card>
    {:else}
      <!-- 1. Executive KPI Strip for this Order -->
      <div class="order-kpi-grid">
        <div class="okpi-card">
          <div class="okpi-top">
            <span class="okpi-label">Trạng thái &amp; Đối chiếu</span>
            <Badge variant={getReconcileBadgeVariant(primaryRow.reconcileStatus)}>
              {primaryRow.sourceStatusLabel}
            </Badge>
          </div>
          {#if primaryRow.hasDiscrepancy}
            <div class="okpi-audit okpi-audit--err">⚠ Có chênh lệch đối chiếu</div>
          {:else}
            <div class="okpi-audit okpi-audit--ok">✓ Khớp 100% (0 đ lệch)</div>
          {/if}
          <div class="okpi-sub">Nguồn: <strong>{primaryRow.sourceTraceLabel}</strong> · {orderLines.length} dòng SKU</div>
        </div>

        <div class="okpi-card">
          <span class="okpi-label">Giá trị sau chiết khấu</span>
          <div class="okpi-val">{formatVnd(orderTotals.afterDiscount)} đ</div>
          <div class="okpi-sub">
            Giá gốc: {formatVnd(orderTotals.originalPrice)} đ · Giảm: {formatVnd(orderTotals.totalDiscount)} đ
          </div>
        </div>

        <div class="okpi-card">
          <span class="okpi-label">Khách thanh toán &amp; Phí sàn</span>
          <div class="okpi-val">{formatVnd(orderTotals.buyerPaid)} đ</div>
          <div class="okpi-sub">
            Ship khách trả: {formatVnd(orderTotals.shippingFeeBuyer)} đ · Phí sàn ròng: {formatVnd(orderTotals.netPlatformFee)} đ
          </div>
        </div>

        <div class="okpi-card okpi-card--net">
          <span class="okpi-label">Tiền quyết toán thực nhận</span>
          <div class="okpi-val okpi-val--net">{formatVnd(orderTotals.settlementAmount)} đ</div>
          <div class="okpi-sub">
            Ngày giao: <strong>{DateHelper.formatDate(primaryRow.deliveredDate)}</strong> · Tổng SL: <strong>{orderTotals.quantity}</strong>
          </div>
        </div>
      </div>

      <!-- 2. Full-Width SKU Line Items Table -->
      <Card
        title={`Chi tiết sản phẩm trong đơn (${orderLines.length} dòng · Tổng SL: ${orderTotals.quantity})`}
        subtitle="Hiển thị đầy đủ từng dòng SKU đã chuẩn hóa theo bảng ánh xạ Premier Nuts"
        accent={CARD_ACCENTS.ORANGE}
      >
        <Table compact={true}>
          <thead>
            <tr>
              <th class="col-center">Dòng</th>
              <th>Sản phẩm chuẩn</th>
              <th>Mã chuẩn / SKU sàn</th>
              <th class="col-right">SL</th>
              <th>ĐVT</th>
              <th class="col-right">Giá gốc</th>
              <th class="col-right">GG người bán</th>
              <th class="col-right">Voucher sàn</th>
              <th class="col-right">GG thanh toán</th>
              <th class="col-right">Sau chiết khấu</th>
              <th class="col-right">Khách trả</th>
            </tr>
          </thead>
          <tbody>
            {#each orderLines as line, idx (`line-${line.itemId || idx}`)}
              <tr>
                <td class="col-center">{idx + 1}</td>
                <td class="strong-cell">{line.productName}</td>
                <td class="mono-text">
                  {line.canonicalCode || UI_CONSTANTS.EMPTY_PLACEHOLDER}
                  {#if line.sellerSku}
                    <span class="sub-sku">({line.sellerSku})</span>
                  {/if}
                </td>
                <td class="col-right strong-cell">{line.quantity}</td>
                <td>{line.unit}</td>
                <td class="col-right">{formatVnd(line.originalPrice)} đ</td>
                <td class="col-right">{formatVnd(line.sellerDiscount)} đ</td>
                <td class="col-right">{formatVnd(line.platformVoucher)} đ</td>
                <td class="col-right">{formatVnd(line.paymentDiscount)} đ</td>
                <td class="col-right strong-cell">{formatVnd(line.afterDiscountPrice)} đ</td>
                <td class="col-right strong-cell">{formatVnd(line.buyerPaid)} đ</td>
              </tr>
            {/each}
          </tbody>
        </Table>
      </Card>

      <!-- 3. Spacious 2-Column Workspace: Left Waterfall Audit | Right Invoice & VAT Editor -->
      <div class="detail-workspace-grid">
        <!-- LEFT COLUMN: RECONCILIATION WATERFALL & FORMULA AUDIT -->
        <Card
          title="Bóc tách dòng tiền & Kiểm toán đối chiếu"
          subtitle="Đối soát chi tiết giữa file Tất cả đơn hàng (OrderSKUList) và báo cáo Income TikTok"
        >
          <div class="waterfall-panel">
            <div class="wf-row">
              <span>Giá gốc niêm yết (G)</span>
              <span class="wf-val">{formatVnd(orderTotals.originalPrice)} đ</span>
            </div>
            <div class="wf-row wf-row--sub">
              <span>− Giảm giá của người bán (H)</span>
              <span class="wf-val">{formatVnd(orderTotals.sellerDiscount)} đ</span>
            </div>
            <div class="wf-row wf-row--sub">
              <span>− Voucher trợ giá sàn TikTok (I)</span>
              <span class="wf-val">{formatVnd(orderTotals.platformVoucher)} đ</span>
            </div>
            <div class="wf-row wf-row--sub">
              <span>− Giảm giá phương thức thanh toán (J)</span>
              <span class="wf-val">{formatVnd(orderTotals.paymentDiscount)} đ</span>
            </div>
            <div class="wf-row wf-row--highlight">
              <span>= Giá trị sau chiết khấu (K = G − H − I − J)</span>
              <span class="wf-val">{formatVnd(orderTotals.afterDiscount)} đ</span>
            </div>
            <div class="wf-row wf-row--sub">
              <span>+ Phí vận chuyển khách trả</span>
              <span class="wf-val">{formatVnd(orderTotals.shippingFeeBuyer)} đ</span>
            </div>
            <div class="wf-row">
              <span><strong>Tổng tiền khách hàng thanh toán (L)</strong></span>
              <span class="wf-val"><strong>{formatVnd(orderTotals.buyerPaid)} đ</strong></span>
            </div>

            <div class="wf-divider"></div>

            <div class="wf-row wf-row--sub">
              <span>− Tổng phí sàn ròng (M = −Tổng phí Income)</span>
              <span class="wf-val">{formatVnd(orderTotals.netPlatformFee)} đ</span>
            </div>
            <div class="wf-row wf-row--net">
              <span>= Tiền quyết toán thực nhận về ví (N)</span>
              <span class="wf-val">{formatVnd(orderTotals.settlementAmount)} đ</span>
            </div>
          </div>

          <div class="formula-audit-grid">
            <div class="audit-box" class:audit-box--err={isNonZero(orderTotals.priceDiff)}>
              <span class="audit-box__label">Chênh lệch giá bán (Cột O)</span>
              <strong class="audit-box__val">{formatVnd(orderTotals.priceDiff)} đ</strong>
              <span class="audit-box__formula">K + Ship − L</span>
            </div>
            <div class="audit-box" class:audit-box--err={isNonZero(orderTotals.settlementDiff)}>
              <span class="audit-box__label">Chênh lệch quyết toán (Cột P)</span>
              <strong class="audit-box__val">{formatVnd(orderTotals.settlementDiff)} đ</strong>
              <span class="audit-box__formula">G − H − Hoàn − M − N</span>
            </div>
          </div>
        </Card>

        <!-- RIGHT COLUMN: FULL INVOICE & VAT EDITOR -->
        <Card accent={CARD_ACCENTS.GREEN}>
          {#snippet header()}
            <div>
              <h3 class="inv-card-title">Lập hóa đơn &amp; Thuế VAT cho đơn này</h3>
              <p class="inv-card-sub">
                Dữ liệu nhập ở đây được bảo toàn tuyệt đối khi nhập file Excel TikTok định kỳ mới
              </p>
            </div>
            {#if invoiceRow}
              {#if invoiceRow.pendingAction === 'Hoàn tất'}
                <Badge variant={BADGE_VARIANTS.SUCCESS}>✓ Hoàn tất</Badge>
              {:else}
                <Badge variant={BADGE_VARIANTS.WARNING}>{invoiceRow.pendingAction}</Badge>
              {/if}
            {/if}
          {/snippet}

          {#if isCancelled || !invoiceRow}
            <div class="cancelled-invoice-box">
              <strong>Đơn hàng không thuộc diện lập hóa đơn</strong>
              <p>Đơn hàng ở trạng thái hủy / hoàn tiền nên không phát sinh doanh thu xuất hóa đơn.</p>
            </div>
          {:else}
            <div class="inv-editor-body">
              {#if canManage}
                <div class="preset-bar">
                  <span class="preset-label">Chọn nhanh 1 chạm:</span>
                  <div class="preset-chips">
                    <button type="button" class="preset-chip" onclick={applyRetailPreset}>
                      + Khách lẻ không lấy HĐ
                    </button>
                    <button
                      type="button"
                      class="preset-chip"
                      onclick={() => applyTaxPreset(TaxBasis.VAT_INCLUDED, '8')}
                    >
                      VAT 8% (gồm thuế)
                    </button>
                    <button
                      type="button"
                      class="preset-chip"
                      onclick={() => applyTaxPreset(TaxBasis.VAT_INCLUDED, '10')}
                    >
                      VAT 10% (gồm thuế)
                    </button>
                    <button
                      type="button"
                      class="preset-chip"
                      onclick={() => applyTaxPreset(TaxBasis.VAT_EXCLUDED, '8')}
                    >
                      VAT 8% (chưa thuế)
                    </button>
                    <button
                      type="button"
                      class="preset-chip"
                      onclick={() => applyTaxPreset(TaxBasis.NO_VAT, '0')}
                    >
                      Không VAT (0%)
                    </button>
                  </div>
                </div>
              {/if}

              <!-- Live VAT Preview -->
              <div class="vat-live-grid">
                <div class="vat-box">
                  <span>Đơn giá trước VAT</span>
                  <strong>{formatDecimal(liveTaxPreview.unitBeforeVat)}</strong>
                </div>
                <div class="vat-box">
                  <span>Tiền trước VAT</span>
                  <strong>{formatVnd(liveTaxPreview.beforeVat)} đ</strong>
                </div>
                <div class="vat-box">
                  <span>Tiền thuế VAT</span>
                  <strong>{formatVnd(liveTaxPreview.vatAmount)} đ</strong>
                </div>
                <div class="vat-box vat-box--total">
                  <span>Tổng tiền HĐ</span>
                  <strong>{formatVnd(liveTaxPreview.total)} đ</strong>
                </div>
              </div>

              <div class="form-grid-2">
                <Input
                  label="Tên người mua trên hóa đơn"
                  bind:value={buyerName}
                  disabled={!canManage}
                  placeholder="Khách lẻ không lấy hóa đơn..."
                />
                <Input
                  label="Mã số thuế (nếu xuất công ty)"
                  bind:value={buyerTaxCode}
                  disabled={!canManage}
                  placeholder="VD: 0312345678"
                />
              </div>

              <Input
                label="Địa chỉ xuất hóa đơn"
                bind:value={buyerAddress}
                disabled={!canManage}
                placeholder="Nhập địa chỉ người mua..."
              />

              <label class="verify-row">
                <input type="checkbox" bind:checked={buyerVerified} disabled={!canManage} />
                <span>Đã xác nhận thông tin người mua hợp lệ</span>
              </label>

              <div class="form-grid-2">
                <Select
                  label="Cơ sở tính thuế VAT"
                  options={taxBasisOptions}
                  bind:value={taxBasis}
                  disabled={!canManage}
                />
                <Input
                  label="Thuế suất VAT (%)"
                  bind:value={vatPercent}
                  placeholder="8 hoặc 10"
                  disabled={!canManage || taxBasis === TaxBasis.NO_VAT}
                />
              </div>

              <div class="form-grid-2">
                <Input
                  label="Số hóa đơn điện tử"
                  bind:value={invoiceNumber}
                  disabled={!canManage}
                  placeholder="VD: 0000125"
                />
                <div class="date-wrap">
                  <Input
                    label="Ngày xuất hóa đơn"
                    type="date"
                    bind:value={invoiceDate}
                    disabled={!canManage}
                  />
                  {#if canManage}
                    <button type="button" class="today-btn" onclick={setTodayDate}>Hôm nay</button>
                  {/if}
                </div>
              </div>

              <Input
                label="Ghi chú kế toán"
                bind:value={invoiceNote}
                disabled={!canManage}
                placeholder="Ghi chú nội bộ..."
              />

              {#if canManage}
                <div class="inv-save-row">
                  <Button
                    variant={BUTTON_VARIANTS.OUTLINE}
                    size={BUTTON_SIZES.SM}
                    loading={saving}
                    onclick={() => handleSaveInvoice(false)}
                  >
                    Lưu thông tin hóa đơn
                  </Button>
                  {#if nextOrderRecordId !== null}
                    <Button
                      variant={BUTTON_VARIANTS.PRIMARY}
                      size={BUTTON_SIZES.SM}
                      loading={saving}
                      onclick={() => handleSaveInvoice(true)}
                    >
                      Lưu &amp; Sang đơn tiếp theo →
                    </Button>
                  {/if}
                </div>
              {/if}
            </div>
          {/if}
        </Card>
      </div>
    {/if}
  </div>
{/if}

<style>
  .order-detail-page {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .state-box {
    text-align: center;
    padding: 40px 20px;
    color: var(--pn-ink-soft);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }

  .order-kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 14px;
  }

  .okpi-card {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    padding: 15px 18px;
    display: flex;
    flex-direction: column;
    gap: 5px;
    box-shadow: var(--pn-shadow-sm);
  }

  .okpi-card--net {
    border-left: 4px solid var(--pn-green);
    background: linear-gradient(135deg, #ffffff 0%, #f7fcf0 100%);
  }

  .okpi-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .okpi-label {
    font-size: 11.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--pn-ink-soft);
  }

  .okpi-val {
    font-size: 23px;
    font-weight: 800;
    color: var(--pn-ink);
    font-feature-settings: 'tnum';
  }

  .okpi-val--net {
    color: var(--pn-green-dark);
  }

  .okpi-audit {
    font-size: 15px;
    font-weight: 800;
  }

  .okpi-audit--ok {
    color: var(--pn-success);
  }

  .okpi-audit--err {
    color: var(--pn-error);
  }

  .okpi-sub {
    font-size: 12px;
    color: var(--pn-ink-soft);
  }

  .col-center {
    text-align: center;
  }

  .col-right {
    text-align: right;
    font-feature-settings: 'tnum';
    white-space: nowrap;
  }

  .strong-cell {
    font-weight: 700;
  }

  .mono-text {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 12.5px;
  }

  .sub-sku {
    color: var(--pn-ink-soft);
    margin-left: 4px;
  }

  /* 2-Column Spacious Workspace */
  .detail-workspace-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
    gap: 18px;
    align-items: start;
  }

  @media (max-width: 1100px) {
    .detail-workspace-grid {
      grid-template-columns: 1fr;
    }
  }

  .waterfall-panel {
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .wf-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 14px;
    color: var(--pn-ink);
  }

  .wf-row--sub {
    padding-left: 12px;
    font-size: 13.5px;
    color: var(--pn-ink-soft);
  }

  .wf-row--highlight {
    background: var(--pn-sidebar-bg);
    padding: 9px 12px;
    border-radius: var(--pn-radius);
    font-weight: 700;
  }

  .wf-row--net {
    background: var(--pn-green-mist);
    color: var(--pn-green-dark);
    padding: 11px 14px;
    border-radius: var(--pn-radius);
    font-weight: 800;
    font-size: 15.5px;
  }

  .wf-val {
    font-feature-settings: 'tnum';
  }

  .wf-divider {
    height: 1px;
    background: var(--pn-line);
    margin: 6px 0;
  }

  .formula-audit-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin-top: 18px;
    padding-top: 16px;
    border-top: 1px dashed var(--pn-line);
  }

  .audit-box {
    background: var(--pn-success-bg);
    border: 1px solid var(--pn-success-border);
    border-radius: var(--pn-radius);
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .audit-box--err {
    background: var(--pn-error-bg);
    border-color: var(--pn-error-border);
  }

  .audit-box__label {
    font-size: 12px;
    color: var(--pn-ink-soft);
  }

  .audit-box__val {
    font-size: 17px;
    font-weight: 800;
    color: var(--pn-success);
    font-feature-settings: 'tnum';
  }

  .audit-box--err .audit-box__val {
    color: var(--pn-error);
  }

  .audit-box__formula {
    font-size: 11.5px;
    color: var(--pn-ink-soft);
  }

  /* Invoice Editor Card */
  .inv-card-title {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .inv-card-sub {
    margin: 3px 0 0;
    font-size: 12.5px;
    color: var(--pn-ink-soft);
  }

  .cancelled-invoice-box {
    padding: 20px;
    border-radius: var(--pn-radius);
    background: var(--pn-sidebar-bg);
    border: 1px dashed var(--pn-line-dark);
    color: var(--pn-ink-soft);
    font-size: 13.5px;
  }

  .cancelled-invoice-box strong {
    display: block;
    color: var(--pn-ink);
    margin-bottom: 4px;
  }

  .cancelled-invoice-box p {
    margin: 0;
  }

  .inv-editor-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .preset-bar {
    background: var(--pn-orange-mist);
    border: 1px solid var(--pn-orange-light);
    border-radius: var(--pn-radius);
    padding: 11px 14px;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .preset-label {
    font-size: 12px;
    font-weight: 700;
    color: var(--pn-orange-hover);
  }

  .preset-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .preset-chip {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line-dark);
    color: var(--pn-ink);
    border-radius: var(--pn-radius-pill);
    padding: 5px 11px;
    font-family: var(--pn-font-family);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: all var(--pn-transition);
  }

  .preset-chip:hover {
    border-color: var(--pn-orange);
    color: var(--pn-orange-hover);
  }

  .vat-live-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
  }

  @media (max-width: 640px) {
    .vat-live-grid {
      grid-template-columns: repeat(2, 1fr);
    }
  }

  .vat-box {
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius);
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .vat-box span {
    font-size: 11.5px;
    color: var(--pn-ink-soft);
  }

  .vat-box strong {
    font-size: 14.5px;
    font-weight: 800;
    color: var(--pn-ink);
    font-feature-settings: 'tnum';
  }

  .vat-box--total {
    background: var(--pn-green-mist);
    border-color: var(--pn-green);
  }

  .vat-box--total strong {
    color: var(--pn-green-dark);
  }

  .form-grid-2 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 12px;
  }

  .verify-row {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--pn-ink);
    cursor: pointer;
  }

  .date-wrap {
    position: relative;
  }

  .today-btn {
    position: absolute;
    top: 0;
    right: 0;
    background: transparent;
    border: none;
    color: var(--pn-orange);
    font-family: var(--pn-font-family);
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    padding: 0;
  }

  .today-btn:hover {
    text-decoration: underline;
  }

  .inv-save-row {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    padding-top: 8px;
    border-top: 1px solid var(--pn-line);
  }
</style>
