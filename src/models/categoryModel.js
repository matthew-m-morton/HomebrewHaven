import pool from '../database/db.js';

const CATEGORY_TABLES = { spell_school: 'spell_schools', item_type: 'item_types', creature_type: 'creature_types' };

function tableFor(kind) {
  const table = CATEGORY_TABLES[kind];
  if (!table) throw new Error(`Unknown category kind: ${kind}`);
  return table;
}

export async function getCategories(kind) {
  const { rows } = await pool.query(
    `SELECT id, name, is_core FROM ${tableFor(kind)} ORDER BY is_core DESC, LOWER(name)`);
  return rows;
}

export async function categoryExists(kind, id) {
  const { rowCount } = await pool.query(`SELECT 1 FROM ${tableFor(kind)} WHERE id = $1`, [id]);
  return rowCount === 1;
}

export const CATEGORY_LABELS = {
  spell_school: 'spell school',
  item_type: 'item type',
  creature_type: 'creature type',
};

export async function findCategoryByName(kind, name) {
  const { rows } = await pool.query(
    `SELECT id, name FROM ${tableFor(kind)} WHERE LOWER(name) = LOWER($1)`, [name]);
  return rows[0] ?? null;
}