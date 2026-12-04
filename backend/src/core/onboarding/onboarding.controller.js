import { onboardingService } from './onboarding.service.js';
import { REFRESH_COOKIE, refreshCookieOptions } from '../auth/auth.tokens.js';

export const onboardingController = {
  register: async (req, res) => {
    const { refreshToken, ...session } = await onboardingService.register(req.valid.body, { ip: req.ip, userAgent: req.get('user-agent') });
    if (refreshToken) res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
    res.status(201).json({ data: session });
  },
};
