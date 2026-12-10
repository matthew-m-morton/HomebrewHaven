import { matchedData } from 'express-validator';
import { SPELL_LEVELS, CHALLENGE_RATINGS, ABILITIES, SPELLCASTING_ABILITIES } from '../utils/entryOptions.js';
import { createNotification } from '../models/notificationModel.js';
import { createEntry, updateEntry, deleteEntry, findCopy, copyEntry, setVisibility, getVisibilityHistory } from '../models/entryModel.js';
import { SHARED_COLUMNS } from '../models/entryTypes.js';
import { checkText , entryTextFields } from '../utils/profanityFilter.js';
import {
  getApprovedWords, findPendingOverride, createOverrideRequest,
} from '../models/overrideModel.js';
import { timeAgo } from '../utils/timeAgo.js';
import { createCategoryRequest } from '../models/categoryRequestModel.js';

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
// Only the text fields: names, descriptions, "Other" category text, etc.
function textFields(type, data) {
  return Object.fromEntries(
    [...SHARED_COLUMNS, ...type.columns]
      .filter((c) => typeof data[c] === 'string' && data[c] !== '')
      .map((c) => [c, data[c]]));
}

// Re-renders the form with the flagged words highlighted and the user's input kept
function renderFlagged(res, values, result, overrideOffer = null) {
  const errors = { form: { msg: 'Some words are on the blocked list. Remove them, then try again.' } };
  for (const f of result.fields) errors[f.field] = { msg: 'Contains a blocked word.' };
  res.status(400).render('entries/form', { errors, values, flagged: result, overrideOffer });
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
  const data = buildEntryData(req.entryType, req);
  const isPublic = req.entry.visibility === 'public';

  // a public entry's changes go live immediately, so they must pass the filter
  if (isPublic) {
    const extraAllowed = await getApprovedWords(req.params.type, req.entry.id);
    const result = await checkText(entryTextFields(req.entryType, data), { extraAllowed });
    if (!result.clean) return renderFlagged(res, req.body, result);
  }

  await updateEntry(req.params.type, req.entry.id, data);
  req.flash('success', `${req.entryType.label} updated.${isPublic ? ' Your changes are live.' : ''}`);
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

export async function publish(req, res) {
  const { type } = req.params;
  const { entry, entryType } = req;
  const back = `/${type}/${entry.id}`;
  const extraAllowed = await getApprovedWords(type, entry.id);
  const result = await checkText(entryTextFields(entryType, entry), { extraAllowed });


  if (!result.clean) {
    const pending = await findPendingOverride(type, entry.id);
    return renderFlagged(res, toFormValues(entryType, entry), result, {
      url: `/${type}/${entry.id}/override-request`,
      pending: Boolean(pending),
    });
  }

  const ok = await setVisibility(type, entry.id, {
    from: 'private', to: 'public', changedBy: req.user.id, note: 'Published by owner',
  });
  req.flash(ok ? 'success' : 'error', ok
    ? `${entryType.label} published. It's now in the public search pool.`
    : 'This entry changed before it could be published. Please try again.');
  res.redirect(back);
}

export async function unpublish(req, res) {
  const { type } = req.params;
  const ok = await setVisibility(type, req.entry.id, {
    from: 'public', to: 'private', changedBy: req.user.id, note: 'Unpublished by owner',
  });
  req.flash(ok ? 'success' : 'error', ok
    ? `${req.entryType.label} is private again.`
    : 'Only public entries can be unpublished.');
  res.redirect(`/${type}/${req.entry.id}`);
}

export async function history(req, res) {
  const rows = await getVisibilityHistory(req.params.type, req.entry.id);
  res.render('entries/history', { title: `History: ${req.entry.name}`, history: rows, timeAgo });
}

export function overridePage(req, res) {
  res.render('entries/override', { errors: {}, values: {} });
}

export async function requestOverride(req, res) {
  const url = `/${req.params.type}/${req.entry.id}/override-request`;
  const { justification } = matchedData(req);
  // the words come from the server's own check, never from the form
  const id = res.locals.pendingOverride ? null : await createOverrideRequest(
    req.params.type, req.entry.id, req.user.id, res.locals.flagged.flaggedWords, justification);
  req.flash(id ? 'success' : 'error', id
    ? "Request sent. You'll get a notification when a moderator decides."
    : 'You already have a request waiting for a moderator.');
  res.redirect(url);
}

export function categoryRequestPage(req, res) {
  res.render('entries/category-request', { errors: {}, values: {} });
}

export async function requestCategory(req, res) {
  const url = `/${req.params.type}/${req.entry.id}/category-request`;
  const name = res.locals.proposedName;

  const nameCheck = await checkText({ name });
  if (!nameCheck.clean) {
    req.flash('error', "That category name contains a blocked word, so it can't be suggested.");
    return res.redirect(url);
  }

  const { reason } = matchedData(req);
  const id = res.locals.pendingCategoryRequest
    ? null
    : await createCategoryRequest(req.entryType.category.kind, name, reason, req.user.id);
  req.flash(id ? 'success' : 'error', id
    ? "Suggestion sent. You'll get a notification when a moderator decides."
    : 'This name is already waiting for a moderator.');
  res.redirect(url);
}