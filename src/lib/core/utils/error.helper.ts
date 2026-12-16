/**
 * Utility for safely extracting human-readable error messages from unknown errors
 */
export function getErrorMessage(err: unknown, fallback = 'Đã xảy ra lỗi không xác định'): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (typeof err === 'string' && err.length > 0) {
    return err;
  }
  if (err && typeof err === 'object' && 'message' in err) {
    const candidate = (err as { message?: unknown }).message;
    if (typeof candidate === 'string' && candidate.length > 0) {
      return candidate;
    }
  }
  return fallback;
}
