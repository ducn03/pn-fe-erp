<script lang="ts">
  import { goto } from '$app/navigation';
  import {
    Badge,
    Button,
    Drawer,
    Input,
    Select,
    toast,
    BADGE_VARIANTS,
    BUTTON_SIZES,
    BUTTON_VARIANTS,
    type SelectOption
  } from '$ui';
  import { UI_CONSTANTS } from '$core/constants';
  import { DateHelper, getErrorMessage, StringHelper } from '$core/utils';
  import { updateInvoice } from '../ecommerce.api';
  import { TaxBasis, type InvoiceRow } from '../ecommerce.types';
  import { formatDecimal, formatVnd } from '../ecommerce.utils';

  interface Props {
    open?: boolean;
    invoice: InvoiceRow | null;
    currentIndex?: number;
    totalCount?: number;
    canManage?: boolean;
    onSaved?: (updated: InvoiceRow, advanceNext: boolean) => void;
    onNavigate?: (direction: 'prev' | 'next') => void;
  }

  let {
    open = $bindable(false),
    invoice,
    currentIndex = 0,
    totalCount = 0,
    canManage = false,
    onSaved,
    onNavigate
  }: Props = $props();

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

  // Sync form fields whenever selected invoice changes
  $effect(() => {
    if (invoice) {
      buyerName = invoice.buyerInvoiceName || '';
      buyerAddress = invoice.buyerInvoiceAddress || '';
      buyerTaxCode = invoice.buyerTaxCode || '';
      buyerVerified = invoice.buyerVerified;
      taxBasis = invoice.taxBasis || TaxBasis.VAT_INCLUDED;
      if (invoice.vatRate !== null && invoice.vatRate !== undefined) {
        vatPercent = String(Math.round(invoice.vatRate * 10000) / 100);
      } else {
        vatPercent = '8';
      }
      invoiceDate = invoice.invoiceDate || '';
      invoiceNumber = invoice.invoiceNumber || '';
      invoiceNote = invoice.invoiceNote || '';
    }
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
    if (!invoice) {
      return { unitBeforeVat: 0, beforeVat: 0, vatAmount: 0, total: 0 };
    }
    const refPrice = invoice.referencePriceAfterSellerDiscount || 0;
    const qty = Math.max(invoice.quantity || 1, 1);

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

  let drawerTitle = $derived.by(() => {
    if (!invoice) {
      return 'Lập hóa đơn';
    }
    return `Hóa đơn — Đơn ${invoice.orderId}`;
  });

  let drawerSubtitle = $derived.by(() => {
    if (!invoice) {
      return undefined;
    }
    let pos = '';
    if (totalCount > 0) {
      pos = `Đơn ${currentIndex + 1} / ${totalCount} • `;
    }
    return `${pos}Ngày giao: ${DateHelper.formatDate(invoice.deliveredDate)}`;
  });

  let hasPrev = $derived(currentIndex > 0);
  let hasNext = $derived(totalCount > 0 && currentIndex < totalCount - 1);

  function applyRetailBuyerPreset() {
    buyerName = 'Khách lẻ không lấy hóa đơn';
    buyerVerified = true;
  }

  function applyTaxPreset(basis: string, percent: string) {
    taxBasis = basis;
    vatPercent = percent;
  }

  function setTodayDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    invoiceDate = `${y}-${m}-${d}`;
  }

  async function handleSave(advanceNext: boolean) {
    if (!invoice || !canManage) {
      return;
    }
    saving = true;
    try {
      let rateDecimal: number | null = parsePercentToDecimal(vatPercent);
      if (taxBasis === TaxBasis.NO_VAT) {
        rateDecimal = 0;
      }
      const updated = await updateInvoice(invoice.orderRecordId, {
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
      toast.success(`Đã lưu hóa đơn cho đơn ${invoice.orderId}`);
      if (onSaved) {
        onSaved(updated, advanceNext);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể lưu thông tin hóa đơn'));
    } finally {
      saving = false;
    }
  }
</script>

<Drawer bind:open title={drawerTitle} subtitle={drawerSubtitle} size="lg">
  {#snippet headerExtra()}
    {#if invoice}
      <Button
        variant={BUTTON_VARIANTS.OUTLINE}
        size={BUTTON_SIZES.SM}
        onclick={() => {
          const targetId = invoice.orderRecordId;
          open = false;
          goto(`/ecommerce/${targetId}`);
        }}
      >
        Mở toàn trang ↗
      </Button>
      {#if invoice.pendingAction === 'Hoàn tất'}
        <Badge variant={BADGE_VARIANTS.SUCCESS}>Hoàn tất</Badge>
      {:else}
        <Badge variant={BADGE_VARIANTS.WARNING}>{invoice.pendingAction}</Badge>
      {/if}
    {/if}
  {/snippet}

  {#if invoice}
    <div class="inv-drawer-content">
      <!-- 1. Order Snapshot -->
      <div class="order-snapshot">
        <div class="snapshot-product">
          <div class="snapshot-label">Sản phẩm trên đơn</div>
          <div class="snapshot-name">{invoice.productName}</div>
          <div class="snapshot-meta">
            {#if invoice.canonicalCode}
              <span class="sku-tag">{invoice.canonicalCode}</span>
            {/if}
            <span>Số lượng: <strong>{invoice.quantity} {invoice.unit}</strong></span>
          </div>
        </div>
        <div class="snapshot-amounts">
          <div class="amt-box">
            <span class="amt-label">Giá tính thuế (sau GG NB)</span>
            <span class="amt-val">{formatVnd(invoice.referencePriceAfterSellerDiscount)} đ</span>
          </div>
          <div class="amt-box">
            <span class="amt-label">Khách thực trả</span>
            <span class="amt-val amt-val--soft">{formatVnd(invoice.buyerPaid)} đ</span>
          </div>
        </div>
      </div>

      <!-- 2. One-click Smart Presets -->
      {#if canManage}
        <div class="preset-strip">
          <span class="preset-title">Điền nhanh 1 chạm:</span>
          <div class="preset-chips">
            <button type="button" class="preset-chip" onclick={applyRetailBuyerPreset}>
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

      <!-- 3. Live VAT Calculation Preview -->
      <div class="vat-preview-card">
        <div class="vat-preview-head">
          <span>Xem trước số liệu xuất hóa đơn</span>
          <span class="vat-preview-note">Tự động tính khi thay đổi thuế suất</span>
        </div>
        <div class="vat-preview-grid">
          <div class="vat-metric">
            <span class="vat-metric__label">Đơn giá trước VAT</span>
            <span class="vat-metric__val">{formatDecimal(liveTaxPreview.unitBeforeVat)}</span>
          </div>
          <div class="vat-metric">
            <span class="vat-metric__label">Tiền trước VAT</span>
            <span class="vat-metric__val">{formatVnd(liveTaxPreview.beforeVat)} đ</span>
          </div>
          <div class="vat-metric">
            <span class="vat-metric__label">Tiền thuế VAT</span>
            <span class="vat-metric__val">{formatVnd(liveTaxPreview.vatAmount)} đ</span>
          </div>
          <div class="vat-metric vat-metric--total">
            <span class="vat-metric__label">Tổng tiền HĐ</span>
            <span class="vat-metric__val">{formatVnd(liveTaxPreview.total)} đ</span>
          </div>
        </div>
      </div>

      <!-- 4. Buyer Info Section -->
      <div class="form-section">
        <div class="section-heading">1. Thông tin người mua</div>
        <div class="grid-2">
          <Input
            label="Tên người mua trên HĐ"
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
          placeholder="Nhập địa chỉ người mua (nếu có)..."
        />
        <label class="verify-check">
          <input type="checkbox" bind:checked={buyerVerified} disabled={!canManage} />
          <span>Đã xác nhận thông tin người mua hợp lệ</span>
        </label>
      </div>

      <!-- 5. Tax & Invoice Issuance Section -->
      <div class="form-section">
        <div class="section-heading">2. Thuế suất &amp; Số hóa đơn</div>
        <div class="grid-2">
          <Select
            label="Cơ sở tính VAT"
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
        <div class="grid-2">
          <Input
            label="Số hóa đơn điện tử"
            bind:value={invoiceNumber}
            disabled={!canManage}
            placeholder="VD: 0000124"
          />
          <div class="date-with-today">
            <Input
              label="Ngày xuất hóa đơn"
              type="date"
              bind:value={invoiceDate}
              disabled={!canManage}
            />
            {#if canManage}
              <button type="button" class="today-link-btn" onclick={setTodayDate}>
                Hôm nay
              </button>
            {/if}
          </div>
        </div>
        <Input
          label="Ghi chú kế toán"
          bind:value={invoiceNote}
          disabled={!canManage}
          placeholder="Ghi chú nội bộ (ví dụ: đơn tặng mẫu, gộp bảng kê)..."
        />
      </div>
    </div>
  {:else}
    <p>{UI_CONSTANTS.EMPTY_PLACEHOLDER}</p>
  {/if}

  {#snippet footer()}
    <div class="drawer-nav-btns">
      <Button
        variant={BUTTON_VARIANTS.OUTLINE}
        size={BUTTON_SIZES.SM}
        disabled={!hasPrev}
        onclick={() => onNavigate?.('prev')}
      >
        ← Đơn trước
      </Button>
      <Button
        variant={BUTTON_VARIANTS.OUTLINE}
        size={BUTTON_SIZES.SM}
        disabled={!hasNext}
        onclick={() => onNavigate?.('next')}
      >
        Đơn sau →
      </Button>
    </div>

    {#if canManage}
      <div class="drawer-save-btns">
        <Button
          variant={BUTTON_VARIANTS.OUTLINE}
          size={BUTTON_SIZES.SM}
          loading={saving}
          onclick={() => handleSave(false)}
        >
          Lưu
        </Button>
        {#if hasNext}
          <Button
            variant={BUTTON_VARIANTS.PRIMARY}
            size={BUTTON_SIZES.SM}
            loading={saving}
            onclick={() => handleSave(true)}
          >
            Lưu &amp; Đơn tiếp theo →
          </Button>
        {:else}
          <Button
            variant={BUTTON_VARIANTS.PRIMARY}
            size={BUTTON_SIZES.SM}
            loading={saving}
            onclick={() => handleSave(false)}
          >
            Lưu &amp; Hoàn tất
          </Button>
        {/if}
      </div>
    {/if}
  {/snippet}
</Drawer>

<style>
  .inv-drawer-content {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .order-snapshot {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .snapshot-label {
    font-size: 11.5px;
    font-weight: 700;
    color: var(--pn-ink-soft);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .snapshot-name {
    font-size: 15px;
    font-weight: 700;
    color: var(--pn-ink);
    margin-top: 2px;
  }

  .snapshot-meta {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 6px;
    font-size: 12.5px;
    color: var(--pn-ink-soft);
  }

  .sku-tag {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 11.5px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: var(--pn-radius-sm);
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
    color: var(--pn-ink);
  }

  .snapshot-amounts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    padding-top: 10px;
    border-top: 1px dashed var(--pn-line);
  }

  .amt-box {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .amt-label {
    font-size: 11.5px;
    color: var(--pn-ink-soft);
  }

  .amt-val {
    font-size: 16px;
    font-weight: 800;
    color: var(--pn-ink);
    font-feature-settings: 'tnum';
  }

  .amt-val--soft {
    color: var(--pn-ink-soft);
    font-weight: 700;
  }

  .preset-strip {
    background: var(--pn-orange-mist);
    border: 1px solid var(--pn-orange-light);
    border-radius: var(--pn-radius-lg);
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .preset-title {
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
    background: var(--pn-cream);
  }

  .vat-preview-card {
    background: var(--pn-green-mist);
    border: 1px solid var(--pn-green);
    border-radius: var(--pn-radius-lg);
    padding: 12px 14px;
  }

  .vat-preview-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
    font-size: 12px;
    font-weight: 700;
    color: var(--pn-green-dark);
  }

  .vat-preview-note {
    font-weight: 500;
    opacity: 0.85;
  }

  .vat-preview-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
  }

  .vat-metric {
    background: var(--pn-paper);
    border-radius: var(--pn-radius);
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .vat-metric--total {
    border: 1px solid var(--pn-green);
  }

  .vat-metric__label {
    font-size: 11px;
    color: var(--pn-ink-soft);
  }

  .vat-metric__val {
    font-size: 13.5px;
    font-weight: 800;
    color: var(--pn-ink);
    font-feature-settings: 'tnum';
  }

  .vat-metric--total .vat-metric__val {
    color: var(--pn-green-dark);
  }

  .form-section {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .section-heading {
    font-size: 13px;
    font-weight: 800;
    color: var(--pn-ink);
    margin-bottom: 10px;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--pn-line);
  }

  .grid-2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  .verify-check {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--pn-ink);
    cursor: pointer;
    margin-top: 2px;
  }

  .date-with-today {
    position: relative;
  }

  .today-link-btn {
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

  .today-link-btn:hover {
    text-decoration: underline;
  }

  .drawer-nav-btns,
  .drawer-save-btns {
    display: flex;
    align-items: center;
    gap: 8px;
  }
</style>
