import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ErrorText, Modal } from '../../../../../shared/ui/index.jsx';
import { Field } from '../../../../../shared/components/Field.jsx';
import { reasonSchema } from '../validation/ordering.schema.js';

/** Asks for a reason (comp, void line, void bill). Manager override is handled by the caller. */
export function ReasonModal({ title, intro, action = 'Confirm', danger, presets = [], busy, error, onClose, onSubmit }) {
  const form = useForm({ resolver: zodResolver(reasonSchema), defaultValues: { reason: '' } });
  return (
    <Modal open title={title} onClose={onClose} footer={<Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={form.handleSubmit((v) => onSubmit(v.reason.trim()))}>{action}</Button>}>
      {intro && <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{intro}</p>}
      {presets.length > 0 && <div className="mb-2 flex flex-wrap gap-2">{presets.map((p) => <button type="button" key={p} className="rounded-full border px-3 py-1 text-xs hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => form.setValue('reason', p, { shouldValidate: true })}>{p}</button>)}</div>}
      <Field form={form} name="reason" label="Reason" />
      <ErrorText error={error} />
    </Modal>
  );
}
