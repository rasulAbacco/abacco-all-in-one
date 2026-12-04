import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError } from '../../../shared/errors/index.js';
import { dayRange } from '../../../shared/utils/dates.js';
import { notificationsService } from '../../../core/notifications/notifications.service.js';

/** Safe ranges (°F) used to auto-flag readings; businesses can still record a pass/fail manually. */
const RANGES = { fridge: [33, 41], freezer: [-10, 0], hot_holding: [135, 212], cooking: [145, 400], cooling: [33, 70] };

export const foodSafetyService = {
  log: (ctx, input) => withTenant(ctx, async (tx) => {
    const range = RANGES[input.kind];
    let passed = input.passed;
    if (passed === undefined) passed = range && input.reading !== undefined ? input.reading >= range[0] && input.reading <= range[1] : true;
    if (!passed && !input.correctiveAction) throw new BusinessRuleError('Record the corrective action for a failed check.', 'CORRECTIVE_ACTION_REQUIRED', { range });
    const row = await tx.foodSafetyLog.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, kind: input.kind, subject: input.subject, reading: input.reading, unit: input.unit || (range ? 'F' : null), passed, correctiveAction: input.correctiveAction, userId: ctx.userId } });
    if (!passed) await notificationsService.notify(tx, ctx, { type: 'food.safety.failed', title: `Food safety check failed: ${input.subject}`, body: `${input.kind} reading ${input.reading ?? ''}${row.unit ?? ''}. Action: ${input.correctiveAction}`, data: { logId: row.id } });
    return { data: row };
  }),
  list: (ctx, { from, to, kind }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, ctx.timezone);
    const rows = await tx.foodSafetyLog.findMany({ where: { businessId: ctx.businessId, createdAt: { gte: start, lt: end }, ...(kind ? { kind } : {}) }, orderBy: { createdAt: 'desc' } });
    return { data: { rows, failed: rows.filter((r) => !r.passed).length, ranges: RANGES } };
  }),
};
