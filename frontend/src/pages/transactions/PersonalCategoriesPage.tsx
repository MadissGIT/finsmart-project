import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { createPersonalCategory, getMyCategories, setCategoryVisibility } from '@/entities/category/api';
import type { BudgetGroup } from '@/entities/category/model/types';
import { useAuth } from '@/features/auth/model/context';
import { useApiMutation } from '@/shared/api/useApiMutation';
import { useApiQuery } from '@/shared/api/useApiQuery';
import { FormField } from '@/shared/ui/FormField';
import { PageHeading } from '@/shared/ui/PageHeading';

const groups: { id: BudgetGroup; name: string }[] = [
  { id: 'NEEDS', name: 'Обязательные расходы' },
  { id: 'WANTS', name: 'Желания' },
  { id: 'SAVINGS', name: 'Сбережения' },
  { id: 'INCOME', name: 'Доходы' },
  { id: 'OTHER', name: 'Прочее' },
];

function Categories() {
  const categories = useApiQuery(getMyCategories, true, true);
  const mutation = useApiMutation();
  const [name, setName] = useState('');
  const [group, setGroup] = useState<BudgetGroup>('WANTS');

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    void mutation.run(() => createPersonalCategory(name.trim(), group), () => {
      setName('');
      categories.retry();
    });
  }

  return <div className="mx-auto grid max-w-2xl gap-4">
    <Link className="text-link justify-self-start" to="/transactions">К транзакциям</Link>
    <PageHeading title="Мои категории" description="Скрытые категории пропадают из подсказок и выбора для новых операций." />
    <form className="panel grid gap-3" onSubmit={add}>
      <FormField id="personal-category-name" label="Название категории" value={name} maxLength={100}
        required onChange={(event) => setName(event.target.value)} />
      <label className="grid gap-1">Группа бюджета
        <select className="rounded-xl bg-slate-100 p-2" value={group}
          onChange={(event) => setGroup(groups.find(({ id }) => id === event.target.value)?.id ?? 'WANTS')}>
          {groups.map(({ id, name: label }) => <option value={id} key={id}>{label}</option>)}
        </select>
      </label>
      <button className="button-primary" type="submit" disabled={mutation.busy}>Добавить категорию</button>
    </form>
    {mutation.error && <p role="alert">{mutation.error}</p>}
    {categories.error && <div role="alert" className="grid gap-2">
      <p>{categories.error}</p>
      <button className="button-secondary" type="button" onClick={categories.retry}>Повторить загрузку</button>
    </div>}
    {categories.loading && !categories.data && <p role="status">Загружаем категории…</p>}
    {categories.data && <ul className="panel grid gap-3" aria-label="Видимость категорий">
      {categories.data.map((category) => <li key={category.id}>
        <label className="flex flex-wrap items-center justify-between gap-2">
          <span>{category.name}{category.personal && <small className="ml-2 text-slate-600">Личная</small>}</span>
          <input type="checkbox" checked={!category.hidden} disabled={mutation.busy || categories.loading}
            aria-label={'Показывать категорию «' + category.name + '»'}
            onChange={(event) => void mutation.run(() => setCategoryVisibility(category.id, !event.target.checked), categories.retry)} />
        </label>
      </li>)}
    </ul>}
  </div>;
}

export function PersonalCategoriesPage() {
  const { user, status } = useAuth();
  if (status === 'anonymous') return <Navigate to="/auth?next=/transactions/categories" replace />;
  return user ? <Categories key={user.id} /> : <p role="status">Загружаем профиль…</p>;
}
