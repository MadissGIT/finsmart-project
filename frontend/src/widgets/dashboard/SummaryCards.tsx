import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import { getExchangeRates } from '@/entities/analytics/exchange';
import { useAuth } from '@/features/auth/model/context';
import { useApiQuery } from '@/shared/api/useApiQuery';
import { formatDeadline } from '@/features/goals/model/goals';
import type { DashboardSummary } from '@/entities/analytics/model/types';
import { formatMoney } from '@/shared/lib/format';

const balance = { key: 'net_balance', title: 'Баланс', icon: Wallet, color: 'summary-tile-balance' } as const;
const expenses = { key: 'total_expense', title: 'Расходы', icon: ArrowUpRight, color: 'summary-tile-expenses' } as const;
const overviewCards = [balance, expenses];
const analyticsCards = [
  { key: 'total_income', title: 'Доходы', icon: ArrowDownLeft, color: 'summary-tile-balance' },
  expenses,
  { ...balance, color: 'summary-tile-net' },
] as const;

const currencyFormatters = {
  USD: new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }),
  EUR: new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }),
};

export function SummaryCards({ summary, loading = false, detailed = false }: {
  summary?: DashboardSummary | null;
  loading?: boolean;
  detailed?: boolean;
}) {
  const cards = detailed ? analyticsCards : overviewCards;
  const currency = useAuth().user?.display_currency ?? 'RUB';
  const rates = useApiQuery(getExchangeRates, currency !== 'RUB' && !!summary);
  const foreign = currency !== 'RUB' ? currency : null;
  const rate = foreign && rates.data ? rates.data[foreign] : null;
  function shownMoney(value: number) {
    return foreign && rate ? currencyFormatters[foreign].format(value / rate) : formatMoney(value);
  }

  return (
    <dl className={detailed ? 'dashboard-summary dashboard-summary-detailed' : 'dashboard-summary'}
      aria-label="Финансовые показатели" aria-busy={loading}>
      {cards.map(({ key, title, icon: Icon, color }) => (
        <div key={key} className={'summary-tile ' + color}>
          <Icon aria-hidden="true" />
          <div>
            <dt>{title}</dt>
            <dd className={summary && summary[key] < 0 ? 'summary-negative' : undefined}>
              {loading ? '…' : summary ? shownMoney(summary[key]) : '—'}
            </dd>
            <small>{foreign && rates.data ? 'Курс ЦБ на ' + formatDeadline(rates.data.date)
              : foreign && rates.error ? 'Курс недоступен · показаны рубли' : 'За выбранный период'}</small>
          </div>
        </div>
      ))}
    </dl>
  );
}
