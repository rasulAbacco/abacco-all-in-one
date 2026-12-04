/** Error classes mapped to the architecture's HTTP contract: { error: { code, message, details, requestId } }. */
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export class ValidationError extends AppError {
  constructor(details, message = 'Some fields are not valid.') { super(422, 'VALIDATION_FAILED', message, details); }
}
export class AuthError extends AppError {
  constructor(message = 'Please sign in again.', code = 'UNAUTHENTICATED') { super(401, code, message); }
}
export class ForbiddenError extends AppError {
  constructor(message = "You don't have access to this.", code = 'PERMISSION_DENIED', details) { super(403, code, message, details); }
}
export class NotFoundError extends AppError {
  constructor(what = 'Record') { super(404, 'NOT_FOUND', `${what} not found.`); }
}
export class ConflictError extends AppError {
  constructor(message = 'This record changed or already exists.', code = 'CONFLICT', details) { super(409, code, message, details); }
}
export class OverrideRequiredError extends AppError {
  constructor(permission, details = {}) {
    super(409, 'OVERRIDE_REQUIRED', 'Manager approval is needed for this action.', { permission, ...details });
  }
}
export class PlanLimitError extends AppError {
  constructor(message = 'Your plan does not allow this.', code = 'PLAN_LIMIT', details) { super(402, code, message, details); }
}
export class RateLimitError extends AppError {
  constructor() { super(429, 'RATE_LIMITED', 'Too many requests. Please slow down.'); }
}
export class IntegrationError extends AppError {
  constructor(message = 'The connected service did not respond.') { super(502, 'INTEGRATION_FAILED', message); }
}
export class BusinessRuleError extends AppError {
  constructor(message, code = 'BUSINESS_RULE', details) { super(422, code, message, details); }
}
