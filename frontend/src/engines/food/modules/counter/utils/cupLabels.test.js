import { describe, expect, it } from 'vitest';
import { cupLabels, labelsDocument } from './cupLabels.js';

const order = {
  number: 'ORD-000012', customerName: 'Sam Rivera', meta: { callout: { number: 27, name: 'Sam' } },
  lines: [
    { name: 'Latte (Large)', quantity: '2', sentAt: '2026-12-07T10:00:00Z', modifiers: [{ name: 'Oat milk' }, { name: 'Extra shot' }], notes: 'extra hot', status: 'ACTIVE' },
    { name: 'Butter Croissant', quantity: '1', sentAt: null, modifiers: [], status: 'ACTIVE' },
    { name: 'Espresso', quantity: '1', sentAt: '2026-12-07T10:00:00Z', modifiers: [], status: 'VOIDED' },
    { name: 'Cappuccino', quantity: '1', sentAt: '2026-12-07T10:00:00Z', modifiers: [], compReason: 'Stamp card reward', status: 'ACTIVE' },
  ],
};

describe('cup labels', () => {
  it('one label per made drink with call number, name, options and "n of m"', () => {
    const labels = cupLabels(order);
    expect(labels).toHaveLength(3);
    expect(labels[0]).toMatchObject({ callNumber: 27, name: 'Sam', item: 'Latte (Large)', options: ['Oat milk', 'Extra shot'], notes: 'extra hot', index: 1, count: 3 });
    expect(labels[2]).toMatchObject({ item: 'Cappuccino', free: true, index: 3 });
  });
  it('offline sale (no number yet): uses the name typed at the till', () => {
    const labels = cupLabels({ lines: [{ name: 'Mocha', quantity: 1, made: true, modifiers: ['Iced'] }] }, { name: 'Ana' });
    expect(labels[0]).toMatchObject({ callNumber: null, name: 'Ana', options: ['Iced'], count: 1 });
  });
  it('builds a printable document, one cut per cup', () => {
    const doc = labelsDocument(cupLabels(order));
    expect(doc.lines.filter((l) => l.cut)).toHaveLength(3);
    expect(doc.lines[0].text).toBe('#27  Sam');
    expect(doc.lines.some((l) => l.text === '1 of 3 · ORD-000012')).toBe(true);
    expect(doc.lines.some((l) => l.text?.includes('FREE (stamp card)'))).toBe(true);
  });
});
