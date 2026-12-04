import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { BUSINESS_TYPES } from '../../shared/config/businessTypes.js';
import { AuthFrame } from './Login.jsx';

export function SelectBusiness() {
  const { businesses, selectBusiness } = useAuth();
  const navigate = useNavigate();
  return (
    <AuthFrame title="Choose a business">
      <ul className="space-y-2">
        {businesses.map((b) => (
          <li key={b.id}><button className="flex w-full items-center justify-between rounded-xl border p-3 text-left hover:bg-slate-50" onClick={async () => { await selectBusiness(b.id); navigate('/dashboard'); }}>
            <span><span className="block font-medium">{b.name}</span><span className="text-xs text-slate-500">{BUSINESS_TYPES[b.type]?.name} · {b.role?.name}</span></span><span aria-hidden>→</span>
          </button></li>
        ))}
        {!businesses.length && <li className="text-sm text-slate-600">Your user has no active business access. Ask your owner or admin.</li>}
      </ul>
    </AuthFrame>
  );
}
