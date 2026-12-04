import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Button, ErrorText } from '../../../../../shared/ui/index.jsx';
import { Field } from '../../../../../shared/components/Field.jsx';
import { emailSchema } from '../validation/billing.schema.js';
import { billingApi } from '../api/billing.api.js';

/** Email the tax invoice of a paid bill. */
export function EmailReceipt({ invoiceId, defaultEmail = '' }) {
  const form = useForm({ resolver: zodResolver(emailSchema), defaultValues: { email: defaultEmail } });
  const send = useMutation({ mutationFn: ({ email }) => billingApi.emailReceipt({ invoiceId, email }) });
  if (!invoiceId) return null;
  return (
    <form className="flex items-end gap-2" onSubmit={form.handleSubmit((v) => send.mutate(v))}>
      <div className="flex-1"><Field form={form} name="email" label="Email receipt" type="email" placeholder="guest@example.com" /></div>
      <Button type="submit" variant="secondary" loading={send.isPending}>{send.isSuccess ? 'Sent' : 'Send'}</Button>
      <ErrorText error={send.error} />
    </form>
  );
}
