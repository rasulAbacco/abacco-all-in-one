import { env } from '../../shared/config/env.js';
import { isLaunched } from '../../shared/config/businessTypes.js';
import { BusinessRuleError } from '../../shared/errors/index.js';

/** Whether customers may choose this platform: live platforms always; coming-soon ones only when the env flag allows it. */
export const canChoosePlatform = (type, allowComingSoon = env.ALLOW_COMING_SOON_PLATFORMS) => isLaunched(type) || Boolean(allowComingSoon);

/** Sign-up and Add business: refuse a platform that is still coming soon. (Platform Admin and the demo seed provision directly.) */
export function assertPlatformOpen(type, allowComingSoon = env.ALLOW_COMING_SOON_PLATFORMS) {
  if (!canChoosePlatform(type, allowComingSoon)) {
    throw new BusinessRuleError('This platform is coming soon and cannot be chosen yet. Live now: Restaurant, Supermarket and Coffee shop.', 'PLATFORM_COMING_SOON');
  }
}
