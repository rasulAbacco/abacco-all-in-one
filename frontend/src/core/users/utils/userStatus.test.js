import { describe, expect, it } from 'vitest';
import { initials, lastSeen, roleTone, userStatus } from './userStatus.js';

describe('user status helpers', () => {
  it('picks the most important state', () => {
    expect(userStatus({ canSignIn: false, locked: true }).key).toBe('disabled');
    expect(userStatus({ canSignIn: true, locked: true }).key).toBe('locked');
    expect(userStatus({ canSignIn: true, mustChangePassword: true }).key).toBe('pending');
    expect(userStatus({ canSignIn: true }).key).toBe('active');
  });
  it('formats last sign-in', () => {
    const now = Date.parse('2026-12-01T12:00:00Z');
    expect(lastSeen(null, now)).toBe('Never');
    expect(lastSeen('2026-12-01T11:55:00Z', now)).toBe('5 min ago');
    expect(lastSeen('2026-12-01T09:00:00Z', now)).toBe('3 h ago');
    expect(lastSeen('2026-11-29T12:00:00Z', now)).toBe('2 days ago');
  });
  it('initials and role colours are stable', () => {
    expect(initials('Rasul Panari')).toBe('RP');
    expect(initials('')).toBe('?');
    expect(roleTone('CASHIER')).toBe(roleTone('CASHIER'));
    expect(roleTone('OWNER').background).toBe('#14392c');
  });
});
