import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { BUSINESS_TYPES } from '../../shared/config/businessTypes.js';
import { Button, ErrorText, Input } from '../../shared/ui/index.jsx';
import { AuthFrame } from './Login.jsx';

const ENGINE_LABEL = { food: 'Food & drink', retail: 'Retail', special: 'Hospitality & wholesale', health: 'Healthcare' };

export function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({ accountName: '', name: '', email: '', password: '', businessName: '', businessType: 'RESTAURANT', acceptTerms: false, acceptBaa: false, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const isHealth = BUSINESS_TYPES[f.businessType]?.engine === 'health';
  const groups = Object.values(BUSINESS_TYPES).reduce((a, t) => ({ ...a, [t.engine]: [...(a[t.engine] || []), t] }), {});
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError(null);
    try { await register({ ...f, accountName: f.accountName || f.businessName, acceptBaa: isHealth ? f.acceptBaa : undefined }); navigate('/dashboard'); } catch (err) { setError(err); } finally { setBusy(false); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <AuthFrame title="Start your 14-day free trial">
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700">Type of business</span>
          <select className="w-full rounded-xl border border-slate-300 px-3 py-2" value={f.businessType} onChange={set('businessType')}>
            {Object.entries(groups).map(([eng, types]) => <optgroup key={eng} label={ENGINE_LABEL[eng]}>{types.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}</optgroup>)}
          </select>
        </label>
        <Input label="Business name" required value={f.businessName} onChange={set('businessName')} />
        <Input label="Your name" required value={f.name} onChange={set('name')} />
        <Input label="Email" type="email" required autoComplete="username" value={f.email} onChange={set('email')} />
        <Input label="Password" type="password" required autoComplete="new-password" hint="At least 10 characters with letters and numbers." value={f.password} onChange={set('password')} />
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={f.acceptTerms} onChange={set('acceptTerms')} className="mt-1" /> I accept the Terms of Service and Privacy Policy.</label>
        {isHealth && <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={f.acceptBaa} onChange={set('acceptBaa')} className="mt-1" /> I accept the Business Associate Agreement (required for healthcare data).</label>}
        <ErrorText error={error} />
        <Button type="submit" className="w-full" loading={busy}>Create account</Button>
      </form>
      <p className="mt-4 text-center text-sm text-slate-600">Already have an account? <Link className="font-medium underline" to="/login">Sign in</Link></p>
    </AuthFrame>
  );
}
