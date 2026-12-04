import { describe, expect, it } from 'vitest';
import { categorySchema, toCategoryBody, toCategoryForm } from './category.schema.js';

describe('category form', () => {
  it('validates name and colour', () => {
    expect(categorySchema.safeParse({ name: '' }).success).toBe(false);
    expect(categorySchema.safeParse({ name: 'Soups', color: 'blue' }).success).toBe(false);
    expect(categorySchema.safeParse({ name: 'Soups', color: '#0ea5e9', sortOrder: '2' }).success).toBe(true);
  });
  it('builds the API body', () => {
    const v = categorySchema.parse({ name: 'Soups', color: '0ea5e9', sortOrder: '3', parentId: '' });
    expect(toCategoryBody(v)).toEqual({ name: 'Soups', parentId: null, color: '#0EA5E9', imageUrl: null, sortOrder: 3, isActive: true });
    expect(toCategoryForm(null, 5)).toMatchObject({ sortOrder: 5, isActive: true, color: '' });
  });
});
