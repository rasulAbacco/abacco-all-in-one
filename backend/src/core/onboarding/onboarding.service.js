import { mainDb } from '../../shared/db/mainClient.js';
import { withSystem } from '../../shared/db/transaction.js';
import { hashPassword } from '../../shared/crypto/index.js';
import { ConflictError } from '../../shared/errors/index.js';
import { provisionBusiness } from '../businesses/provisioning.service.js';
import { assertPlatformOpen } from '../businesses/platformAvailability.js';
import { authService } from '../auth/auth.service.js';

export const onboardingService = {
  /** Signup: account → owner user → first business (trial) → signed in. */
  async register(input, meta) {
    assertPlatformOpen(input.businessType);
    const exists = await mainDb.user.findUnique({ where: { email: input.email } });
    if (exists) throw new ConflictError('An account with this email already exists. Sign in instead.', 'EMAIL_TAKEN');
    const passwordHash = await hashPassword(input.password);
    await withSystem(async (tx) => {
      const account = await tx.account.create({ data: { name: input.accountName, email: input.email, phone: input.phone, country: input.country, currency: input.currency } });
      const user = await tx.user.create({ data: { accountId: account.id, email: input.email, name: input.name, phone: input.phone, passwordHash, isOwner: true } });
      await provisionBusiness(tx, { accountId: account.id, ownerUserId: user.id, type: input.businessType, name: input.businessName, country: input.country, currency: input.currency, timezone: input.timezone, email: input.email, phone: input.phone });
      await tx.auditLog.create({ data: { accountId: account.id, userId: user.id, action: 'account.registered', entity: 'account', entityId: account.id, meta: { businessType: input.businessType, baaAccepted: !!input.acceptBaa, termsAcceptedAt: new Date().toISOString() } } });
    });
    return authService.login({ email: input.email, password: input.password }, meta);
  },
};
