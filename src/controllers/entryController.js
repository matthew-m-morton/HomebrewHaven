import { matchedData } from 'express-validator';
import { createEntry, updateEntry, deleteEntry } from '../models/entryModel.js';
import { SPELL_LEVELS, CHALLENGE_RATINGS, ABILITIES, SPELLCASTING_ABILITIES } from '../utils/entryOptions.js';

// Turns validated form data into column values
function buildEntryData(type, req) {
  const data = matchedData(req);
  for (const c of type.booleans) data[c] = data[c] === true;
  if (data.requires_attunement === false) data.attunement_note = null;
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
  res.render('entries/show', {
    title: req.entry.name,
    spellLevels: SPELL_LEVELS,
    challengeRatings: CHALLENGE_RATINGS,
    abilities: ABILITIES,
    spellcastingAbilities: SPELLCASTING_ABILITIES,
  });
}

// DB row → form values ("Other" has a null id, so the dropdown needs 'other')
function toFormValues(type, entry) {
  const values = { ...entry };
  if (type.category && entry[type.category.column] === null) values[type.category.column] = 'other';
  return values;
}

export function editForm(req, res) {
  res.render('entries/form', { errors: {}, values: toFormValues(req.entryType, req.entry) });
}

export async function update(req, res) {
  await updateEntry(req.params.type, req.entry.id, buildEntryData(req.entryType, req));
  req.flash('success', `${req.entryType.label} updated.`);
  res.redirect(`/${req.params.type}/${req.entry.id}`);
}

export async function remove(req, res) {
  await deleteEntry(req.params.type, req.entry.id);
  req.flash('success', `${req.entryType.label} deleted.`);
  res.redirect('/account/entries');
}