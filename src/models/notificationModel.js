import pool from '../database/db.js';

export async function createNotification(userId, message, link = null) {
  await pool.query(
    'INSERT INTO notifications (user_id, message, link) VALUES ($1, $2, $3)',
    [userId, message.slice(0, 300), link]);
}

export async function countUnread(userId) {
  const { rows } = await pool.query(
    'SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND is_read = FALSE',
    [userId]);
  return rows[0].n;
}

export async function listNotifications(userId, limit = 50) {
  const { rows } = await pool.query(
    `SELECT id, message, link, is_read, created_at FROM notifications
     WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2`,
    [userId, limit]);
  return rows;
}

// user_id in the WHERE means you can only mark your own notifications
export async function markRead(id, userId) {
  const { rows } = await pool.query(
    'UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2 RETURNING link',
    [id, userId]);
  return rows[0] ?? null;
}

export async function markAllRead(userId) {
  await pool.query(
    'UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE',
    [userId]);
}