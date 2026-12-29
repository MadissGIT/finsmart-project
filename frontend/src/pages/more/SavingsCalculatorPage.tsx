import { useCallback, useState } from 'react';
import { Calculator, PiggyBank } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getDashboard } from '@/entities/analytics/api';
import { listGoals } from '@/entities/goal/api';
import { useAuth } from '@/features/auth/model/context';
import { financialToday, presetRange } from '@/features/dashboard/model/period';
import { goalStatus, readMoney, remainingAmount } from '@/features/goals/model/goals';
import { useApiQuery } from '@/shared/api/useApiQuery';
import { formatMoney } from '@/shared/lib/format';
import { MoreError, MoreHeading } from './MoreUi';
import './more.css';
import './savings-calculator.css';

type SpendingSource = 'manual' | 'current_month' | 'previous_month';

const months = new Intl.NumberFormat('ru-RU', { style: 'unit', unit: 'month', unitDisplay: 'long' });

function SavingsCalculator({ signedIn, guest }: { signedIn: boolean; guest: boolean }) {
  const [source, setSource] = useState<SpendingSource>('manual');
  const [categoryId, setCategoryId] = useState('');
  const [spending, setSpending] = useState('');
  const [reduction, setReduction] = useState('20');
  const [goalId, setGoalId] = useState('');
  const [target, setTarget] = useState('');

  const today = financialToday();
  const manual = source === 'manual';
  const { from, to } = presetRange(manual ? 'previous_month' : source, today);
  const end = source === 'current_month' ? today : to;
  const loadSpending = useCallback((signal: AbortSignal) => getDashboard({ from, to: end }, signal), [from, end]);
  const expenses = useApiQuery(loadSpending, signedIn && !manual);
  const goals = useApiQuery(listGoals, signedIn);
  const categories = expenses.data?.by_categories ?? [];
  const goalOptions = goals.data?.filter((goal) => goalStatus(goal, today) === 'active') ?? [];
  const category = categories.find((row) => String(row.category_id) === categoryId);
  const selectedGoal = goalOptions.find((goal) => goal.id === goalId);

  const actualSpending = categoryId ? category?.amount : expenses.data?.summary.total_expense;
  const manualSpending = Number(spending);
  const validManualSpending = spending !== '' && manualSpending >= 0 && manualSpending <= 100_000_000;
  const monthlySpending = manual ? (validManualSpending ? manualSpending : undefined) : actualSpending;
  const reductionPercent = Number(reduction);
  const validReduction = reduction !== '' && reductionPercent >= 0 && reductionPercent <= 100;
  const spendingCents = monthlySpending === undefined ? undefined : Math.round(monthlySpending * 100);
  const savingCents = spendingCents === undefined || !validReduction
    ? undefined : Math.round(spendingCents * reductionPercent / 100);
  const targetAmount = selectedGoal ? remainingAmount(selectedGoal) : goalId ? null : readMoney(target);
  const forecastMonths = targetAmount !== null && savingCents !== undefined && savingCents > 0
    ? Math.ceil(Math.round(targetAmount * 100) / savingCents) : null;

  function changeSource(value: string) {
    if (value !== 'manual' && value !== 'current_month' && value !== 'previous_month') return;
    setSource(value);
    setCategoryId('');
  }

  return (
    <>
      <section className="savings-calculator" aria-labelledby="savings-title">
        <div className="savings-calculator-intro">
          <Calculator aria-hidden="true" size={25} />
          <h2 id="savings-title">Сколько можно сэкономить?</h2>
          {guest && <p><Link className="inline-link" to="/auth?next=/more/calculator">Войдите</Link>, чтобы использовать свои расходы и копилки.</p>}
        </div>
        <div className="savings-calculator-fields">
          {signedIn && <div className="savings-calculator-field savings-calculator-wide">
            <label htmlFor="spending-source">Откуда взять расходы</label>
            <select id="spending-source" value={source} onChange={(event) => changeSource(event.target.value)}>
              <option value="manual">Ввести вручную</option>
              <option value="current_month">Из «Обзора» за текущий месяц</option>
              <option value="previous_month">Из «Обзора» за прошлый месяц</option>
            </select>
          </div>}
          {!manual && expenses.loading && <p className="savings-calculator-note savings-calculator-wide" role="status">Загружаем расходы…</p>}
          {!manual && expenses.error && <div className="savings-calculator-wide"><MoreError error="Не удалось загрузить расходы." retry={expenses.retry} /></div>}
          {!manual && expenses.data && <div className="savings-calculator-field savings-calculator-wide">
            <label htmlFor="spending-category">Категория расходов</label>
            <select id="spending-category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              <option value="">Все расходы</option>
              {categories.map((row) => <option key={row.category_id} value={row.category_id}>{row.name} — {formatMoney(row.amount)}</option>)}
            </select>
          </div>}
          {source === 'current_month' && expenses.data && <p className="savings-calculator-note savings-calculator-wide">Учтены траты с начала месяца по сегодня.</p>}
          {!manual && actualSpending === 0 && <p className="savings-calculator-note savings-calculator-wide">За выбранный период расходов нет.</p>}
          <label htmlFor="monthly-spending">Расходы в месяц, ₽
            <input id="monthly-spending" type="number" min="0" max={manual ? 100_000_000 : undefined} step="any" inputMode="decimal"
              placeholder={manual ? '10 000' : undefined} value={manual ? spending : actualSpending ?? ''}
              readOnly={!manual} onChange={(event) => setSpending(event.target.value)} />
          </label>
          <label htmlFor="spending-reduction">Сократить на, %
            <input id="spending-reduction" type="number" min="0" max="100" step="any" inputMode="decimal"
              value={reduction} onChange={(event) => setReduction(event.target.value)} />
          </label>
          <output htmlFor="monthly-spending spending-reduction" className="savings-calculator-result savings-calculator-wide">
            {savingCents !== undefined && spendingCents !== undefined ? (
              <>
                <strong>{formatMoney(savingCents / 100)} в месяц</strong>
                <span>{formatMoney(savingCents * 12 / 100)} за год</span>
                <span>Расходы после сокращения — {formatMoney((spendingCents - savingCents) / 100)} в месяц</span>
              </>
            ) : (
              <span>{manual && !validManualSpending
                ? (spending ? 'Укажите расходы от 0 до 100 млн ₽.' : 'Введите сумму расходов.')
                : !validReduction ? 'Укажите сокращение от 0 до 100%.' : ''}</span>
            )}
          </output>
        </div>
      </section>
      <section className="savings-calculator savings-calculator-goal" aria-labelledby="savings-goal-title">
        <div className="savings-calculator-intro">
          <PiggyBank aria-hidden="true" size={25} />
          <h2 id="savings-goal-title">Когда накоплю на цель?</h2>
          <p>Оцените срок, если каждый месяц откладывать сэкономленную сумму.</p>
        </div>
        <div className="savings-calculator-fields">
          {goals.loading && <p className="savings-calculator-note savings-calculator-wide" role="status">Загружаем копилки…</p>}
          {goals.error && <div className="savings-calculator-wide"><MoreError error="Не удалось загрузить копилки." retry={goals.retry} /></div>}
          {goalOptions.length > 0 && <div className="savings-calculator-field savings-calculator-wide">
            <label htmlFor="savings-goal">Копилка</label>
            <select id="savings-goal" value={goalId} onChange={(event) => setGoalId(event.target.value)}>
              <option value="">Указать сумму вручную</option>
              {goalOptions.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
            </select>
          </div>}
          {selectedGoal ? <div className="savings-calculator-goal-summary savings-calculator-wide">
            <p>Осталось накопить <strong>{formatMoney(remainingAmount(selectedGoal))}</strong></p>
            <Link className="inline-link" to={'/goals/' + selectedGoal.id}>Открыть копилку</Link>
          </div> : <label className="savings-calculator-wide">Сумма цели, ₽
            <input type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="30 000"
              value={target} onChange={(event) => setTarget(event.target.value)} />
          </label>}
          {goals.data && !goalOptions.length && <Link className="inline-link savings-calculator-wide" to="/goals?add=1">Создать копилку</Link>}
          <div role="status" className="savings-calculator-result savings-calculator-wide">
            {forecastMonths !== null ? <strong>Примерно {months.format(forecastMonths)}</strong>
              : targetAmount !== null && <span>{savingCents === 0 ? 'Для расчёта нужна экономия больше 0 ₽.' : 'Сначала рассчитайте экономию.'}</span>}
            {!goalId && target && targetAmount === null && <span>Укажите сумму больше 0 ₽, до двух знаков после запятой.</span>}
          </div>
        </div>
      </section>
    </>
  );
}

export function SavingsCalculatorPage() {
  const auth = useAuth();
  const signedIn = auth.status === 'authenticated';
  return (
    <div className="more-page">
      <MoreHeading title="Калькулятор экономии" back="/more" />
      <SavingsCalculator key={signedIn ? auth.user?.id : 'guest'} signedIn={signedIn} guest={auth.status === 'anonymous'} />
    </div>
  );
}
