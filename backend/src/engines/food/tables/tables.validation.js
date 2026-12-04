import { z } from 'zod';

export const TABLE_STATUSES = ['FREE', 'OCCUPIED', 'RESERVED', 'CLEANING', 'BILL_REQUESTED'];
export const TABLE_SHAPES = ['square', 'round', 'rect', 'booth', 'bar'];
const uuid = z.string().uuid();
const geometry = {
  posX: z.number().int().min(0).max(5000), posY: z.number().int().min(0).max(5000),
  width: z.number().int().min(40).max(600), height: z.number().int().min(40).max(600), rotation: z.number().int().min(0).max(359),
};

export const areaBody = z.object({ name: z.string().trim().min(1).max(60), sortOrder: z.number().int().default(0), isActive: z.boolean().default(true) });
export const tableBody = z.object({
  areaId: uuid, name: z.string().trim().min(1).max(30), capacity: z.number().int().min(1).max(50).default(4), shape: z.enum(TABLE_SHAPES).default('square'),
  posX: geometry.posX.default(0), posY: geometry.posY.default(0), width: geometry.width.default(100), height: geometry.height.default(100), rotation: geometry.rotation.default(0),
});
export const tableUpdate = tableBody.partial().extend({ isActive: z.boolean().optional() });
/** Floor plan editor: saves every moved/resized table in one transaction. */
export const layoutBody = z.object({
  tables: z.array(z.object({ id: uuid, areaId: uuid.optional(), shape: z.enum(TABLE_SHAPES).optional(), capacity: z.number().int().min(1).max(50).optional(), ...geometry })).min(1).max(300),
});
export const statusBody = z.object({ status: z.enum(TABLE_STATUSES) });
export const openBody = z.object({ guests: z.number().int().min(1).max(100).default(2), notes: z.string().max(300).optional(), customerId: uuid.optional() });
export const transferBody = z.object({ toTableId: uuid });
export const mergeBody = z.object({ tableIds: z.array(uuid).min(1).max(10) });
export const assignServerBody = z.object({ serverId: uuid });
