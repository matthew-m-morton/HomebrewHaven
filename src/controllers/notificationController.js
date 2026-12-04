import { listNotifications, markRead, markAllRead } from '../models/notificationModel.js';
import { notFound } from '../middleware/errorHandler.js';
import { timeAgo } from '../utils/timeAgo.js';

const isInternalPath = (p) => typeof p === 'string' && p.startsWith('/') && !p.startsWith('//');

export async function list(req, res) {
  const notifications = await listNotifications(req.user.id);
  res.render('notifications/index', { title: 'Notifications', notifications, timeAgo });
}

// Marks one read, then follows its link if it has one
export async function open(req, res, next) {
  const { id } = req.params;
  if (!/^[1-9]\d{0,8}$/.test(id)) return notFound(req, res, next);
  const notification = await markRead(Number(id), req.user.id);
  if (!notification) return notFound(req, res, next);
  res.redirect(isInternalPath(notification.link) ? notification.link : '/notifications');
}

export async function readAll(req, res) {
  await markAllRead(req.user.id);
  req.flash('success', 'All notifications marked as read.');
  res.redirect('/notifications');
}
