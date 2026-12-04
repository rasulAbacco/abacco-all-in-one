import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { env } from '../../shared/config/env.js';
import { withTenant } from '../../shared/db/transaction.js';
import { NotFoundError, PlanLimitError, ValidationError } from '../../shared/errors/index.js';
import { writeAudit } from '../audit/audit.service.js';

export const ALLOWED_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'application/pdf': 'pdf', 'text/csv': 'csv' };
export const MAX_BYTES = 5 * 1024 * 1024;
const MAGIC = { png: [0x89, 0x50, 0x4e, 0x47], jpg: [0xff, 0xd8, 0xff], pdf: [0x25, 0x50, 0x44, 0x46], webp: [0x52, 0x49, 0x46, 0x46] };
const root = () => resolve(env.STORAGE_LOCAL_DIR);

/** Local storage driver (S3-compatible driver plugs in here). Keys are tenant-prefixed, never user-chosen. */
export const filesService = {
  upload: (ctx, { buffer, mimeType, fileName, entity, entityId }) => withTenant(ctx, async (tx) => {
    const ext = ALLOWED_TYPES[mimeType];
    if (!ext) throw new ValidationError({ file: ['This file type is not allowed.'] });
    if (!buffer?.length || buffer.length > MAX_BYTES) throw new ValidationError({ file: ['File is empty or larger than 5 MB.'] });
    if (MAGIC[ext] && !MAGIC[ext].every((b, i) => buffer[i] === b)) throw new ValidationError({ file: ['File content does not match its type.'] });
    const used = await tx.fileObject.aggregate({ where: { businessId: ctx.businessId, deletedAt: null }, _sum: { sizeBytes: true } });
    const maxMb = ctx.plan?.limits?.maxStorageMb;
    if (maxMb && (Number(used._sum.sizeBytes || 0) + buffer.length) > maxMb * 1024 * 1024) throw new PlanLimitError('Storage limit reached for your plan.', 'STORAGE_LIMIT');
    const key = `${ctx.businessId}/${randomUUID()}.${ext}`;
    await mkdir(join(root(), ctx.businessId), { recursive: true });
    await writeFile(join(root(), key), buffer);
    const f = await tx.fileObject.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, storageKey: key, fileName: (fileName || `file.${ext}`).replace(/[^\w.\- ]/g, '_').slice(0, 120), mimeType, sizeBytes: buffer.length, entity, entityId, uploadedById: ctx.userId } });
    return { data: f };
  }),
  get: (ctx, id) => withTenant(ctx, async (tx) => {
    const f = await tx.fileObject.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null } });
    if (!f) throw new NotFoundError('File');
    return { file: f, buffer: await readFile(join(root(), f.storageKey)) };
  }),
  list: (ctx, { entity, entityId }) => withTenant(ctx, async (tx) => ({ data: await tx.fileObject.findMany({ where: { businessId: ctx.businessId, deletedAt: null, ...(entity ? { entity } : {}), ...(entityId ? { entityId } : {}) }, orderBy: { createdAt: 'desc' }, take: 200 }) })),
  remove: (ctx, id) => withTenant(ctx, async (tx) => {
    const f = await tx.fileObject.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null } });
    if (!f) throw new NotFoundError('File');
    await tx.fileObject.update({ where: { id }, data: { deletedAt: new Date() } });
    await writeAudit(tx, ctx, 'file.deleted', { entity: 'file', entityId: id, before: { fileName: f.fileName } });
    return { data: { deleted: true } };
  }),
};
