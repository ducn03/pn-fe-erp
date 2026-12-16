import { BADGE_VARIANTS, type BadgeVariant } from '$ui';
import { UI_CONSTANTS } from '$core/constants';
import { ReconcileStatus, TaxBasis } from './ecommerce.types';

export function formatVnd(value?: number | null): string {
  if (value === null || value === undefined) {
    return UI_CONSTANTS.EMPTY_PLACEHOLDER;
  }
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(value);
}

export function formatDecimal(value?: number | null): string {
  if (value === null || value === undefined) {
    return UI_CONSTANTS.EMPTY_PLACEHOLDER;
  }
  return new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

export function getReconcileBadgeVariant(status?: string): BadgeVariant {
  switch (status) {
    case ReconcileStatus.SETTLED:
      return BADGE_VARIANTS.SUCCESS;
    case ReconcileStatus.DELIVERED_NO_INCOME:
      return BADGE_VARIANTS.WARNING;
    case ReconcileStatus.CANCELLED_REFUNDED:
    case ReconcileStatus.CANCELLED_NO_INCOME:
      return BADGE_VARIANTS.ERROR;
    default:
      return BADGE_VARIANTS.NEUTRAL;
  }
}

export function getTaxBasisLabel(basis?: string | null): string {
  switch (basis) {
    case TaxBasis.VAT_INCLUDED:
      return 'Đã gồm VAT';
    case TaxBasis.VAT_EXCLUDED:
      return 'Chưa gồm VAT';
    case TaxBasis.NO_VAT:
      return 'Không tính VAT';
    default:
      return 'Chưa chốt';
  }
}

export function formatVatPercent(rate?: number | null): string {
  if (rate === null || rate === undefined) {
    return UI_CONSTANTS.EMPTY_PLACEHOLDER;
  }
  return `${Math.round(rate * 10000) / 100}%`;
}
