/**
 * Next Abacco platform invoice number (AB-<year>-000001). Serialised with a transaction-scoped advisory lock,
 * so call it inside the transaction that inserts the invoice. Shared by Platform Admin and owner checkout.
 */
export async function nextPlatformInvoiceNumber(tx) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(424201)`;
  const rows = await tx.$queryRaw`SELECT COUNT(*)::int AS n FROM platform.platform_invoices`;
  return `AB-${new Date().getUTCFullYear()}-${String(rows[0].n + 1).padStart(6, '0')}`;
}
