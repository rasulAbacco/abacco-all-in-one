/** Append-only internal audit (invisible to customers). Never pass secrets in details. */
export function platformAudit(tx, req, action, { targetType, targetId, accountId, details = {} } = {}) {
  return tx.internalAuditLog.create({ data: { platformUserId: req.admin?.id ?? null, action, targetType, targetId: targetId ? String(targetId) : null, accountId: accountId ?? null, details, ip: req.ip, requestId: req.id } });
}
