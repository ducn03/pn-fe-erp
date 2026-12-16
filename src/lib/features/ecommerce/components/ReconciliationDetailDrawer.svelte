<script lang="ts">
  import { goto } from '$app/navigation';
  import {
    Badge,
    Button,
    Drawer,
    BUTTON_SIZES,
    BUTTON_VARIANTS
  } from '$ui';
  import { UI_CONSTANTS } from '$core/constants';
  import { DateHelper } from '$core/utils';
  import { ReconcileStatus, type ReconciliationRow } from '../ecommerce.types';
  import { formatVnd, getReconcileBadgeVariant } from '../ecommerce.utils';

  interface Props {
    open?: boolean;
    row: ReconciliationRow | null;
    onOpenInvoice?: (orderRecordId: number) => void;
  }

  let { open = $bindable(false), row, onOpenInvoice }: Props = $props();

  let drawerTitle = $derived.by(() => {
    if (!row) {
      return 'Chi tiết đối chiếu';
    }
    return `Đối chiếu — Đơn ${row.orderId}`;
  });

  let drawerSubtitle = $derived.by(() => {
    if (!row) {
      return undefined;
    }
    return `Ngày giao: ${DateHelper.formatDate(row.deliveredDate)} • ${row.sourceTraceLabel}`;
  });

  let isInvoiceEligible = $derived(
    row !== null &&
      row.reconcileStatus !== ReconcileStatus.CANCELLED_REFUNDED &&
      row.reconcileStatus !== ReconcileStatus.CANCELLED_NO_INCOME
  );

  function isNonZero(val?: number | null): boolean {
    return val !== null && val !== undefined && Math.abs(val) > 0.001;
  }
</script>

<Drawer bind:open title={drawerTitle} subtitle={drawerSubtitle} size="lg">
  {#snippet headerExtra()}
    {#if row}
      <Button
        variant={BUTTON_VARIANTS.OUTLINE}
        size={BUTTON_SIZES.SM}
        onclick={() => {
          const targetId = row.orderRecordId;
          open = false;
          goto(`/ecommerce/${targetId}`);
        }}
      >
        Mở toàn trang ↗
      </Button>
      <Badge variant={getReconcileBadgeVariant(row.reconcileStatus)}>
        {row.sourceStatusLabel}
      </Badge>
    {/if}
  {/snippet}

  {#if row}
    <div class="recon-drawer">
      <!-- Audit Banner -->
      {#if row.hasDiscrepancy}
        <div class="audit-banner audit-banner--error">
          <strong>⚠ Phát hiện chênh lệch đối chiếu</strong>
          <span>
            Lệch giá: {formatVnd(row.priceDiff)} đ • Lệch quyết toán: {formatVnd(row.settlementDiff)} đ
          </span>
        </div>
      {:else}
        <div class="audit-banner audit-banner--ok">
          <strong>✓ Đối chiếu khớp 100% (0 đ chênh lệch)</strong>
          <span>Số liệu giữa file Đơn hàng và file Income hoàn toàn trùng khớp.</span>
        </div>
      {/if}

      <!-- Product Summary -->
      <div class="detail-card">
        <div class="card-heading">Thông tin dòng sản phẩm</div>
        <div class="product-title">{row.productName}</div>
        <div class="meta-pills">
          {#if row.canonicalCode}
            <span class="meta-pill">Mã chuẩn: <strong>{row.canonicalCode}</strong></span>
          {/if}
          {#if row.sellerSku}
            <span class="meta-pill">SKU sàn: <strong>{row.sellerSku}</strong></span>
          {/if}
          <span class="meta-pill">SL: <strong>{row.quantity} {row.unit}</strong></span>
        </div>
      </div>

      <!-- Financial Waterfall -->
      <div class="detail-card">
        <div class="card-heading">Bóc tách dòng tiền đơn hàng</div>
        <div class="waterfall-list">
          <div class="wf-row">
            <span>Giá gốc niêm yết</span>
            <span class="wf-val">{formatVnd(row.originalPrice)} đ</span>
          </div>
          <div class="wf-row wf-row--sub">
            <span>− Giảm giá người bán</span>
            <span class="wf-val">{formatVnd(row.sellerDiscount)} đ</span>
          </div>
          <div class="wf-row wf-row--sub">
            <span>− Voucher sàn TikTok</span>
            <span class="wf-val">{formatVnd(row.platformVoucher)} đ</span>
          </div>
          <div class="wf-row wf-row--sub">
            <span>− Giảm giá thanh toán</span>
            <span class="wf-val">{formatVnd(row.paymentDiscount)} đ</span>
          </div>
          <div class="wf-row wf-row--highlight">
            <span>= Giá trị sau chiết khấu</span>
            <span class="wf-val">{formatVnd(row.afterDiscountPrice)} đ</span>
          </div>
          <div class="wf-row wf-row--sub">
            <span>+ Phí vận chuyển khách trả</span>
            <span class="wf-val">{formatVnd(row.shippingFeeBuyer)} đ</span>
          </div>
          <div class="wf-row">
            <span><strong>Tổng khách thanh toán</strong></span>
            <span class="wf-val"><strong>{formatVnd(row.buyerPaid)} đ</strong></span>
          </div>
          <div class="wf-divider"></div>
          <div class="wf-row wf-row--sub">
            <span>− Tổng phí sàn ròng (từ Income)</span>
            <span class="wf-val">{formatVnd(row.netPlatformFee)} đ</span>
          </div>
          <div class="wf-row wf-row--net">
            <span>= Tiền quyết toán thực nhận</span>
            <span class="wf-val">{formatVnd(row.settlementAmount)} đ</span>
          </div>
        </div>
      </div>

      <!-- Discrepancy Audit -->
      <div class="detail-card">
        <div class="card-heading">Kiểm tra công thức đối chiếu</div>
        <div class="audit-grid">
          <div class="audit-cell">
            <span class="audit-cell__label">Chênh lệch giá (O)</span>
            <span class="audit-cell__val" class:is-err={isNonZero(row.priceDiff)}>
              {formatVnd(row.priceDiff)} đ
            </span>
          </div>
          <div class="audit-cell">
            <span class="audit-cell__label">Chênh lệch quyết toán (P)</span>
            <span class="audit-cell__val" class:is-err={isNonZero(row.settlementDiff)}>
              {formatVnd(row.settlementDiff)} đ
            </span>
          </div>
        </div>
        <div class="trace-footer">
          <span>Nguồn truy vết:</span>
          <strong>{row.sourceTraceLabel || UI_CONSTANTS.EMPTY_PLACEHOLDER}</strong>
        </div>
      </div>
    </div>
  {/if}

  {#snippet footer()}
    <Button variant={BUTTON_VARIANTS.OUTLINE} size={BUTTON_SIZES.SM} onclick={() => (open = false)}>
      Đóng
    </Button>
    {#if row && isInvoiceEligible && onOpenInvoice}
      <Button
        variant={BUTTON_VARIANTS.PRIMARY}
        size={BUTTON_SIZES.SM}
        onclick={() => {
          const targetId = row.orderRecordId;
          open = false;
          onOpenInvoice(targetId);
        }}
      >
        Mở lập hóa đơn cho đơn này →
      </Button>
    {/if}
  {/snippet}
</Drawer>

<style>
  .recon-drawer {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .audit-banner {
    border-radius: var(--pn-radius-lg);
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: 13px;
  }

  .audit-banner--ok {
    background: var(--pn-success-bg);
    border: 1px solid var(--pn-success-border);
    color: var(--pn-success);
  }

  .audit-banner--error {
    background: var(--pn-error-bg);
    border: 1px solid var(--pn-error-border);
    color: var(--pn-error);
  }

  .detail-card {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    padding: 14px 16px;
  }

  .card-heading {
    font-size: 12px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--pn-ink-soft);
    margin-bottom: 10px;
  }

  .product-title {
    font-size: 15px;
    font-weight: 700;
    color: var(--pn-ink);
    margin-bottom: 8px;
  }

  .meta-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .meta-pill {
    font-size: 12px;
    color: var(--pn-ink-soft);
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
    padding: 3px 9px;
    border-radius: var(--pn-radius-pill);
  }

  .waterfall-list {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .wf-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 13.5px;
    color: var(--pn-ink);
  }

  .wf-row--sub {
    color: var(--pn-ink-soft);
    padding-left: 10px;
    font-size: 13px;
  }

  .wf-row--highlight {
    background: var(--pn-sidebar-bg);
    padding: 7px 10px;
    border-radius: var(--pn-radius);
    font-weight: 700;
  }

  .wf-row--net {
    background: var(--pn-green-mist);
    color: var(--pn-green-dark);
    padding: 9px 10px;
    border-radius: var(--pn-radius);
    font-weight: 800;
    font-size: 14.5px;
  }

  .wf-val {
    font-feature-settings: 'tnum';
  }

  .wf-divider {
    height: 1px;
    background: var(--pn-line);
    margin: 4px 0;
  }

  .audit-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-bottom: 10px;
  }

  .audit-cell {
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius);
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .audit-cell__label {
    font-size: 11.5px;
    color: var(--pn-ink-soft);
  }

  .audit-cell__val {
    font-size: 15px;
    font-weight: 800;
    color: var(--pn-success);
    font-feature-settings: 'tnum';
  }

  .audit-cell__val.is-err {
    color: var(--pn-error);
  }

  .trace-footer {
    display: flex;
    justify-content: space-between;
    font-size: 12.5px;
    color: var(--pn-ink-soft);
    padding-top: 8px;
    border-top: 1px dashed var(--pn-line);
  }
</style>
