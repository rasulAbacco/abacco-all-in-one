# Incident response (technical checklist)

1. **Contain**: turn on maintenance mode (Platform → System) or suspend the affected account (Accounts → Suspend, reason required). For the Platform API, tighten `PLATFORM_IP_ALLOWLIST`. Revoke compromised devices/sessions.
2. **Preserve evidence**: export the tenant audit log, the Platform internal audit, the PHI access log (Health DB `phi_access_log`) and API logs (request ids correlate them). Do not delete records.
3. **Rotate** affected secrets (`secret-rotation.md`).
4. **Assess**: which tenants, whether PHI was involved (PHI access log, break-glass entries).
5. **Notify**: follow your legal obligations (e.g. HIPAA breach notification, GDPR 72 h). This is a legal process outside the software.
6. **Recover** from backups if data was altered (`backup-and-restore.md`), then write a post-incident review.
