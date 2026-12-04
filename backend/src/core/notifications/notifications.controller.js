import { notificationsService as s } from './notifications.service.js';

export const notificationsController = {
  list: async (req, res) => res.json(await s.list(req.ctx, req.valid.query)),
  unread: async (req, res) => res.json(await s.unreadCount(req.ctx)),
  markRead: async (req, res) => res.json(await s.markRead(req.ctx, req.valid.body.ids)),
};
