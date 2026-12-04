import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ErrorText, Modal } from '../../../../../shared/ui/index.jsx';
import { Field } from '../../../../../shared/components/Field.jsx';
import { limitFormSchema } from '../validation/menu.schema.js';

/** "Only N left" count. Daily quantity resets the count every morning; 0 left = 86'd. */
export function LimitModal({ product, limit, busy, error, onClose, onSave }) {
  const form = useForm({ resolver: zodResolver(limitFormSchema), defaultValues: { remaining: limit?.remaining ?? 10, dailyQty: limit?.dailyQty ?? '' } });
  return (
    <Modal open title={`Limit · ${product.name}`} onClose={onClose} footer={<Button loading={busy} onClick={form.handleSubmit((v) => onSave({ remaining: v.remaining, dailyQty: v.dailyQty === '' ? null : v.dailyQty }))}>Save</Button>}>
      <div className="grid gap-3">
        <Field form={form} name="remaining" label="Portions left now" type="number" min="0" />
        <Field form={form} name="dailyQty" label="Reset to this every day (optional)" type="number" min="0" hint="Leave empty for a one-off count." />
        <ErrorText error={error} />
      </div>
    </Modal>
  );
}
