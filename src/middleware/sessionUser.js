import { findUserById } from '../models/userModel.js';
import { countUnread } from '../models/notificationModel.js';

export const sessionUser = async (req, res, next) => {
  res.locals.currentUser = null;
  res.locals.unreadCount = 0;
  if (!req.session.userId) return next();

  const user = await findUserById(req.session.userId);
  if (!user) {
    delete req.session.userId;
    return next();
  }

  req.user = user;
  res.locals.currentUser = user;
  res.locals.unreadCount = await countUnread(user.id);
  next();
};