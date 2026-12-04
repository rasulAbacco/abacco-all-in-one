import { useState } from 'react';
import { LuEye, LuEyeOff } from 'react-icons/lu';

export const inputCls = 'w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918] px-3 py-2 text-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20';
export const Err = ({ e }) => (e ? <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{e.message}</span> : null);

export function F({ label, name, form, wide, hint, ...props }) {
  return (
    <label className={`block text-sm ${wide ? 'sm:col-span-2' : ''}`}><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{label}</span>
      <input className={inputCls} {...form.register(name)} {...props} />
      {hint && !form.formState.errors[name] && <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
      <Err e={form.formState.errors[name]} />
    </label>
  );
}

/** Password / PIN input with a show-hide toggle. */
export function SecretField({ label, name, form, hint, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{label}</span>
      <span className="relative block">
        <input className={`${inputCls} pr-10 font-mono tracking-wide`} type={show ? 'text' : 'password'} autoComplete="new-password" {...form.register(name)} {...props} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide' : 'Show'} className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-slate-200">
          {show ? <LuEyeOff className="h-4 w-4" aria-hidden /> : <LuEye className="h-4 w-4" aria-hidden />}
        </button>
      </span>
      {hint && !form.formState.errors[name] && <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
      <Err e={form.formState.errors[name]} />
    </label>
  );
}
