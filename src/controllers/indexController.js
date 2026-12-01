import { ENABLED_TYPES, TYPE_LABELS } from '../models/entryTypes.js';
import { browsePublicEntries } from '../models/entryModel.js';

export async function showHome(req, res) {
  const { entries } = await browsePublicEntries({
    types: ENABLED_TYPES, q: '', sort: 'newest', limit: 6, offset: 0,
  });
  res.render('index', { title: 'Home', recent: entries, typeLabels: TYPE_LABELS });
}