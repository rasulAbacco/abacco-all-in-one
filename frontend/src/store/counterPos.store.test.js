import { beforeEach, describe, expect, it } from 'vitest';
import { useCounterPosStore } from './counterPos.store.js';

const latte = { id: 'p1', name: 'Latte', kind: 'MENU_ITEM', priceCents: 450 };
const large = { id: 'v2', name: 'Large', priceCents: 550 };
const oat = { id: 'm1', name: 'Oat milk', priceCents: 60 };
const s = () => useCounterPosStore.getState();

describe('counter POS cart', () => {
  beforeEach(() => s().clear());
  it('same drink, size and options stack; a different option is a new line', () => {
    s().addItem(latte, [oat], large); s().addItem(latte, [oat], large); s().addItem(latte, [], large);
    expect(s().draft.map((d) => [d.name, d.quantity, d.priceCents, d.modifiersCents])).toEqual([['Latte (Large)', 2, 550, 60], ['Latte (Large)', 1, 550, 0]]);
  });
  it('the free drink takes one cup off a line of several, and only one reward per order', () => {
    s().addItem(latte, [oat], large); s().addItem(latte, [oat], large); s().addItem(latte);
    const k = s().draft[0].key;
    s().toggleReward(k);
    expect(s().draft.map((d) => [d.quantity, d.reward])).toEqual([[1, false], [1, true], [1, false]]);
    s().toggleReward(s().draft[2].key);
    expect(s().draft.filter((d) => d.reward)).toHaveLength(1);
    expect(s().draft[2].reward).toBe(true);
    s().updateItem(s().draft[2].key, { quantity: 4 });
    expect(s().draft[2].quantity).toBe(1); // a reward stays one cup
  });
  it('picking a customer fills the call name; removing them drops the reward', () => {
    s().addItem(latte);
    s().setCustomer({ id: 'c1', name: 'Sam Rivera', stampCount: 9 });
    expect(s().callName).toBe('Sam');
    s().toggleReward(s().draft[0].key);
    s().setCustomer(null);
    expect(s().draft[0].reward).toBe(false);
  });
});
