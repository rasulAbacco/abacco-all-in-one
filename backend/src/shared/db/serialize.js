/**
 * Money is stored as BIGINT cents and quantities as NUMERIC. Prisma returns bigint and Decimal objects;
 * services and JSON work with plain numbers (safe up to 2^53 cents). This walker converts query results.
 */
function isDecimal(v) {
  return v !== null && typeof v === 'object' && typeof v.toNumber === 'function' && 'd' in v && 'e' in v;
}

export function toPlain(value) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'bigint') return Number(value);
  if (isDecimal(value)) return value.toNumber();
  if (value instanceof Date || Buffer.isBuffer?.(value)) return value;
  if (Array.isArray(value)) return value.map(toPlain);
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = toPlain(v);
    return out;
  }
  return value;
}

export const plainResultsExtension = {
  name: 'plain-results',
  query: {
    async $allOperations({ args, query }) {
      return toPlain(await query(args));
    },
  },
};
