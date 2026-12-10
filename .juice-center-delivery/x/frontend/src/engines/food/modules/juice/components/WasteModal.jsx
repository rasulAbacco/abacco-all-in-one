import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ErrorText, Modal } from '../../../../../shared/ui/index.jsx';
import { Field, SelectField } from '../../../../../shared/components/Field.jsx';
import { money } from '../../../../../shared/utils/format.js';
import { juiceApi } from '../api/juice.api.js';
import { useJuiceMutation } from '../hooks/useJuice.js';
import { WASTE_KINDS, formatQty } from '../utils/juice.rules.js';
import { juiceWasteSchema } from '../validation/juice.schema.js';

/**
 * Log waste on fruit, a bottle or a made juice with a reason code. `items`: [{ id, name, unit, batches? }];
 * when the item has batches the user can say which delivery it came from (default: first-expiring).
 */
export function WasteModal({ items, preset, currency, onClose }) {
  const form = useForm({ resolver: zodResolver(juiceWasteSchema), defaultValues: { productId: preset?.productId || '', quantity: preset?.quantity ?? '', kind: preset?.kind || 'SPOILED', reason: '', batchId: preset?.batchId } });
  const save = useJuiceMutation((v) => juiceApi.waste({ ...v, reason: v.reason || undefined, batchId: v.batchId || undefined }));
  const item = items.find((i) => i.id === form.watch('productId'));
  const batches = item?.batches || [];
  return (
    <Modal open title="Log waste" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>{save.isSuccess ? 'Done' : 'Cancel'}</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Log waste</Button></>}>
      <form className="grid gap-3" onSubmit={(e) => e.preventDefault()}>
        <SelectField form={form} name="productId" label="Item" options={[{ value: '', label: 'Pick an item…' }, ...items.map((i) => ({ value: i.id, label: `${i.name} (${i.unit})` }))]} />
        <div className="grid grid-cols-2 gap-3">
          <Field form={form} name="quantity" label={`Quantity${item ? ` (${item.unit})` : ''}`} type="number" step="0.001" min="0" />
          <SelectField form={form} name="kind" label="Reason" options={Object.entries(WASTE_KINDS).map(([value, label]) => ({ value, label }))} />
        </div>
        {batches.length > 1 && (
          <SelectField form={form} name="batchId" label="From delivery" options={[{ value: '', label: 'First to expire' }, ...batches.map((b) => ({ value: b.id, label: `${b.useBy ? `Use by ${b.useBy}` : b.lotNumber} · ${formatQty(b.remainingQty, item.unit)} left` }))]} />
        )}
        <Field form={form} name="reason" label="Note (optional)" placeholder="e.g. mould on the top layer" />
        <ErrorText error={save.error} />
        {save.isSuccess && <p className="text-sm text-emerald-700 dark:text-emerald-300" role="status">Logged · {save.data.label} · cost {money(save.data.costCents, currency)}</p>}
      </form>
    </Modal>
  );
}
