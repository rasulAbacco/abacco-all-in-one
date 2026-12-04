import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LuCheck, LuCopy, LuRefreshCw } from 'react-icons/lu';
import { Button, ErrorText, Modal } from '../../../shared/ui/index.jsx';
import { generatePassword, pinSchema, resetPasswordSchema } from '../validation/user.schema.js';
import { SecretField } from './FormBits.jsx';

/** Set a new password for a user. Their sessions end; by default they must change it at next sign-in. */
export function ResetPasswordModal({ user, busy, error, onClose, onSave }) {
  const form = useForm({ resolver: zodResolver(resetPasswordSchema), defaultValues: { password: '', confirm: '', mustChangePassword: true } });
  const [copied, setCopied] = useState(false);
  const submit = form.handleSubmit(({ password, mustChangePassword }) => onSave({ password, mustChangePassword }));
  const generate = () => { const p = generatePassword(); form.setValue('password', p, { shouldValidate: true }); form.setValue('confirm', p, { shouldValidate: true }); setCopied(false); };
  const copy = async () => { await navigator.clipboard?.writeText(form.getValues('password')); setCopied(true); };
  return (
    <Modal open title={`Reset password for ${user.name}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>Reset password</Button></>}>
      <form onSubmit={submit} className="space-y-4">
        <p className="rounded-xl bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-[13px] text-amber-900 dark:text-amber-300 ring-1 ring-amber-600/20">{user.name} will be signed out on every device and must sign in with the new password.</p>
        <SecretField form={form} name="password" label="New password" />
        <SecretField form={form} name="confirm" label="Confirm password" />
        <div className="flex flex-wrap gap-3 text-xs font-medium">
          <button type="button" onClick={generate} className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 hover:underline"><LuRefreshCw className="h-3 w-3" aria-hidden />Generate a strong password</button>
          <button type="button" onClick={copy} className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:underline">{copied ? <LuCheck className="h-3 w-3" aria-hidden /> : <LuCopy className="h-3 w-3" aria-hidden />}{copied ? 'Copied' : 'Copy password'}</button>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200"><input type="checkbox" className="h-4 w-4 accent-emerald-600" {...form.register('mustChangePassword')} />Ask them to choose their own password at next sign-in</label>
        <ErrorText error={error} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/** Set or change the 4 to 8 digit PIN used to switch user on the POS. */
export function PinModal({ user, busy, error, onClose, onSave }) {
  const form = useForm({ resolver: zodResolver(pinSchema), defaultValues: { pin: '', confirm: '' } });
  const submit = form.handleSubmit(({ pin }) => onSave(pin));
  return (
    <Modal open title={`${user.hasPin ? 'Change' : 'Set'} POS PIN for ${user.name}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>Save PIN</Button></>}>
      <form onSubmit={submit} className="space-y-4">
        <SecretField form={form} name="pin" label="New PIN" inputMode="numeric" maxLength={8} hint="4 to 8 digits." />
        <SecretField form={form} name="confirm" label="Confirm PIN" inputMode="numeric" maxLength={8} />
        <ErrorText error={error} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/** Styled confirmation for actions that affect someone's access. */
export function ConfirmModal({ title, body, confirmLabel, danger, busy, error, onClose, onConfirm }) {
  return (
    <Modal open title={title} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={onConfirm}>{confirmLabel}</Button></>}>
      <p className="text-sm text-slate-600 dark:text-slate-300">{body}</p>
      <div className="mt-3"><ErrorText error={error} /></div>
    </Modal>
  );
}
