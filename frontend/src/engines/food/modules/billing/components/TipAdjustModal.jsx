import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ErrorText, Modal } from '../../../../../shared/ui/index.jsx';
import { Field } from '../../../../../shared/components/Field.jsx';
import { money } from '../../../../../shared/utils/format.js';
import { tipAdjustSchema } from '../validation/billing.schema.js';

/** Enter the tip written on a signed card slip. A second change needs a manager. */
export function TipAdjustModal({ payment, currency, busy, error, onClose, onSave }) {
  const form = useForm({ resolver: zodResolver(tipAdjustSchema), defaultValues: { tip: (Number(payment.tipCents) / 100).toFixed(2), reason: '' } });
  return (
    <Modal open title={`Adjust tip · ${payment.method.toLowerCase()} ${money(payment.amountCents, currency)}`} onClose={onClose} footer={<Button loading={busy} onClick={form.handleSubmit((v) => onSave({ tipCents: Math.round(v.tip * 100), reason: v.reason || undefined }))}>Save tip</Button>}>
      <div className="grid gap-3">
        {payment.tipAdjustedAt && <p className="text-xs text-amber-700 dark:text-amber-300">This tip was already adjusted; changing it again needs a manager.</p>}
        <Field form={form} name="tip" label="Tip amount" inputMode="decimal" />
        <Field form={form} name="reason" label="Note (optional)" />
        <ErrorText error={error} />
      </div>
    </Modal>
  );
}
