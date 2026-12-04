import { mainDb } from '../db/mainClient.js';

/** Best-effort error capture for Platform Admin "error monitoring" (never throws). */
export function recordError({ requestId, code, message, path, status }) {
  mainDb.errorEvent.create({ data: { requestId, code, message, path, status } }).catch(() => {});
}
