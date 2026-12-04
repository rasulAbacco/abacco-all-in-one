import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LuRefreshCw } from 'react-icons/lu';
import { Button, ErrorText, Modal } from '../../../shared/ui/index.jsx';
import { editUserSchema, generatePassword, newUserSchema, toUserBody, toUserForm } from '../validation/user.schema.js';
import { Err, F, SecretField, inputCls } from './FormBits.jsx';

/** Add a user, or edit name, email, phone and role of an existing one. */
export function UserFormModal({ user, roles, busy, error, onClose, onSave }) {
  const form = useForm({ resolver: zodResolver(user ? editUserSchema : newUserSchema), defaultValues: toUserForm(user) });
  const submit = form.handleSubmit((v) => onSave(toUserBody(v, user)));
  const options = roles.filter((r) => r.key !== 'OWNER');
  return (
    <Modal open wide title={user ? `Edit ${user.name}` : 'Add user'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>{user ? 'Save changes' : 'Add user'}</Button></>}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <F form={form} name="name" label="Full name" placeholder="e.g. Priya Sharma" />
        <F form={form} name="email" label="Email (used to sign in)" type="email" autoComplete="off" />
        <F form={form} name="phone" label="Phone" inputMode="tel" placeholder="Optional" />
        <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Role</span>
          <select className={inputCls} {...form.register('roleId')}>
            <option value="">Choose a role</option>
            {options.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <Err e={form.formState.errors.roleId} />
        </label>
        {!user && (
          <>
            <div className="sm:col-span-2 mt-1 border-t border-slate-100 dark:border-white/10 pt-4 text-xs font-semibold uppercase tracking-wide text-emerald-800/70">Sign-in</div>
            <div>
              <SecretField form={form} name="password" label="Temporary password" hint="At least 8 characters. Share it with the user privately." />
              <button type="button" onClick={() => form.setValue('password', generatePassword(), { shouldValidate: true })} className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:underline">
                <LuRefreshCw className="h-3 w-3" aria-hidden />Generate a strong password
              </button>
            </div>
            <SecretField form={form} name="pin" label="POS PIN (optional)" inputMode="numeric" maxLength={8} hint="4 to 8 digits for quick switching on the till." />
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200 sm:col-span-2"><input type="checkbox" className="h-4 w-4 accent-emerald-600" {...form.register('mustChangePassword')} />Ask them to choose a new password at first sign-in</label>
          </>
        )}
        <div className="sm:col-span-2"><ErrorText error={error} /></div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
