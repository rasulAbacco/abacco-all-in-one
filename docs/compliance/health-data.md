# Health data (PHI) handling

**No compliance certification is claimed.** HIPAA (or local equivalents) compliance depends on a risk
assessment, policies, training, signed Business Associate Agreements (BAAs) with every vendor that stores
or processes PHI, and operational controls. The software provides technical safeguards that support it.

## Technical safeguards implemented
| Area | What the code does |
|---|---|
| Data separation | Patient records, appointments, encounters, notes, clinical records, consents, admissions and health invoices live only in the **Health DB** (`HEALTH_DATABASE_URL`, schema `health`). The Main DB never stores names, DOB, diagnoses or notes for patients. |
| Revenue without PHI | Health payments create `RevenueEntry` rows in the Main DB with amount, date and an opaque source reference only; a reconcile job repairs gaps. |
| Access control | `health.patient.*`, `health.record.view/write`, `health.billing.manage`, `health.phi.audit.view`; clinical sections require record permissions. |
| Break-glass | Users holding only `health.breakglass` can open a chart in an emergency by giving a reason (`X-Break-Glass-Reason`); the access is flagged in the log. |
| Audit | Append-only `PhiAccessLog` in the Health DB (who, which patient, which section, action, reason, break-glass, IP, request id), written in the same transaction as the access; viewable by the privacy officer. Main DB audit entries for health actions carry ids only. |
| Encryption | Insurance details encrypted with AES-256-GCM at the application layer; use encrypted storage at rest and TLS in transit at the infrastructure layer. |
| Integrity | Signed clinical notes cannot be edited; corrections are addenda. Health records are not hard-deleted by the application. |
| Caching | `Cache-Control: no-store` on all `/api/v1/health` responses; the offline PWA cache excludes health data; logs redact PHI fields. |
| Onboarding | Registering a health business requires accepting the BAA terms checkbox (recorded). |
| Kill switch | `HEALTH_ENABLED=false` removes all health routes. |

## Operator responsibilities (not covered by code)
* Host the Health DB, backups and file storage only with providers that sign a BAA; keep PHI out of email/SMS bodies.
* Restrict database access to the app and owner roles; enable encryption at rest and point-in-time recovery.
* Review the PHI access log regularly (especially break-glass entries) and keep logs for the retention period your regulator requires.
* Run a documented risk analysis, workforce training, incident response and breach notification process.
