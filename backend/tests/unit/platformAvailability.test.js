import { describe, expect, it } from 'vitest';
import { assertPlatformOpen, canChoosePlatform } from '../../src/core/businesses/platformAvailability.js';
import { BUSINESS_TYPE_KEYS, LAUNCHED_TYPE_KEYS } from '../../src/shared/config/businessTypes.js';

describe('platform availability (sign-up and Add business)', () => {
  it('only Restaurant, Supermarket, Coffee shop, Pub & bar, Juice center, Fast food and Hardware store are live', () => {
    expect([...LAUNCHED_TYPE_KEYS].sort()).toEqual(['COFFEE_SHOP', 'FAST_FOOD', 'HARDWARE_STORE', 'JUICE_CENTER', 'PUB_BAR', 'RESTAURANT', 'SUPERMARKET']);
  });
  it('refuses every coming-soon platform unless the env flag allows it', () => {
    for (const key of BUSINESS_TYPE_KEYS) {
      const live = LAUNCHED_TYPE_KEYS.includes(key);
      expect(canChoosePlatform(key, false)).toBe(live);
      expect(canChoosePlatform(key, true)).toBe(true);
      if (live) expect(() => assertPlatformOpen(key, false)).not.toThrow();
      else expect(() => assertPlatformOpen(key, false)).toThrow(expect.objectContaining({ code: 'PLATFORM_COMING_SOON' }));
    }
  });
  it('refuses unknown platform keys', () => {
    expect(canChoosePlatform('NOPE', false)).toBe(false);
  });
});
