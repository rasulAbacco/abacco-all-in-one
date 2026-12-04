/**
 * Human numbers per business (ORD-000045, INV-000123) from core.number_sequences.
 * The upsert locks the row, so concurrent sales never get the same number. Call inside withTenant.
 */
export async function nextNumber(tx, businessId, type, prefix, padding = 6) {
  const rows = await tx.$queryRaw`
    INSERT INTO core.number_sequences (business_id, type, prefix, next_value, padding)
    VALUES (${businessId}::uuid, ${type}, ${prefix}, 2, ${padding})
    ON CONFLICT (business_id, type) DO UPDATE SET next_value = core.number_sequences.next_value + 1
    RETURNING next_value - 1 AS value, prefix, padding`;
  const { value, prefix: p, padding: pad } = rows[0];
  return `${p}-${String(Number(value)).padStart(Number(pad), '0')}`;
}
