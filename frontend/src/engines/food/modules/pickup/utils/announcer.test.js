import { describe, expect, it, vi } from 'vitest';
import { createAnnouncer } from './announcer.js';

describe('pickup call-out queue', () => {
  it('calls numbers one after another: banner, chime, then the words', async () => {
    const log = [];
    const a = createAnnouncer({
      show: (i) => log.push(`show ${i.key}`), hide: (i) => log.push(`hide ${i.key}`),
      chime: async () => log.push('chime'), say: async (t) => log.push(`say ${t}`), hold: async () => {},
    });
    a.push({ key: '1', text: 'Order 1' });
    await a.push({ key: '2', text: 'Order 2' });
    await vi.waitFor(() => expect(log.at(-1)).toBe('hide 2'));
    expect(log).toEqual(['show 1', 'chime', 'say Order 1', 'hide 1', 'show 2', 'chime', 'say Order 2', 'hide 2']);
  });
  it('stays silent (banner only) when sound or the voice is off', async () => {
    const say = vi.fn(); const chime = vi.fn();
    const a = createAnnouncer({ chime, say, hold: async () => {}, options: () => ({ sound: true, chime: true, announce: false }) });
    await a.push({ key: 'x', text: 'Order 3' });
    expect(chime).toHaveBeenCalledTimes(1);
    expect(say).not.toHaveBeenCalled();
    const b = createAnnouncer({ chime, say, hold: async () => {}, options: () => ({ sound: false, chime: true, announce: true }) });
    await b.push({ key: 'y', text: 'Order 4' });
    expect(chime).toHaveBeenCalledTimes(1);
  });
});
