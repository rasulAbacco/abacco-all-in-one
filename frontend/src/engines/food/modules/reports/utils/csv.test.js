import { describe, expect, it } from 'vitest';
import { toCsv } from './csv.js';

describe('toCsv', () => {
  it('quotes and neutralises formulas', () => {
    const out = toCsv([{ a: 'x,y', b: '=SUM(A1)' }, { a: 'he said "hi"', b: 3 }], [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]);
    expect(out).toBe('A,B\n"x,y",\'=SUM(A1)\n"he said ""hi""",3');
  });
});
