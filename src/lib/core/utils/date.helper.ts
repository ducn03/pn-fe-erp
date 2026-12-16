import { UI_CONSTANTS } from '../constants/common.constants';

/**
 * Utility functions for Date & Time manipulation
 */
export class DateHelper {
  static formatDate(val: string | number | Date | null | undefined, locale = 'vi-VN'): string {
    if (!val) return UI_CONSTANTS.EMPTY_PLACEHOLDER;
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return UI_CONSTANTS.EMPTY_PLACEHOLDER;
      return d.toLocaleDateString(locale, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    } catch {
      return UI_CONSTANTS.EMPTY_PLACEHOLDER;
    }
  }

  static formatDateTime(val: string | number | Date | null | undefined, locale = 'vi-VN'): string {
    if (!val) return UI_CONSTANTS.EMPTY_PLACEHOLDER;
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return UI_CONSTANTS.EMPTY_PLACEHOLDER;
      return d.toLocaleString(locale, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return UI_CONSTANTS.EMPTY_PLACEHOLDER;
    }
  }

  static formatTime(val: string | number | Date | null | undefined, locale = 'vi-VN'): string {
    if (!val) return UI_CONSTANTS.EMPTY_PLACEHOLDER;
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return UI_CONSTANTS.EMPTY_PLACEHOLDER;
      return d.toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch {
      return UI_CONSTANTS.EMPTY_PLACEHOLDER;
    }
  }

  static isExpired(expireDate: string | number | Date | null | undefined): boolean {
    if (!expireDate) return true;
    try {
      const d = new Date(expireDate);
      return d.getTime() <= Date.now();
    } catch {
      return true;
    }
  }
}
