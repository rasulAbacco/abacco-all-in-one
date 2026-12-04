import { randomUUID } from 'node:crypto';
import { withSystem, withTenant } from '../../shared/db/transaction.js';
import { keyPrefix, storageDriver } from '../../integrations/storage/index.js';
import { NotFoundError, PlanLimitError, ValidationError } from '../../shared/errors/index.js';
import { writeAudit } from '../audit/audit.service.js';
import { can } from '../../shared/middleware/authorize.js';
import { ForbiddenError } from '../../shared/errors/index.js';

export const ALLOWED_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'application/pdf': 'pdf', 'text/csv': 'csv' };
export const MAX_BYTES = 5 * 1024 * 1024;
const MAGIC = { png: [0x89, 0x50, 0x4e, 0x47], jpg: [0xff, 0xd8, 0xff], pdf: [0x25, 0x50, 0x44, 0x46], webp: [0x52, 0x49, 0x46, 0x46] };
/** Item and category pictures: public (shown on the till and receipts), images only. */
export const IMAGE_ENTITIES = ['product-image', 'category-image'];
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
/** Address a picture is shown from: the bucket's public URL when set, else Abacco's media route. */
export const fileUrl = (f) => (IMAGE_ENTITIES.includes(f.entity) ? (storageDriver(f.storageDriver).publicUrl(f.storageKey) || `/api/v1/media/${f.id}`) : `/api/v1/files/${f.id}`);
const view = (f) => ({ ...f, url: fileUrl(f) });

/** Stored with the configured driver (local disk or Cloudflare R2). Keys are tenant-prefixed, never user-chosen. */
export const filesService = {
  upload: (ctx, { buffer, mimeType, fileName, entity, entityId }) => withTenant(ctx, async (tx) => {
    const ext = ALLOWED_TYPES[mimeType];
    if (!ext) throw new ValidationError({ file: ['This file type is not allowed.'] });
    const need = { 'product-image': 'catalog.product.manage', 'category-image': 'catalog.category.manage' }[entity];
    if (need && !can(ctx, need) && !can(ctx, 'catalog.product.manage')) throw new ForbiddenError('You cannot change item pictures.');
    if (IMAGE_ENTITIES.includes(entity) && !IMAGE_TYPES.includes(mimeType)) throw new ValidationError({ file: ['Pictures must be PNG, JPEG or WebP.'] });
    if (!buffer?.length || buffer.length > MAX_BYTES) throw new ValidationError({ file: ['File is empty or larger than 5 MB.'] });
    if (MAGIC[ext] && !MAGIC[ext].every((b, i) => buffer[i] === b)) throw new ValidationError({ file: ['File content does not match its type.'] });
    const used = await tx.fileObject.aggregate({ where: { businessId: ctx.businessId, deletedAt: null }, _sum: { sizeBytes: true } });
    const maxMb = ctx.plan?.limits?.maxStorageMb;
    if (maxMb && (Number(used._sum.sizeBytes || 0) + buffer.length) > maxMb * 1024 * 1024) throw new PlanLimitError('Storage limit reached for your plan.', 'STORAGE_LIMIT');
    const driver = storageDriver();
    const key = `${keyPrefix()}${ctx.businessId}/${randomUUID()}.${ext}`;
    await driver.put(key, buffer, mimeType);
    const f = await tx.fileObject.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, storageKey: key, storageDriver: driver.name, fileName: (fileName || `file.${ext}`).replace(/[^\w.\- ]/g, '_').slice(0, 120), mimeType, sizeBytes: buffer.length, entity, entityId, uploadedById: ctx.userId } });
    return { data: view(f) };
  }),
  get: (ctx, id) => withTenant(ctx, async (tx) => {
    const f = await tx.fileObject.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null } });
    if (!f) throw new NotFoundError('File');
    return { file: f, buffer: await storageDriver(f.storageDriver).get(f.storageKey) };
  }),
  list: (ctx, { entity, entityId }) => withTenant(ctx, async (tx) => ({ data: (await tx.fileObject.findMany({ where: { businessId: ctx.businessId, deletedAt: null, ...(entity ? { entity } : {}), ...(entityId ? { entityId } : {}) }, orderBy: { createdAt: 'desc' }, take: 200 })).map(view) })),
  /** Public picture (product / category image) by id; any other file is not found here. */
  async media(id) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new NotFoundError('File');
    const f = await withSystem((tx) => tx.fileObject.findFirst({ where: { id, deletedAt: null, entity: { in: IMAGE_ENTITIES } } }));
    if (!f) throw new NotFoundError('File');
    return { file: f, buffer: await storageDriver(f.storageDriver).get(f.storageKey) };
  },
  remove: (ctx, id) => withTenant(ctx, async (tx) => {
    const f = await tx.fileObject.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null } });
    if (!f) throw new NotFoundError('File');
    await tx.fileObject.update({ where: { id }, data: { deletedAt: new Date() } });
    await writeAudit(tx, ctx, 'file.deleted', { entity: 'file', entityId: id, before: { fileName: f.fileName } });
    return { data: { deleted: true } };
  }),
};
