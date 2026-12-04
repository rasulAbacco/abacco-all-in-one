import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ErrorText, Modal } from '../../../../../shared/ui/index.jsx';
import { Field, SelectField } from '../../../../../shared/components/Field.jsx';
import { discountSchema } from '../validation/billing.schema.js';

/** Bill discount (percent or amount). Empty value removes it. Over-limit discounts ask for a manager. */
export function DiscountModal({ order, busy, error, onClose, onApply }) {
  const form = useForm({ resolver: zodResolver(discountSchema), defaultValues: { type: order.billDiscountType === 'FLAT' || order.billDiscountType === 'amount' ? 'amount' : 'percent', value: order.billDiscountValue ? String(Number(order.billDiscountValue) / (order.billDiscountType === 'percent' || order.billDiscountType === 'PERCENT' ? 1 : 100)) : '', reason: '' } });
  const type = form.watch('type');
  const submit = form.handleSubmit((v) => onApply(v.value === '' ? null : { type: v.type, value: v.type === 'amount' ? Math.round(v.value * 100) : v.value, reason: v.reason || undefined }));
  return (
    <Modal open title="Bill discount" onClose={onClose} footer={<Button loading={busy} onClick={submit}>Apply</Button>}>
      <div className="grid gap-3">
        <SelectField form={form} name="type" label="Type" options={[{ value: 'percent', label: 'Percent' }, { value: 'amount', label: 'Amount' }]} />
        <Field form={form} name="value" label={type === 'percent' ? 'Percent' : 'Amount'} inputMode="decimal" hint="Leave empty to remove the discount." />
        <Field form={form} name="reason" label="Reason" />
        <ErrorText error={error} />
      </div>
    </Modal>
  );
}
