import { api } from '@/shared/api/client';
import { isCalendarDate } from '@/shared/lib/calendar';
import { ApiContractError, isFiniteNumber, isRecord } from '@/shared/lib/guards';

export async function getExchangeRates(signal: AbortSignal) {
  const { data } = await api.get<unknown>('/analytics/exchange-rates', { signal });
  if (!isRecord(data) || typeof data.date !== 'string' || !isCalendarDate(data.date)
    || !isFiniteNumber(data.USD) || data.USD <= 0 || !isFiniteNumber(data.EUR) || data.EUR <= 0) {
    throw new ApiContractError();
  }
  return { date: data.date, USD: data.USD, EUR: data.EUR };
}
