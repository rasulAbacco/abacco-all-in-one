# Tenant operations (Platform Admin)

Platform Admin lives at `PLATFORM_PATH` (default `/abacco-hq`) with its own login and mandatory MFA.

* **Find an account**: Accounts → search by name/email → detail shows businesses, plan, users, usage.
* **Trial extension / plan change**: Subscriptions → Extend (days, reason) or Change plan. Record an offline payment with Record payment.
* **Suspend / reactivate**: Accounts → detail → Suspend (reason required). Suspended tenants can sign in but cannot write; LIMITED allows selling only.
* **Support access**: Impersonation (permission `impersonate`, reason ≥ 10 chars, 5–60 min, audited on both sides; API only, no UI yet).
* **Plans and modules**: Plans → New plan / edit modules and limits. Business-type modules come from the platform config (`shared/platforms`).
* **Feature flags / maintenance**: System.
* **Never** delete financial or medical records; cancel/void/refund create reversing entries instead.
