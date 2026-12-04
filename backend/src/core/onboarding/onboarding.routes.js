import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { validate } from '../../shared/middleware/validate.js';
import { authLimiter } from '../../shared/middleware/rateLimiter.js';
import { onboardingController as c } from './onboarding.controller.js';
import { registerBody } from './onboarding.validation.js';

export const onboardingRoutes = Router();
onboardingRoutes.post('/register', authLimiter, validate({ body: registerBody }), h(c.register));
