import { useId, useState } from 'react';
import { updateDisplayCurrency } from '@/entities/user/api';
import { isDisplayCurrency } from '@/entities/user/model/types';
import type { DisplayCurrency as Currency, UserProfile } from '@/entities/user/model/types';
import { useAuth } from '@/features/auth/model/context';
import { useApiMutation } from '@/shared/api/useApiMutation';

export function DisplayCurrency({ user }: { user: UserProfile }) {
  const { retryProfile } = useAuth();
  const mutation = useApiMutation();
  const id = useId();
  const [selected, setSelected] = useState<Currency | null>(null);
  const currency = selected ?? user.display_currency ?? 'RUB';

  return <div className="profile-card grid gap-2">
    <label htmlFor={id}>Валюта итогов</label>
    <select id={id} className="rounded-xl bg-slate-100 p-2" aria-describedby={id + '-help'}
      disabled={mutation.busy} value={currency} onChange={(event) => {
        const option = event.target.value;
        if (!isDisplayCurrency(option)) return;
        void mutation.run(() => updateDisplayCurrency(option), () => {
          setSelected(option);
          retryProfile();
        });
      }}>
      <option value="RUB">Рубли (RUB)</option>
      <option value="USD">Доллары США (USD)</option>
      <option value="EUR">Евро (EUR)</option>
    </select>
    <small id={id + '-help'}>Применяется к итогам в «Обзоре» и «Аналитике». Операции и отчёты остаются в рублях.</small>
    {mutation.error && <p className="field-error" role="alert">{mutation.error}</p>}
  </div>;
}
