import pool from '../database/db.js';
import { withTransaction } from '../database/transaction.js';
import { getEntryType } from './entryTypes.js';
import { arcJoin, arcTypeOf } from './arcSql.js';
import { changeVisibility } from './entryModel.js';

function arcColumnFor(slug) {
  const type = getEntryType(slug);
  if (!type) throw new Error(`Unknown entry type: ${slug}`);
  return type.arcColumn;
}

const ARC = arcJoin('o');

export async function createOverrideRequest(slug, entryId, userId, words, justification) {
  try {
    const { rows } = await pool.query(
      `INSERT INTO filter_override_requests (${arcColumnFor(slug)}, requested_by, flagged_words, justification)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [entryId, userId, words, justification]);
    return rows[0].id;
  } catch (err) {
    if (err.code === '23505') return null; // a pending request already exists for this entry
    throw err;
  }
}

export async function findPendingOverride(slug, entryId) {
  const { rows } = await pool.query(
    `SELECT id, created_at FROM filter_override_requests
     WHERE ${arcColumnFor(slug)} = $1 AND status = 'pending'`,
    [entryId]);
  return rows[0] ?? null;
}

export async function listOverridesForEntry(slug, entryId) {
  const { rows } = await pool.query(
    `SELECT id, flagged_words, status, moderator_note, created_at
     FROM filter_override_requests
     WHERE ${arcColumnFor(slug)} = $1
     ORDER BY created_at DESC`,
    [entryId]);
  return rows;
}

// Words a moderator has approved for this specific entry
export async function getApprovedWords(slug, entryId) {
  const { rows } = await pool.query(
    `SELECT DISTINCT unnest(flagged_words) AS word FROM filter_override_requests
     WHERE ${arcColumnFor(slug)} = $1 AND status = 'approved'`,
    [entryId]);
  return rows.map((r) => r.word);
}

export async function listPendingOverrides() {
  const { rows } = await pool.query(
    `SELECT o.id, o.flagged_words, o.created_at, u.username AS requester, ${ARC.columns}
     FROM filter_override_requests o
     JOIN users u ON u.id = o.requested_by
     ${ARC.joins}
     WHERE o.status = 'pending'
     ORDER BY o.created_at`);
  return rows;
}

export async function findOverrideById(id) {
  const { rows } = await pool.query(
    `SELECT o.*, u.username AS requester, rv.username AS reviewer, ${ARC.columns}
     FROM filter_override_requests o
     JOIN users u ON u.id = o.requested_by
     LEFT JOIN users rv ON rv.id = o.reviewed_by
     ${ARC.joins}
     WHERE o.id = $1`,
    [id]);
  return rows[0] ?? null;
}

export function decideOverride(id, { approve, moderatorId, note, allowWords = [] }) {
  return withTransaction(async (client) => {
    // FOR UPDATE locks the row so two moderators can't decide it at once
    const { rows } = await client.query(
      `SELECT * FROM filter_override_requests WHERE id = $1 AND status = 'pending' FOR UPDATE`,
      [id]);
    const request = rows[0];
    if (!request) return { ok: false, message: 'This request was already decided.' };

    const slug = arcTypeOf(request);
    const entryId = request[getEntryType(slug).arcColumn];

    if (approve) {
      const published = await changeVisibility(client, slug, entryId, {
        from: 'private', to: 'public', changedBy: moderatorId,
        note: 'Published after a moderator approved a filter override',
      });
      if (!published) {
        return { ok: false, message: 'The entry is no longer private, so it was not published. Reject the request instead.' };
      }
      // only words from this request can be allowlisted, whatever the form sent
      for (const word of allowWords.filter((w) => request.flagged_words.includes(w))) {
        await client.query(
          'INSERT INTO allowed_words (word, added_by) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [word, moderatorId]);
      }
    }

    await client.query(
      `UPDATE filter_override_requests
       SET status = $2, moderator_note = $3, reviewed_by = $4, reviewed_at = NOW()
       WHERE id = $1`,
      [id, approve ? 'approved' : 'rejected', note || null, moderatorId]);

    return { ok: true, slug, entryId, requestedBy: request.requested_by };
  });
}