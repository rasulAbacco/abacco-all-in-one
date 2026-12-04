import { Input, Select } from '../ui/index.jsx';

/** React Hook Form adapters for the shared inputs (errors come from the Zod resolver). */
export function Field({ form, name, label, type = 'text', hint, ...rest }) {
  const err = name.split('.').reduce((o, k) => o?.[k], form.formState.errors);
  const reg = form.register(name, type === 'number' ? { valueAsNumber: true } : undefined);
  return <Input label={label} type={type} hint={hint} error={err?.message} {...reg} {...rest} />;
}

export function SelectField({ form, name, label, options, ...rest }) {
  return <Select label={label} options={options} {...form.register(name)} {...rest} />;
}

export function CheckboxField({ form, name, label }) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" {...form.register(name)} /> {label}</label>;
}
