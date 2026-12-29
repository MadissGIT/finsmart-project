import { CalendarDays, ChevronDown, Coins, Trophy, UserRound } from 'lucide-react';
import { useId, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { updateCurrentUser } from '@/entities/user/api';
import { readProfilePreferences } from '@/entities/user/model/preferences';
import type { UserProfile } from '@/entities/user/model/types';
import { useAuth } from '@/features/auth/model/context';
import { useOnboarding } from '@/features/onboarding/model/context';
import { incomeRanges, profileGoals } from '@/features/onboarding/model/validation';
import { MoreHeading } from '@/pages/more/MoreUi';
import { useApiMutation } from '@/shared/api/useApiMutation';
import { FormField } from '@/shared/ui/FormField';
import { avatars, isAvatar } from '@/entities/user/model/types';
import { AccountActions } from './AccountActions';
import { DisplayCurrency } from './DisplayCurrency';
import { ProfileAvatar } from './ProfilePage';
import { profilePath } from './paths';

function PreferenceField({ label, value, options, onChange, icon, disabled }: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  icon: ReactNode;
  disabled: boolean;
}) {
  const id = useId();
  return (
    <div className="profile-setting-field">
      <label htmlFor={id}>{label}</label>
      <span className="profile-setting-select">
        {icon}
        <select id={id} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
          <option value="">Не указано</option>
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <ChevronDown size={14} aria-hidden="true" />
      </span>
    </div>
  );
}

export function ProfileSettings({ user }: { user: UserProfile }) {
  const auth = useAuth();
  const { state } = useLocation();
  const back = state?.from === '/more/settings' ? '/more/settings' : profilePath;
  const { session, updateSession, resetSession } = useOnboarding();
  const mutation = useApiMutation();
  const [legacy] = useState(() => {
    if (user.preferences_saved) return null;
    const ownSession = session.stage === 'complete' && session.email.toLowerCase() === user.email.toLowerCase();
    const previous = readProfilePreferences(user.id)
      ?? (ownSession ? { goal: session.goal, incomeRange: session.incomeRange } : null);
    if (!previous) return null;
    const goal = profileGoals.some(({ value }) => value === previous.goal) ? previous.goal : '';
    const incomeRange = incomeRanges.some(({ value }) => value === previous.incomeRange) ? previous.incomeRange : '';
    return goal || incomeRange ? { goal, incomeRange } : null;
  });
  const [saved, setSaved] = useState(user);
  const [fullName, setFullName] = useState(user.full_name);
  const [avatar, setAvatar] = useState(user.avatar ?? null);
  const [goal, setGoal] = useState(user.goal ?? legacy?.goal ?? '');
  const [incomeRange, setIncomeRange] = useState(user.income_range ?? legacy?.incomeRange ?? '');
  const [notice, setNotice] = useState(false);
  const name = fullName.trim();
  const needsTransfer = legacy !== null && !saved.preferences_saved;
  const dirty = needsTransfer || name !== saved.full_name || avatar !== (saved.avatar ?? null)
    || (goal || null) !== saved.goal || (incomeRange || null) !== saved.income_range;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name || !dirty || mutation.busy) return;
    setNotice(false);
    void mutation.run(() => updateCurrentUser({
      full_name: name,
      ...(avatar !== (saved.avatar ?? null) ? { avatar } : {}),
      goal: goal || null,
      income_range: incomeRange || null,
    }), (updated) => {
      setSaved(updated);
      setFullName(updated.full_name);
      setAvatar(updated.avatar ?? null);
      setGoal(updated.goal ?? '');
      setIncomeRange(updated.income_range ?? '');
      updateSession({
        email: updated.email, fullName: updated.full_name,
        goal: '', incomeRange: '', stage: 'complete',
      });
      setNotice(true);
      auth.retryProfile();
    });
  }

  function signOut() {
    resetSession();
    auth.signOut();
    window.location.replace('/auth');
  }

  return (
    <div className="more-page profile-page profile-settings">
      <MoreHeading title="Профиль" back={back} />
      <div className="profile-identity"><ProfileAvatar avatar={avatar} /></div>
      <form className="profile-settings-form" onChange={() => setNotice(false)} onSubmit={save} aria-busy={mutation.busy}>
        <div className="profile-card profile-settings-fields">
          <label htmlFor="profile-avatar">Аватар</label>
          <select id="profile-avatar" className="rounded-xl bg-slate-100 p-2" value={avatar ?? ''} disabled={mutation.busy}
            onChange={(event) => setAvatar(isAvatar(event.target.value) ? event.target.value : null)}>
            <option value="">Стандартный</option>
            {Object.entries(avatars).map(([id, option]) => <option key={id} value={id}>{option.emoji} {option.name}</option>)}
          </select>
          <FormField id="profile-full-name" label="Имя" value={fullName} maxLength={200} autoComplete="name"
            onChange={(event) => setFullName(event.target.value)} disabled={mutation.busy} required
            icon={<UserRound size={16} />} />
          <FormField id="profile-birth-date" label="Дата рождения" value={user.birth_date?.split('-').reverse().join('.') ?? ''}
            placeholder="Не указана" readOnly icon={<CalendarDays size={16} />} />
        </div>
        <div className="profile-card profile-settings-fields">
          <PreferenceField label="Цель" value={goal} options={profileGoals} onChange={setGoal}
            icon={<Trophy size={16} aria-hidden="true" />} disabled={mutation.busy} />
          <PreferenceField label="Уровень дохода (в месяц)" value={incomeRange} options={incomeRanges}
            onChange={setIncomeRange} icon={<Coins size={16} aria-hidden="true" />} disabled={mutation.busy} />
        </div>
        {mutation.error && <p className="field-error" role="alert">{mutation.error}</p>}
        {needsTransfer && <p className="profile-note">Нажмите «Сохранить», чтобы перенести настройки в аккаунт.</p>}
        {notice && <p className="profile-note" role="status">Изменения сохранены.</p>}
        <button className="button-primary profile-save" type="submit" disabled={mutation.busy || !name || !dirty}>
          {mutation.busy ? 'Сохраняем…' : 'Сохранить'}
        </button>
      </form>
      <DisplayCurrency user={user} />
      <AccountActions email={user.email} canDelete={user.role === 'user'} onDone={signOut} />
      <button className="profile-sign-out" type="button" onClick={signOut} disabled={mutation.busy}>Выйти</button>
    </div>
  );
}
