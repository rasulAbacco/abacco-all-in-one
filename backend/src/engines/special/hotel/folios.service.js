import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { requirePermissionOrOverride } from '../../../core/roles-permissions/overrides.service.js';
import { addDays, asDate, businessToday, ymd } from './hotel.dates.js';

/**
 * Folios: the guest bill while in house. Lines are never edited or deleted — corrections are posted as
 * negative 'adjustment' lines (needs hotel.folio.adjust or a manager override). Amounts are pre-tax; tax is
 * applied by the core order at check-out using the business's default tax rates.
 */
export const FOLIO_KINDS = ['room', 'food', 'minibar', 'laundry', 'phone', 'service', 'other', 'adjustment'];

export async function folioForReservation(tx, ctx, reservationId) {
  const f = await tx.hotelFolio.findFirst({ where: { reservationId, businessId: ctx.businessId }, include: { lines: { orderBy: { createdAt: 'asc' } } } });
  if (!f) throw new NotFoundError('Folio');
  return f;
}

export async function postLine(tx, ctx, folio, { kind, description, amountCents, postedOn }) {
  if (folio.status !== 'open') throw new BusinessRuleError('This folio is closed.', 'FOLIO_CLOSED');
  if (kind === 'adjustment' || amountCents < 0) requirePermissionOrOverride(ctx, 'hotel.folio.adjust', { folioId: folio.id, amountCents });
  const line = await tx.hotelFolioLine.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, folioId: folio.id, kind, description, amountCents, postedOn: asDate(postedOn || businessToday(ctx)), userId: ctx.userId } });
  await tx.hotelFolio.update({ where: { id: folio.id }, data: { balanceCents: { increment: amountCents } } });
  return line;
}

/** Posts the room charge for each night in [from, to) that is not posted yet (idempotent per night). */
export async function postRoomNights(tx, ctx, reservation, folio, from, to) {
  const posted = new Set(folio.lines.filter((l) => l.kind === 'room').map((l) => ymd(l.postedOn)));
  const out = [];
  for (let d = ymd(from); d < ymd(to); d = addDays(d, 1)) {
    if (posted.has(d)) continue;
    out.push(await postLine(tx, ctx, folio, { kind: 'room', description: `Room charge ${d}`, amountCents: Number(reservation.rateCents), postedOn: d }));
  }
  return out;
}

export const foliosService = {
  get: (ctx, reservationId) => withTenant(ctx, async (tx) => ({ data: await folioForReservation(tx, ctx, reservationId) })),
  post: (ctx, reservationId, input) => withTenant(ctx, async (tx) => {
    const folio = await folioForReservation(tx, ctx, reservationId);
    const line = await postLine(tx, ctx, folio, input);
    if (input.kind === 'adjustment' || input.amountCents < 0) await writeAudit(tx, ctx, 'hotel.folio.adjust', { entity: 'hotel_folio', entityId: folio.id, after: { amountCents: input.amountCents, description: input.description } });
    return { data: line };
  }),
  /** Night audit: posts tonight's room charge to every in-house guest. Safe to run more than once. */
  nightAudit: (ctx, { date }) => withTenant(ctx, async (tx) => {
    const day = date || businessToday(ctx);
    const inHouse = await tx.hotelReservation.findMany({ where: { businessId: ctx.businessId, status: 'CHECKED_IN', arrival: { lte: asDate(day) }, departure: { gt: asDate(day) } } });
    let posted = 0;
    for (const r of inHouse) {
      const folio = await folioForReservation(tx, ctx, r.id);
      posted += (await postRoomNights(tx, ctx, r, folio, day, addDays(day, 1))).length;
    }
    await writeAudit(tx, ctx, 'hotel.night_audit', { entity: 'business', entityId: ctx.businessId, after: { date: day, inHouse: inHouse.length, posted } });
    return { data: { date: day, inHouse: inHouse.length, posted } };
  }),
};
