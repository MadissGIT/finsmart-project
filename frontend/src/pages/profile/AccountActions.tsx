import { useState } from 'react';
import type { FormEvent } from 'react';
import { deleteAccount, updateCredentials } from '@/entities/user/api';
import { useApiMutation } from '@/shared/api/useApiMutation';
import { FormField } from '@/shared/ui/FormField';
import { Modal } from '@/shared/ui/Modal';

type Action = 'credentials' | 'delete';

function AccountDialog({ action, email, onClose, onDone }: {
  action: Action; email: string; onClose: () => void; onDone: () => void;
}) {
  const mutation = useApiMutation();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newEmail, setNewEmail] = useState(email);
  const [newPassword, setNewPassword] = useState('');
  const isDeleting = action === 'delete';
  const changed = newPassword !== '' || email.toLowerCase() !== newEmail.trim().toLowerCase();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void mutation.run(() => isDeleting ? deleteAccount(currentPassword) : updateCredentials({
      current_password: currentPassword,
      ...(email.toLowerCase() !== newEmail.trim().toLowerCase() ? { email: newEmail.trim() } : {}),
      ...(newPassword ? { password: newPassword } : {}),
    }), onDone);
  }

  return <Modal open title={isDeleting ? 'Удалить аккаунт?' : 'Изменить email или пароль'}
    busy={mutation.busy} onClose={onClose}>
    <p>{isDeleting ? 'Транзакции, копилки и прогресс аккаунта будут удалены.' : 'После сохранения нужно будет войти заново.'}</p>
    <form className="grid gap-3" onSubmit={submit}>
      {!isDeleting && <>
        <FormField id="account-email" label="Email" type="email" maxLength={254} value={newEmail}
          onChange={(event) => setNewEmail(event.target.value)} required autoComplete="email" />
        <FormField id="account-new-password" label="Новый пароль" type="password" minLength={10} maxLength={128}
          value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" />
      </>}
      <FormField id="account-current-password" label="Текущий пароль" type="password" minLength={10} maxLength={128}
        value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required autoComplete="current-password" />
      {mutation.error && <p className="field-error" role="alert">{mutation.error}</p>}
      <button type="submit" className="button-primary" disabled={mutation.busy || (!isDeleting && !changed)}>
        {isDeleting ? 'Удалить мой аккаунт' : 'Сохранить и выйти'}
      </button>
    </form>
  </Modal>;
}

export function AccountActions({ email, canDelete, onDone }: {
  email: string; canDelete: boolean; onDone: () => void;
}) {
  const [action, setAction] = useState<Action | null>(null);
  return <div className="grid gap-2">
    <button type="button" className="button-secondary" onClick={() => setAction('credentials')}>Изменить email или пароль</button>
    {canDelete && <button type="button" className="text-link" onClick={() => setAction('delete')}>Удалить аккаунт</button>}
    {action && <AccountDialog action={action} email={email} onClose={() => setAction(null)} onDone={onDone} />}
  </div>;
}
