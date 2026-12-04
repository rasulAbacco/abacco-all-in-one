/** Pure entitlement rules (unit-tested). No I/O. */
import { BUSINESS_TYPES } from '../../shared/config/businessTypes.js';
import { MODULES } from '../../shared/config/modules.js';

const DAY = 86400000;

/**
 * Plan state from subscription dates (Blueprint 4.15):
 * before period end → TRIAL/ACTIVE · +graceDays → GRACE · +limitedDays → LIMITED · after → SUSPENDED.
 * Explicit SUSPENDED / CANCELLED set by the platform always win.
 */
export function computePlanState(sub, now = new Date()) {
  if (!sub) return { state: 'SUSPENDED', daysOverdue: null, reason: 'NO_SUBSCRIPTION' };
  if (sub.status === 'SUSPENDED' || sub.status === 'CANCELLED') return { state: sub.status, daysOverdue: null };
  const end = new Date(sub.status === 'TRIAL' && sub.trialEndsAt ? sub.trialEndsAt : sub.currentPeriodEnd).getTime();
  const t = now.getTime();
  if (t <= end) return { state: sub.status === 'TRIAL' ? 'TRIAL' : 'ACTIVE', daysLeft: Math.ceil((end - t) / DAY) };
  const daysOverdue = Math.ceil((t - end) / DAY);
  const grace = sub.graceDays ?? 7;
  const limited = sub.limitedDays ?? 15;
  if (daysOverdue <= grace) return { state: 'GRACE', daysOverdue };
  if (daysOverdue <= limited) return { state: 'LIMITED', daysOverdue };
  return { state: 'SUSPENDED', daysOverdue };
}

/** Enabled module keys for a business. */
export function computeModules({ businessType, businessModules = [], plan, subscription, platformDisabled = false }) {
  const type = BUSINESS_TYPES[businessType];
  if (!type || platformDisabled) return Object.keys(MODULES).filter((k) => MODULES[k].always);
  const set = new Set(type.modules);
  for (const m of businessModules) {
    if (m.enabled) set.add(m.moduleKey); else set.delete(m.moduleKey);
  }
  const planModules = plan?.modules || [];
  if (!planModules.includes('*')) {
    for (const k of [...set]) if (!planModules.includes(k) && !MODULES[k]?.always) set.delete(k);
  }
  const overrides = subscription?.moduleOverrides || {};
  for (const [k, on] of Object.entries(overrides)) { if (on) set.add(k); else set.delete(k); }
  for (const k of Object.keys(MODULES)) if (MODULES[k].always) set.add(k);
  // Engine boundary: a module of another engine can never be enabled.
  for (const k of [...set]) {
    const eng = MODULES[k]?.engine;
    if (!MODULES[k] || (eng && eng !== type.engine)) set.delete(k);
  }
  // Dependencies
  let changed = true;
  while (changed) {
    changed = false;
    for (const k of [...set]) {
      if ((MODULES[k].requires || []).some((r) => !set.has(r))) { set.delete(k); changed = true; }
    }
  }
  return [...set].sort();
}

export function computeLimits(plan, subscription) {
  const o = subscription?.limitOverrides || {};
  return {
    maxUsers: o.maxUsers ?? plan?.maxUsers ?? 5,
    maxBranches: o.maxBranches ?? plan?.maxBranches ?? 1,
    maxDevices: o.maxDevices ?? plan?.maxDevices ?? 2,
    maxStorageMb: o.maxStorageMb ?? plan?.maxStorageMb ?? 1024,
  };
}

/** Whether a plan may be sold to a business of this engine/type (empty lists = any). */
export function planFitsBusiness(plan, { engine, type }) {
  if (!plan || plan.isArchived) return false;
  if (plan.engines?.length && !plan.engines.includes(engine)) return false;
  if (plan.businessTypes?.length && !plan.businessTypes.includes(type)) return false;
  return true;
}
