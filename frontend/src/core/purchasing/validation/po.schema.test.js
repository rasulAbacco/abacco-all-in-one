import { describe, expect, it } from 'vitest';
import { poSchema, toPoBody, toPoForm } from './po.schema.js';
import { receiveSchema, toReceiveBody, toReceiveForm } from './receive.schema.js';
import { lineAmounts, poTotals, taxByRate } from '../utils/poMath.js';

const line = { productId: 'p1', quantity: '12', unitCost: '2.50', taxRate: '5' };
describe('purchase order form', () => {
  it('needs a supplier and at least one valid line, without duplicates', () => {
    expect(poSchema.safeParse({ supplierId: '', lines: [line] }).success).toBe(false);
    expect(poSchema.safeParse({ supplierId: 's1', lines: [] }).success).toBe(false);
    expect(poSchema.safeParse({ supplierId: 's1', lines: [{ ...line, quantity: '0' }] }).success).toBe(false);
    expect(poSchema.safeParse({ supplierId: 's1', lines: [line, line] }).success).toBe(false);
    expect(poSchema.safeParse({ supplierId: 's1', lines: [{ ...line, taxRate: '101' }] }).success).toBe(false);
  });
  it('builds the API body in cents and round-trips a saved PO', () => {
    const body = toPoBody(poSchema.parse({ supplierId: 's1', expectedAt: '2026-12-05', lines: [line] }));
    expect(body).toEqual({ supplierId: 's1', expectedAt: '2026-12-05', reference: null, notes: null, lines: [{ productId: 'p1', quantity: 12, unitCostCents: 250, taxRate: 5 }] });
    const form = toPoForm({ supplierId: 's1', expectedAt: '2026-12-05T00:00:00.000Z', lines: [{ productId: 'p1', quantity: 12, unitCostCents: 250, taxRate: 5 }] });
    expect(form.lines[0]).toEqual({ productId: 'p1', quantity: '12', unitCost: '2.50', taxRate: 5 });
    expect(form.expectedAt).toBe('2026-12-05');
  });
  it('matches the server maths for GST', () => {
    const a = lineAmounts({ quantity: 12, unitCostCents: 250, taxRate: 5 });
    const b = lineAmounts({ quantity: 2, unitCostCents: 500, taxRate: 18 });
    expect(a).toEqual({ totalCents: 3000, taxCents: 150 });
    expect(poTotals([a, b])).toEqual({ subtotalCents: 4000, taxCents: 330, totalCents: 4330 });
    expect(taxByRate([{ ...a, taxRate: 5 }, { ...b, taxRate: 18 }, { totalCents: 1, taxCents: 0, taxRate: 0 }])).toEqual([{ rate: 5, cents: 150 }, { rate: 18, cents: 180 }]);
  });
});

const po = { lines: [{ id: 'l1', remainingQty: 10, unitCostCents: 9000 }, { id: 'l2', remainingQty: 0, unitCostCents: 100 }, { id: 'l3', remainingQty: 4, unitCostCents: 500 }] };
describe('receive form', () => {
  it('prefills everything still due and skips finished lines', () => {
    const f = toReceiveForm(po);
    expect(f.lines.map((l) => [l.poLineId, l.quantity])).toEqual([['l1', 10], ['l3', 4]]);
    expect(toReceiveForm(po, false).lines[0].quantity).toBe('');
  });
  it('sends only lines that arrived, with an optional new cost and lot', () => {
    const v = receiveSchema.parse({ lines: [{ poLineId: 'l1', remaining: 10, quantity: '6', unitCost: '92.00', lotNumber: 'R1', expiresAt: '2027-01-01' }, { poLineId: 'l3', remaining: 4, quantity: '', unitCost: '5.00' }] });
    expect(toReceiveBody(v)).toEqual({ lines: [{ poLineId: 'l1', quantity: 6, unitCostCents: 9200, lotNumber: 'R1', expiresAt: '2027-01-01' }] });
  });
  it('rejects more than is due and an empty receipt', () => {
    expect(receiveSchema.safeParse({ lines: [{ poLineId: 'l1', remaining: 10, quantity: '11', unitCost: '1' }] }).success).toBe(false);
    expect(receiveSchema.safeParse({ lines: [{ poLineId: 'l1', remaining: 10, quantity: '', unitCost: '1' }] }).success).toBe(false);
  });
});
