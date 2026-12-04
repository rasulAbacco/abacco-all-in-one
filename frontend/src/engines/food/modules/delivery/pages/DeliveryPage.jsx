import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Badge, Button, Card, ErrorText, Modal, PageHeader, Spinner, Stat, Table } from '../../../../../shared/ui/index.jsx';
import { CheckboxField, Field } from '../../../../../shared/components/Field.jsx';
import { DateRangeBar, daysAgoIso, todayIso } from '../../../../../shared/components/DateRangeBar.jsx';
import { money, pct } from '../../../../../shared/utils/format.js';
import { deliveryApi } from '../api/delivery.api.js';
import { channelSchema } from '../validation/channel.schema.js';
import { useChannelMutation, useChannels, useDeliveryReport } from '../hooks/useDelivery.js';

/**
 * Delivery channels (own delivery, aggregator apps entered on the POS) with their commission, and the payout
 * report per channel. Live aggregator integrations are not part of this release.
 */
export function DeliveryPage() {
  const { ent, can } = useAuth();
  const [range, setRange] = useState({ from: daysAgoIso(29), to: todayIso() });
  const [editing, setEditing] = useState(null);
  const channels = useChannels();
  const report = useDeliveryReport(range);
  const save = useChannelMutation((b) => (editing?.id ? deliveryApi.update({ id: editing.id, ...b }) : deliveryApi.create(b)), { onSuccess: () => setEditing(null) });
  const rows = report.data || [];
  const sum = (k) => rows.reduce((s, r) => s + Number(r[k] || 0), 0);
  const manage = can('food.delivery.manage');
  return (
    <div>
      <PageHeader title="Delivery channels" subtitle="Commission per channel and what each one owes you." actions={manage ? <Button onClick={() => setEditing({})}>Add channel</Button> : null} />
      <div className="grid gap-4">
        <Card title="Channels">
          {channels.isLoading ? <Spinner /> : <Table rows={channels.data || []} onRowClick={manage ? setEditing : undefined} columns={[
            { key: 'name', label: 'Channel' },
            { key: 'commissionRate', label: 'Commission', align: 'right', render: (c) => pct(Number(c.commissionRate)) },
            { key: 'isActive', label: 'Status', render: (c) => <Badge tone={c.isActive ? 'green' : 'slate'}>{c.isActive ? 'active' : 'off'}</Badge> },
          ]} empty="No channels yet." />}
          <ErrorText error={channels.error} />
        </Card>
        <Card title="Payout report">
          <div className="mb-3"><DateRangeBar value={range} onChange={setRange} /></div>
          <div className="mb-3 grid gap-3 sm:grid-cols-3"><Stat label="Delivery sales" value={money(sum('salesCents'), ent.currency)} /><Stat label="Commission" value={money(sum('commissionCents'), ent.currency)} /><Stat label="Net payout" value={money(sum('netPayoutCents'), ent.currency)} /></div>
          {report.isLoading ? <Spinner /> : <Table rows={rows} columns={[
            { key: 'name', label: 'Channel' }, { key: 'orders', label: 'Orders', align: 'right' },
            { key: 'salesCents', label: 'Sales', align: 'right', render: (r) => money(r.salesCents, ent.currency) },
            { key: 'commissionCents', label: 'Commission', align: 'right', render: (r) => money(r.commissionCents, ent.currency) },
            { key: 'netPayoutCents', label: 'Net payout', align: 'right', render: (r) => money(r.netPayoutCents, ent.currency) },
          ]} empty="No delivery sales in this period." />}
          <ErrorText error={report.error} />
        </Card>
      </div>
      {editing && <ChannelModal channel={editing} busy={save.isPending} error={save.error} onClose={() => setEditing(null)} onSave={(b) => save.mutate(b)} />}
    </div>
  );
}

function ChannelModal({ channel, busy, error, onClose, onSave }) {
  const form = useForm({ resolver: zodResolver(channelSchema), defaultValues: { name: channel.name || '', commissionRate: channel.commissionRate !== undefined ? Number(channel.commissionRate) : 0, isActive: channel.isActive ?? true } });
  return (
    <Modal open title={channel.id ? `Edit ${channel.name}` : 'New delivery channel'} onClose={onClose} footer={<Button loading={busy} onClick={form.handleSubmit(onSave)}>Save</Button>}>
      <div className="grid gap-3">
        <Field form={form} name="name" label="Name" placeholder="Own delivery, app name…" />
        <Field form={form} name="commissionRate" label="Commission %" type="number" step="0.01" min="0" max="100" />
        <CheckboxField form={form} name="isActive" label="Active" />
        <ErrorText error={error} />
      </div>
    </Modal>
  );
}
