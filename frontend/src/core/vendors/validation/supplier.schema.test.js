import { describe, expect, it } from 'vitest';
import { supplierSchema, toSupplierBody, toSupplierForm } from './supplier.schema.js';

describe('supplier form', () => {
  it('needs a name and a valid email when given', () => {
    expect(supplierSchema.safeParse({ name: '' }).success).toBe(false);
    expect(supplierSchema.safeParse({ name: 'Metro', email: 'nope' }).success).toBe(false);
    expect(supplierSchema.safeParse({ name: 'Metro', email: '', phone: '+91 98765-43210' }).success).toBe(true);
  });
  it('sends blank optional fields as null and trims text', () => {
    const body = toSupplierBody(supplierSchema.parse({ name: ' Metro ', email: '', paymentTerms: 'Net 15 ' }));
    expect(body).toMatchObject({ name: 'Metro', email: null, contactName: null, paymentTerms: 'Net 15', isActive: true });
  });
  it('turns a saved supplier into form values', () => {
    expect(toSupplierForm({ name: 'Metro', email: null, isActive: false })).toMatchObject({ name: 'Metro', email: '', isActive: false });
  });
});
