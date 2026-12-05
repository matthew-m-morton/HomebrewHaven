import pool from '../database/db.js';
import { ENTRY_TYPES, getEntryType, SHARED_COLUMNS } from './entryTypes.js';


function typeOrThrow(slug) {
  const type = getEntryType(slug);
  if (!type) throw new Error(`Unknown entry type: ${slug}`);
  return type;
}

// Joins the category so views get one display name whether it's real or "Other"
function selectFrom({ table, category }) {
  const cols = [
    'e.*',
    'u.username AS owner_username',
    'src.name AS source_name',
    "(src.visibility = 'public') AS source_is_public",
    'su.username AS source_owner',
  ];
  const joins = [
    'JOIN users u ON u.id = e.owner_id',
    `LEFT JOIN ${table} src ON src.id = e.copied_from`,   // the entry this was copied from
    'LEFT JOIN users su ON su.id = src.owner_id',
  ];
  if (category) {
    cols.push(
      `COALESCE(c.name, e.${category.other}) AS category_name`,
      `(e.${category.column} IS NULL) AS category_is_other`);
    joins.push(`LEFT JOIN ${category.table} c ON c.id = e.${category.column}`);
  }
  return `SELECT ${cols.join(', ')} FROM ${table} e ${joins.join(' ')}`;
}

export async function findEntryById(slug, id) {
  const type = typeOrThrow(slug);
  const { rows } = await pool.query(`${selectFrom(type)} WHERE e.id = $1`, [id]);
  return rows[0] ?? null;
}

export async function findEntriesByOwner(slug, ownerId) {
  const type = typeOrThrow(slug);
  const { rows } = await pool.query(
    `${selectFrom(type)} WHERE e.owner_id = $1 ORDER BY e.updated_at DESC`, [ownerId]);
  return rows;
}

export async function createEntry(slug, ownerId, data) {
  const { table, columns } = typeOrThrow(slug);
  const cols = ['owner_id', ...SHARED_COLUMNS, ...columns];
  const values = [ownerId, ...[...SHARED_COLUMNS, ...columns].map((c) => data[c] ?? null)];
  const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
  const { rows } = await pool.query(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders}) RETURNING id`, values);
  return rows[0].id;
}

export async function updateEntry(slug, id, data) {
  const { table, columns } = typeOrThrow(slug);
  const cols = [...SHARED_COLUMNS, ...columns];
  const sets = cols.map((c, i) => `${c} = $${i + 1}`).join(', ');
  const values = [...cols.map((c) => data[c] ?? null), id];
  const { rowCount } = await pool.query(
    `UPDATE ${table} SET ${sets}, updated_at = NOW() WHERE id = $${values.length}`, values);
  return rowCount === 1;
}

export async function deleteEntry(slug, id) {
  const { table } = typeOrThrow(slug);
  const { rowCount } = await pool.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
  return rowCount === 1;
}

// Allowlist: the ?sort value picks a key here; its SQL never comes from the request
export const BROWSE_SORTS = {
  newest: { label: 'Newest', sql: 'published_at DESC, type, id DESC' },
  oldest: { label: 'Oldest', sql: 'published_at ASC, type, id ASC' },
  name:   { label: 'Name (A–Z)', sql: 'LOWER(name) ASC, type, id ASC' },
};

// One SELECT per type with identical columns, so they can be UNIONed
function publicSelect(slug) {
  const { table, category } = ENTRY_TYPES[slug];
  const categorySql = category ? `COALESCE(c.name, e.${category.other})::text` : 'NULL::text';
  const categoryJoin = category ? `LEFT JOIN ${category.table} c ON c.id = e.${category.column}` : '';
  return `SELECT '${slug}' AS type, e.id, e.name, e.description, e.is_official, e.created_at, e.published_at,
                ${categorySql} AS category_name, u.username AS owner_username
          FROM ${table} e
          JOIN users u ON u.id = e.owner_id
          ${categoryJoin}
          WHERE e.visibility = 'public'
            AND ($1::text IS NULL OR e.name ILIKE $1 OR e.description ILIKE $1)`;
}

export async function browsePublicEntries({ types, q, sort, limit, offset }) {
  const union = types.map(publicSelect).join('\nUNION ALL\n');
  const order = (BROWSE_SORTS[sort] ?? BROWSE_SORTS.newest).sql;
  // escape LIKE wildcards so a search for "%" means a literal percent sign
  const pattern = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null;
  const { rows } = await pool.query(
    `SELECT *, COUNT(*) OVER () AS total
     FROM (${union}) AS pool
     ORDER BY ${order}
     LIMIT $2 OFFSET $3`,
    [pattern, limit, offset]);
  return { entries: rows, total: rows.length ? Number(rows[0].total) : 0 };
}

export async function findCopy(slug, sourceId, ownerId) {
  const { table } = typeOrThrow(slug);
  const { rows } = await pool.query(
    `SELECT id FROM ${table} WHERE copied_from = $1 AND owner_id = $2 LIMIT 1`,
    [sourceId, ownerId]);
  return rows[0]?.id ?? null;
}

// One statement: reads the original and inserts the copy together
export async function copyEntry(slug, sourceId, ownerId) {
  const { table, columns } = typeOrThrow(slug);
  const cols = [...SHARED_COLUMNS, ...columns].join(', ');
  const { rows } = await pool.query(
    `INSERT INTO ${table} (owner_id, copied_from, ${cols})
     SELECT $2, id, ${cols} FROM ${table}
     WHERE id = $1 AND visibility = 'public'
     RETURNING id`,
    [sourceId, ownerId]);
  return rows[0]?.id ?? null;
}

// Changes visibility and logs it in one transaction.
// "from" in the WHERE means it only succeeds if nothing changed it first.
export async function setVisibility(slug, id, { from, to, changedBy, note = null }) {
  const { table, arcColumn } = typeOrThrow(slug);
  const publishedSql = to === 'public' ? ', published_at = COALESCE(published_at, NOW())' : '';
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rowCount } = await client.query(
      `UPDATE ${table} SET visibility = $1${publishedSql} WHERE id = $2 AND visibility = $3`,
      [to, id, from]);
    if (rowCount === 0) {
      await client.query('ROLLBACK');
      return false;
    }
    await client.query(
      `INSERT INTO entry_visibility_history (${arcColumn}, changed_by, from_status, to_status, note)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, changedBy, from, to, note]);
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getVisibilityHistory(slug, id) {
  const { arcColumn } = typeOrThrow(slug);
  const { rows } = await pool.query(
    `SELECT h.from_status, h.to_status, h.note, h.created_at, u.username AS changed_by_name
     FROM entry_visibility_history h
     LEFT JOIN users u ON u.id = h.changed_by
     WHERE h.${arcColumn} = $1
     ORDER BY h.created_at, h.id`,
    [id]);
  return rows;
}