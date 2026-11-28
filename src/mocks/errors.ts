import { t, type CopyKey } from '@/i18n/vi';

export type ErrorCode =
  | 'FUND_LIMIT' | 'BALANCE_CAP' | 'MIN_AMOUNT' | 'NOT_OWNER' | 'MEMBER_LIMIT'
  | 'INSUFFICIENT' | 'SOLD_OUT' | 'HOLD_EXPIRED' | 'NOT_FOUND' | 'NOT_PAYER';

export class ServiceError extends Error {
  constructor(public code: ErrorCode) {
    super(code);
    this.name = 'ServiceError';
  }
}

/** Vietnamese message for any error a mock service may throw. */
export function errorMessage(e: unknown): string {
  if (e instanceof ServiceError) return t(`error.${e.code}` as CopyKey);
  return t('error.generic');
}
