import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ErrorText, Modal } from '../../../../../shared/ui/index.jsx';
import { CheckboxField, Field } from '../../../../../shared/components/Field.jsx';
import { tradeApi } from '../api/trade.api.js';
import { useTradeMutation } from '../hooks/useTrade.js';
import { toTradeBody, tradeAccountSchema, tradeFormDefaults } from '../validation/trade.schema.js';

/**
 * Open a contractor account (new customer) or change one's terms: trade discount off list prices, payment terms
 * in days, and the credit limit their running balance may reach (0 = no limit).
 */
export function TradeAccountModal({ account, currency, onClose, onSaved }) {
  const form = useForm({ resolver: zodResolver(tradeAccountSchema), defaultValues: tradeFormDefaults(account) });
  const save = useTradeMutation((v) => (account ? tradeApi.update({ customerId: account.customerId, ...toTradeBody(v) }) : tradeApi.open(toTradeBody(v))), { onSuccess: (a) => { onSaved?.(a); onClose(); } });
  return (
    <Modal open wide title={account ? `Trade terms: ${account.name}` : 'New contractor account'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>{account ? 'Save terms' : 'Open account'}</Button></>}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
        <Field form={form} name="name" label="Customer name" autoFocus />
        <Field form={form} name="company" label="Company / firm" />
        <Field form={form} name="contactName" label="Contact person" />
        <Field form={form} name="phone" label="Phone" />
        <Field form={form} name="email" label="E-mail" type="email" />
        <Field form={form} name="taxId" label="Tax ID (GSTIN / VAT)" />
        <Field form={form} name="discountPercent" label="Trade discount %" inputMode="decimal" hint="Comes off the list price of every item on their bills and quotes." />
        <Field form={form} name="termsDays" label="Payment terms (days)" inputMode="numeric" hint="A bill on account is overdue after this many days." />
        <Field form={form} name="creditLimit" label={`Credit limit (${currency})`} inputMode="decimal" placeholder="0.00" hint="Most they may owe. Leave empty for no limit." />
        <div className="sm:col-span-2"><Field form={form} name="notes" label="Notes" placeholder="e.g. Site deliveries on Tuesdays" /></div>
        {account && <CheckboxField form={form} name="isActive" label="On trade terms (untick to take them off trade prices)" />}
        <button type="submit" hidden aria-hidden />
      </form>
      <ErrorText error={save.error} />
    </Modal>
  );
}
