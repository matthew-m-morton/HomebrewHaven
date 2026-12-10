import { getBlockedWords, getAllowedWords } from '../models/wordModel.js';
import { SHARED_COLUMNS } from '../models/entryTypes.js';

// The text fields of an entry (or of submitted form data)
export function entryTextFields(type, data) {
  return Object.fromEntries(
    [...SHARED_COLUMNS, ...type.columns]
      .filter((c) => typeof data[c] === 'string' && data[c] !== '')
      .map((c) => [c, data[c]]));
}

const TOKEN = /[\p{L}\p{N}']+/gu;  // runs of letters, digits, apostrophes (any language)

const labelFor = (field) => {
  const base = field.replace(/_(id|other)$/, '').replace(/_/g, ' ');
  return base[0].toUpperCase() + base.slice(1);
};

// fields: { name: 'text', description: 'text', ... }
// Returns clean, the list of flagged words, and per-field segments for highlighting
export async function checkText(fields, { extraAllowed = [] } = {}) {
  const [blocked, allowed] = await Promise.all([getBlockedWords(), getAllowedWords()]);
  const allowedSet = new Set([...allowed, ...extraAllowed.map((w) => w.toLowerCase())]);
  const flaggedWords = new Set();
  const flaggedFields = [];

  for (const [field, text] of Object.entries(fields)) {
    const segments = [];
    let last = 0;
    for (const match of text.matchAll(TOKEN)) {
      const token = match[0];
      const lower = token.toLowerCase();
      if (allowedSet.has(lower) || !blocked.some((w) => lower.includes(w))) continue;
      flaggedWords.add(lower);
      if (match.index > last) segments.push({ text: text.slice(last, match.index), flagged: false });
      segments.push({ text: token, flagged: true });
      last = match.index + token.length;
    }
    if (segments.length) {
      if (last < text.length) segments.push({ text: text.slice(last), flagged: false });
      flaggedFields.push({ field, label: labelFor(field), segments });
    }
  }

  return { clean: flaggedWords.size === 0, flaggedWords: [...flaggedWords], fields: flaggedFields };
}