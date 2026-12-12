import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { computeBill, changeDue } from './pricing.js';

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(here, p), 'utf8');

describe('shared code parity with the backend', () => {
  it('pricing.js and barcode.js are byte-identical copies (run scripts/sync-shared.js)', () => {
    expect(read('pricing.js')).toBe(read('../../../../backend/src/shared/pricing/pricing.js'));
    expect(read('promotions.js')).toBe(read('../../../../backend/src/shared/pricing/promotions.js'));
    expect(read('barcode.js')).toBe(read('../../../../backend/src/shared/utils/barcode.js'));
    expect(read('../config/businessTypes.js')).toBe(read('../../../../backend/src/shared/config/businessTypes.js'));
    expect(read('../config/modules.js')).toBe(read('../../../../backend/src/shared/config/modules.js'));
    expect(read('../config/plans.js')).toBe(read('../../../../backend/src/shared/config/plans.js'));
    expect(read('../../engines/food/modules/bar/utils/bar.rules.js')).toBe(read('../../../../backend/src/engines/food/bar/bar.rules.js'));
    expect(read('../../engines/food/modules/juice/utils/juice.rules.js')).toBe(read('../../../../backend/src/engines/food/juice/juice.rules.js'));
    expect(read('../../engines/food/modules/pickup/utils/pickup.rules.js')).toBe(read('../../../../backend/src/engines/food/pickup/pickup.rules.js'));
    expect(read('../../engines/retail/modules/trade/utils/trade.rules.js')).toBe(read('../../../../backend/src/engines/retail/trade/trade.rules.js'));
  });
  it('computes the same bill the server will', () => {
    const bill = computeBill({ lines: [{ quantity: 3, unitPriceCents: 400, taxRates: [{ code: 'ST', rate: 5 }] }, { quantity: 2.3, unitPriceCents: 150, taxRates: [{ code: 'ST', rate: 5 }] }, { quantity: 1, unitPriceCents: 300, taxRates: [{ code: 'ST', rate: 5 }] }] });
    expect(bill.totalCents).toBe(1937);
    expect(changeDue(2000, 1937)).toBe(63);
  });
});
