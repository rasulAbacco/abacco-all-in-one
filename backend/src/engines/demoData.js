import { foodEngine } from './food/index.js';
import { retailEngine } from './retail/index.js';
import { specialEngine } from './special/index.js';
import { healthEngine } from './health/index.js';

/** Demo data seeders per business type (development and staging only). */
export const DEMO_SEEDERS = { ...foodEngine.demo, ...retailEngine.demo, ...specialEngine.demo, ...healthEngine.demo };
