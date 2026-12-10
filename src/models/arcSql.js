import { ENTRY_TYPES } from './entryTypes.js';

const SLUGS = Object.keys(ENTRY_TYPES);

// For a table using the exclusive arc (aliased as `alias`): SQL that adds
// entry_type ('spells'…), entry_id, and entry_name to a SELECT
export function arcJoin(alias) {
  const cols = SLUGS.map((s) => `${alias}.${ENTRY_TYPES[s].arcColumn}`);
  return {
    columns: `
      CASE ${SLUGS.map((s, i) => `WHEN ${cols[i]} IS NOT NULL THEN '${s}'`).join(' ')} END AS entry_type,
      COALESCE(${cols.join(', ')}) AS entry_id,
      COALESCE(${SLUGS.map((_, i) => `arc${i}.name`).join(', ')}) AS entry_name`,
    joins: SLUGS.map((s, i) =>
      `LEFT JOIN ${ENTRY_TYPES[s].table} arc${i} ON arc${i}.id = ${cols[i]}`).join('\n'),
  };
}

// Which entry type a raw arc row points at
export function arcTypeOf(row) {
  return SLUGS.find((s) => row[ENTRY_TYPES[s].arcColumn] !== null) ?? null;
}