import { matchedData } from 'express-validator';
import { createEntry, updateEntry, deleteEntry, findCopy, copyEntry } from '../models/entryModel.js';
import { SPELL_LEVELS, CHALLENGE_RATINGS, ABILITIES, SPELLCASTING_ABILITIES } from '../utils/entryOptions.js';
import { createNotification } from '../models/notificationModel.js';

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

export async function copy(req, res) {
  const { type } = req.params;

  const existing = await findCopy(type, req.entry.id, req.user.id);
  if (existing) {
    req.flash('success', 'You already have a copy of this entry. Here it is.');
    return res.redirect(`/${type}/${existing}`);
  }

  const id = await copyEntry(type, req.entry.id, req.user.id);
  if (!id) {
    const err = new Error('That entry is no longer available to copy.');
    err.status = 404;
    throw err;
  }
  await createNotification(
    req.entry.owner_id,
    `${req.user.username} copied your ${req.entryType.label.toLowerCase()} "${req.entry.name}".`,
    `/${type}/${req.entry.id}`);

  req.flash('success', 'Copied to your collection. Your copy stays private until you publish it.');
  res.redirect(`/${type}/${id}`);
}