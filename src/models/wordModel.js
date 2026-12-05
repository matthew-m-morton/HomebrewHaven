import pool from '../database/db.js';

export async function getBlockedWords() {
  const { rows } = await pool.query('SELECT LOWER(word) AS word FROM blocked_words');
  return rows.map((r) => r.word);
}

export async function getAllowedWords() {
  const { rows } = await pool.query('SELECT LOWER(word) AS word FROM allowed_words');
  return rows.map((r) => r.word);
}