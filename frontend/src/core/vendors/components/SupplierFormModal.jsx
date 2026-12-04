import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ErrorText, Modal } from '../../../shared/ui/index.jsx';
import { supplierSchema, toSupplierBody, toSupplierForm } from '../validation/supplier.schema.js';
import { taxTerms } from '../../../shared/utils/taxTerms.js';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';

const inputCls = 'w-full rounded-xl border border-slate-300 dark:border-white/15 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]';
const Err = ({ e }) => (e ? <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{e.message}</span> : null);

function F({ label, name, form, wide, ...props }) {
  return (
    <label className={`block text-sm ${wide ? 'sm:col-span-2' : ''}`}><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{label}</span>
      <input className={inputCls} {...form.register(name)} {...props} /><Err e={form.formState.errors[name]} />
    </label>
  );
}

/** New or edit supplier. */
export function SupplierFormModal({ supplier, busy, error, onClose, onSave }) {
  const { ent } = useAuth();
  const form = useForm({ resolver: zodResolver(supplierSchema), defaultValues: toSupplierForm(supplier) });
  const submit = form.handleSubmit((v) => onSave(toSupplierBody(v)));
  return (
    <Modal open wide title={supplier ? `Edit ${supplier.name}` : 'New supplier'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>Save supplier</Button></>}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <F form={form} name="name" label="Supplier name" wide placeholder="e.g. Metro Wholesale" />
        <F form={form} name="contactName" label="Contact person" />
        <F form={form} name="phone" label="Phone" inputMode="tel" />
        <F form={form} name="email" label="Email" type="email" />
        <F form={form} name="paymentTerms" label="Payment terms" placeholder="e.g. Net 15, Cash on delivery" />
        <F form={form} name="taxId" label={taxTerms(ent).taxIdField} />
        <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium text-slate-700 dark:text-slate-200"><input type="checkbox" className="h-4 w-4 accent-emerald-600" {...form.register('isActive')} />Active (can be ordered from)</label>
        <F form={form} name="address" label="Address" wide />
        <label className="block text-sm sm:col-span-2"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Notes</span><textarea rows={2} className={inputCls} {...form.register('notes')} /><Err e={form.formState.errors.notes} /></label>
        <div className="sm:col-span-2"><ErrorText error={error} /></div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
