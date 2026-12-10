import pool from '../database/db.js';
import { withTransaction } from '../database/transaction.js';
import { categoryConfig } from './entryTypes.js';

export async function createCategoryRequest(kind, name, reason, userId) {
  try {
    const { rows } = await pool.query(
      `INSERT INTO category_requests (kind, proposed_name, reason, requested_by)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [kind, name, reason, userId]);
    return rows[0].id;
  } catch (err) {
    if (err.code === '23505') return null; // someone already has this name pending
    throw err;
  }
}

export async function findPendingCategoryRequest(kind, name) {
  const { rows } = await pool.query(
    `SELECT id, created_at FROM category_requests
     WHERE kind = $1 AND LOWER(proposed_name) = LOWER($2) AND status = 'pending'`,
    [kind, name]);
  return rows[0] ?? null;
}

export async function listCategoryRequestsFor(kind, name) {
  const { rows } = await pool.query(
    `SELECT status, moderator_note, approved_name, created_at FROM category_requests
     WHERE kind = $1 AND LOWER(proposed_name) = LOWER($2)
     ORDER BY created_at DESC`,
    [kind, name]);
  return rows;
}

export async function listPendingCategoryRequests() {
  const { rows } = await pool.query(
    `SELECT r.id, r.kind, r.proposed_name, r.created_at, u.username AS requester
     FROM category_requests r
     LEFT JOIN users u ON u.id = r.requested_by
     WHERE r.status = 'pending'
     ORDER BY r.created_at`);
  return rows;
}

export async function findCategoryRequestById(id) {
  const { rows } = await pool.query(
    `SELECT r.*, u.username AS requester, rv.username AS reviewer
     FROM category_requests r
     LEFT JOIN users u ON u.id = r.requested_by
     LEFT JOIN users rv ON rv.id = r.reviewed_by
     WHERE r.id = $1`,
    [id]);
  return rows[0] ?? null;
}

// How many entries currently use this text as their "Other" category
export async function countEntriesUsingOther(kind, name) {
  const { type, category } = categoryConfig(kind);
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS n FROM ${type.table}
     WHERE LOWER(TRIM(${category.other})) = LOWER($1)`,
    [name]);
  return rows[0].n;
}

export function decideCategoryRequest(id, { approve, moderatorId, note, finalName }) {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM category_requests WHERE id = $1 AND status = 'pending' FOR UPDATE`, [id]);
    const request = rows[0];
    if (!request) return { ok: false, message: 'This request was already decided.' };

    let moved = [];
    if (approve) {
      const { slug, type, category } = categoryConfig(request.kind);

      // create the category, or reuse one that appeared with the same name meanwhile
      const inserted = await client.query(
        `INSERT INTO ${category.table} (name, is_core) VALUES ($1, FALSE)
         ON CONFLICT DO NOTHING RETURNING id`,
        [finalName]);
      const categoryId = inserted.rows[0]?.id ?? (await client.query(
        `SELECT id FROM ${category.table} WHERE LOWER(name) = LOWER($1)`, [finalName])).rows[0].id;

      // move every entry whose "Other" text matches the requested or final name
      const result = await client.query(
        `UPDATE ${type.table}
         SET ${category.column} = $1, ${category.other} = NULL
         WHERE ${category.other} IS NOT NULL
           AND LOWER(TRIM(${category.other})) IN (LOWER($2), LOWER($3))
         RETURNING id, owner_id, name`,
        [categoryId, request.proposed_name, finalName]);
      moved = result.rows.map((r) => ({ ...r, slug }));
    }

    await client.query(
      `UPDATE category_requests
       SET status = $2, moderator_note = $3, reviewed_by = $4, reviewed_at = NOW(), approved_name = $5
       WHERE id = $1`,
      [id, approve ? 'approved' : 'rejected', note || null, moderatorId, approve ? finalName : null]);

    return { ok: true, moved, requestedBy: request.requested_by };
  });
}