import { describe, expect, it } from 'vitest';
import { moveItemsSchema, quickCustomerSchema } from './ordering.schema.js';

const id = '01a22cf3-a972-7e00-84b6-9f7d2dfdd3b2';

describe('POS schemas', () => {
  it('quick customer needs a name; phone is optional but must look like a phone number', () => {
    expect(quickCustomerSchema.safeParse({ name: 'Asha', phone: '' }).success).toBe(true);
    expect(quickCustomerSchema.safeParse({ name: 'Asha', phone: '+91 98450 12345' }).success).toBe(true);
    expect(quickCustomerSchema.safeParse({ name: ' ', phone: '' }).success).toBe(false);
    expect(quickCustomerSchema.safeParse({ name: 'Asha', phone: 'call me' }).success).toBe(false);
  });
  it('move needs a table and at least one item', () => {
    expect(moveItemsSchema.safeParse({ toTableId: id, lineIds: [id] }).success).toBe(true);
    expect(moveItemsSchema.safeParse({ toTableId: '', lineIds: [id] }).success).toBe(false);
    expect(moveItemsSchema.safeParse({ toTableId: id, lineIds: [] }).success).toBe(false);
  });
});
