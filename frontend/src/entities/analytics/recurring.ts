import { api } from '@/shared/api/client';
import { isCalendarDate } from '@/shared/lib/calendar';
import { ApiContractError, isFiniteNumber, isRecord, isUuid } from '@/shared/lib/guards';

export interface RecurringPayment {
  id: string;
  merchant_name: string;
  amount: number;
  expected_on: string;
}

function isRecurringPayment(value: unknown): value is RecurringPayment {
  return isRecord(value) && isUuid(value.id) && typeof value.merchant_name === 'string'
    && isFiniteNumber(value.amount) && value.amount > 0
    && typeof value.expected_on === 'string' && isCalendarDate(value.expected_on);
}

export async function getRecurringPayments(signal: AbortSignal): Promise<RecurringPayment[]> {
  const { data } = await api.get<unknown>('/analytics/recurring', { signal });
  if (!Array.isArray(data) || !data.every(isRecurringPayment)) throw new ApiContractError();
  return data;
}
