import { matchedData } from 'express-validator';
import { createEntry } from '../models/entryModel.js';
import { SPELL_LEVELS } from '../utils/entryOptions.js';

// Turns validated form data into column values
function buildEntryData(type, req) {
  const data = matchedData(req);
  for (const c of type.booleans) data[c] = data[c] === true;
  if (type.category) {
    const { column, other } = type.category;
    if (data[column] === 'other') {
      data[column] = null;           // keep the typed "Other" name
    } else {
      data[column] = Number(data[column]);
      data[other] = null;            // ignore anything typed in the Other box
    }
  }
  return data;
}

export function newForm(req, res) {
  res.render('entries/form', { errors: {}, values: {} });
}

export async function create(req, res) {
  const id = await createEntry(req.params.type, req.user.id, buildEntryData(req.entryType, req));
  req.flash('success', `${req.entryType.label} created. It stays private until you publish it.`);
  res.redirect(`/${req.params.type}/${id}`);
}

export function show(req, res) {
  res.render('entries/show', { title: req.entry.name, spellLevels: SPELL_LEVELS });
}