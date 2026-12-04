import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../shared/api/client.js';
import { useApi } from '../../shared/hooks/useApi.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { money, toCentsInput } from '../../shared/utils/format.js';
import { Button, ErrorText, Input, Modal, PageHeader, Select, Spinner, Table } from '../../shared/ui/index.jsx';
import { ImageField, Thumb } from '../../shared/components/ImageField.jsx';

/**
 * Config-driven list + create/edit screen used for the basic CRUD of all platforms (products, customers,
 * suppliers, rooms, licences, patients …). Each resource lists its endpoint, columns and form fields.
 * Field types: text, email, number, money (cents), date, checkbox, select (options | optionsFrom), textarea, image (picture upload).
 */
function FieldInput({ field, value, onChange, options, record }) {
  const common = { label: field.label, required: field.required };
  if (field.type === 'image') return <ImageField label={field.label} value={value} onChange={onChange} entity={field.entity} entityId={record?.id} name={record?.name} />;
  if (field.type === 'checkbox') return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />{field.label}</label>;
  if (field.type === 'select') return <Select {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} options={[{ value: '', label: field.placeholder || '—' }, ...(options || field.options || [])]} />;
  if (field.type === 'textarea') return <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{field.label}</span><textarea className="w-full rounded-xl border border-slate-300 dark:border-white/15 px-3 py-2" rows={3} value={value ?? ''} onChange={(e) => onChange(e.target.value)} /></label>;
  if (field.type === 'money') return <Input {...common} inputMode="decimal" value={value === undefined || value === null ? '' : (value / 100).toFixed(2)} onChange={(e) => onChange(toCentsInput(e.target.value))} />;
  if (field.type === 'number') return <Input {...common} type="number" step="any" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} />;
  return <Input {...common} type={field.type || 'text'} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
}

export function ResourceForm({ fields, initial, onSubmit, onCancel, submitLabel = 'Save' }) {
  const [values, setValues] = useState(initial || {});
  const [opts, setOpts] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fields.filter((f) => f.optionsFrom).forEach((f) => api.get(f.optionsFrom.path, { query: f.optionsFrom.query }).then((r) => {
      const rows = (Array.isArray(r.data) ? r.data : r.data?.rates || r.data?.data || []).filter(f.optionsFrom.filter || (() => true));
      setOpts((o) => ({ ...o, [f.key]: rows.map((x) => ({ value: x[f.optionsFrom.value || 'id'], label: f.optionsFrom.label ? f.optionsFrom.label(x) : x.name })) }));
    }).catch(() => {}));
  }, [fields]);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      const body = {};
      for (const f of fields) if (!f.attr && values[f.key] !== undefined && values[f.key] !== '' && !f.readOnly) body[f.key] = f.toApi ? f.toApi(values[f.key]) : values[f.key];
      // Fields stored in the record's attributes JSON (attr: 'snap'): merged so other attributes are kept.
      if (fields.some((f) => f.attr)) {
        const attributes = { ...(initial?.attributes || {}) };
        for (const f of fields.filter((x) => x.attr)) {
          const v = values.attributes?.[f.attr];
          if (v === undefined || v === '' || v === null || v === false) delete attributes[f.attr]; else attributes[f.attr] = v;
        }
        body.attributes = attributes;
      }
      await onSubmit(body);
    } catch (err) { setError(err); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => (f.section
          ? <h4 key={f.key} className="pt-2 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:col-span-2 dark:text-slate-400">{f.section}</h4>
          : <div key={f.key} className={f.wide || f.type === 'textarea' ? 'sm:col-span-2' : ''}><FieldInput field={f} value={f.attr ? values.attributes?.[f.attr] : values[f.key]} options={opts[f.key]} record={values}
            onChange={(v) => setValues((s) => (f.attr ? { ...s, attributes: { ...(s.attributes || {}), [f.attr]: v } } : { ...s, [f.key]: v }))} /></div>))}
      </div>
      <ErrorText error={error} />
      {error?.details?.fieldErrors && <ul className="text-xs text-red-600 dark:text-red-400">{Object.entries(error.details.fieldErrors).map(([k, v]) => <li key={k}>{k}: {v.join(', ')}</li>)}</ul>}
      <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button><Button type="submit" loading={busy}>{submitLabel}</Button></div>
    </form>
  );
}

export function ResourcePage({ config }) {
  const { can, ent } = useAuth();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null); // {} for new, row for edit
  const list = useApi(() => api.get(config.endpoint, { query: { ...(config.query || {}), ...(config.searchParam && q ? { [config.searchParam]: q } : {}) }, base: config.base }).then((r) => (config.pick ? config.pick(r) : Array.isArray(r.data) ? r.data : r.data?.data || [])), [config.endpoint, q]);
  const editingId = editing?.[config.rowKey || 'id'];
  // Memoised: the form re-loads select options whenever its field list changes.
  const formFields = useMemo(() => [...((editingId && config.editFields) || config.fields || []), ...(config.extraFields?.(ent) || [])], [editingId, config, ent]);
  const canCreate = config.fields && (!config.createPerm || can(config.createPerm));
  const canEdit = config.editable !== false && config.fields && (!config.editPerm || can(config.editPerm || config.createPerm));
  const cols = config.columns.map((c) => (c.money ? { ...c, right: true, render: (r) => money(r[c.key], ent?.currency) } : c.image ? { ...c, render: (r) => <Thumb url={r[c.key]} name={r.name} size="h-9 w-9" /> } : c));
  const save = async (body) => {
    if (editing?.[config.rowKey || 'id']) await api.patch(`${config.updateEndpoint || config.endpoint}/${editing[config.rowKey || 'id']}`, config.toUpdate ? config.toUpdate(body) : body, { base: config.base });
    else await api.post(config.createEndpoint || config.endpoint, config.toCreate ? config.toCreate(body) : body, { base: config.base, idempotent: config.idempotent });
    setEditing(null); list.reload();
  };
  return (
    <div>
      <PageHeader title={config.title} subtitle={config.subtitle} actions={<>
        {config.searchParam && <input aria-label="Search" placeholder="Search…" className="rounded-xl border px-3 py-2 text-sm" value={q} onChange={(e) => setQ(e.target.value)} />}
        {canCreate && <Button onClick={() => setEditing({ ...(config.defaults || {}) })}>{config.newLabel || 'New'}</Button>}
        {config.actions}
      </>} />
      <ErrorText error={list.error} />
      {list.loading ? <Spinner /> : <div className="rounded-2xl border bg-white dark:bg-[#151918] p-2"><Table columns={cols} rows={list.data} rowKey={config.rowKey || 'id'} empty={config.empty} onRowClick={config.onRowClick || (config.rowLink ? (r) => navigate(config.rowLink(r)) : null) || (canEdit ? (r) => setEditing(config.toForm ? config.toForm(r) : r) : undefined)} /></div>}
      <Modal open={!!editing} wide title={editing?.[config.rowKey || 'id'] ? `Edit ${config.singular || 'record'}` : `New ${config.singular || 'record'}`} onClose={() => setEditing(null)}>
        {editing && <ResourceForm fields={formFields} initial={editing} onSubmit={save} onCancel={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}
