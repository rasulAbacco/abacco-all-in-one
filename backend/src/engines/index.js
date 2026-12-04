import { foodEngine } from './food/index.js';
import { retailEngine } from './retail/index.js';
import { specialEngine } from './special/index.js';
import { healthEngine } from './health/index.js';
import { registerEngineProvisioning } from './provisioning.js';

/** Industry engines. Each engine mounts its own routes under /api/v1/<engine>/… and registers hooks. */
export const ENGINES_LIST = [foodEngine, retailEngine, specialEngine, healthEngine];

/** Engine routes that take their own public credentials (mounted before staff authentication). */
export function mountPublicEngines(v1) {
  for (const e of ENGINES_LIST) e.mountPublic?.(v1);
}

export function mountEngines(v1) {
  registerEngineProvisioning();
  for (const e of ENGINES_LIST) e.mount(v1);
}
