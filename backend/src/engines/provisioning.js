import { foodEngine } from './food/index.js';
import { retailEngine } from './retail/index.js';
import { specialEngine } from './special/index.js';
import { healthEngine } from './health/index.js';

/** Registers each engine's hooks (orders, provisioning, dashboard) once per process (app startup and seeds). */
let done = false;
export function registerEngineProvisioning() {
  if (done) return;
  done = true;
  for (const e of [foodEngine, retailEngine, specialEngine, healthEngine]) e.register();
}
