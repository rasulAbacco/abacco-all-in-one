import { describe, expect, it } from 'vitest';
import { SHAPE_OPTIONS, TABLE_SHAPE, tableShape, tableBox } from './tableShape.js';
import { TABLE_SHAPES } from '../validation/tables.schema.js';

describe('tableShape', () => {
  it('covers every shape the form and the API accept', () => {
    expect(Object.keys(TABLE_SHAPE)).toEqual(TABLE_SHAPES);
    expect(SHAPE_OPTIONS.map((o) => o.value)).toEqual(TABLE_SHAPES);
  });

  it('draws each shape differently', () => {
    const looks = TABLE_SHAPES.map((s) => `${TABLE_SHAPE[s].outline}|${TABLE_SHAPE[s].size.width}x${TABLE_SHAPE[s].size.height}`);
    expect(new Set(looks).size).toBe(TABLE_SHAPES.length);
  });

  it('round is a circle, not a pill', () => {
    expect(tableShape('round').outline).toContain('rounded-[50%]');
    expect(tableShape('round').size.width).toBe(tableShape('round').size.height);
  });

  it('falls back to square for unknown shapes', () => {
    expect(tableShape('hexagon')).toBe(TABLE_SHAPE.square);
    expect(tableShape(undefined)).toBe(TABLE_SHAPE.square);
  });
});

describe('tableBox (floor plan placement)', () => {
  it('draws a round table saved with a non-square size as a centred circle, never an oval', () => {
    expect(tableBox({ shape: 'round', posX: 20, posY: 40, width: 180, height: 100 })).toEqual({ left: 60, top: 40, width: 100, height: 100 });
    expect(tableBox({ shape: 'round', posX: 0, posY: 0, width: 80, height: 120 })).toEqual({ left: 0, top: 20, width: 80, height: 80 });
  });
  it('keeps the saved box for other shapes and for round tables that are already square', () => {
    expect(tableBox({ shape: 'rect', posX: 5, posY: 6, width: 180, height: 100 })).toEqual({ left: 5, top: 6, width: 180, height: 100 });
    expect(tableBox({ shape: 'round', posX: 5, posY: 6, width: 110, height: 110 })).toEqual({ left: 5, top: 6, width: 110, height: 110 });
  });
});
