import { getEntryType, ENABLED_TYPES } from '../models/entryTypes.js';
import { findEntryById } from '../models/entryModel.js';
import { getCategories } from '../models/categoryModel.js';
import {
  SPELL_LEVELS, RARITIES, MONSTER_SIZES, RACE_SIZES, HIT_DICE,
  CHALLENGE_RATINGS, ABILITIES, SPELLCASTING_ABILITIES,
} from '../utils/entryOptions.js';
import { notFound } from './errorHandler.js';
import { checkText, entryTextFields } from '../utils/profanityFilter.js';
import { getApprovedWords, findPendingOverride, listOverridesForEntry } from '../models/overrideModel.js';
import { timeAgo } from '../utils/timeAgo.js';
import { findCategoryByName, CATEGORY_LABELS } from '../models/categoryModel.js';
import { findPendingCategoryRequest, listCategoryRequestsFor } from '../models/categoryRequestModel.js';

// Used with router.param('type', ...): runs for every route that has :type
export function validateEntryType(req, res, next, slug) {
  const type = getEntryType(slug);
  if (!type || !ENABLED_TYPES.includes(slug)) return notFound(req, res, next);
  req.entryType = type;
  res.locals.entryType = type;
  res.locals.typeSlug = slug;
  next();
}

export async function loadEntry(req, res, next) {
  const { id } = req.params;
  // digits only, max 9 so it fits in an INTEGER (otherwise Postgres throws a 500)
  if (!/^[1-9]\d{0,8}$/.test(id)) return notFound(req, res, next);
  const entry = await findEntryById(req.params.type, Number(id));
  if (!entry) return notFound(req, res, next);
  req.entry = entry;
  res.locals.entry = entry;
  next();
}

export function canViewEntry(req, res, next) {
  const isOwner = req.user && req.entry.owner_id === req.user.id;
  if (isOwner || req.entry.visibility === 'public') return next();
  // commit 21 adds: whitelisted in a campaign the user belongs to
  return notFound(req, res, next); // 404, not 403, so private entries' existence isn't revealed
}

export function requireEntryOwner(req, res, next) {
  if (req.entry.owner_id === req.user?.id) return next();
  // someone else's private entry: act like it doesn't exist
  if (req.entry.visibility !== 'public') return notFound(req, res, next);
  const err = new Error('You can only change your own entries.');
  err.status = 403;
  next(err);
}

// Everything the form view needs, set on res.locals so handleValidation's re-render has it too
export async function entryFormLocals(req, res, next) {
  const type = req.entryType;
  res.locals.categories = type.category ? await getCategories(type.category.kind) : [];
  res.locals.spellLevels = SPELL_LEVELS;
  res.locals.rarities = RARITIES;
  res.locals.monsterSizes = MONSTER_SIZES;
  res.locals.raceSizes = RACE_SIZES;
  res.locals.hitDice = HIT_DICE;
  res.locals.challengeRatings = CHALLENGE_RATINGS;
  res.locals.abilities = ABILITIES;
  res.locals.spellcastingAbilities = SPELLCASTING_ABILITIES;
  const editing = Boolean(req.entry);
  res.locals.title = editing ? `Edit ${req.entry.name}` : `New ${type.label}`;
  res.locals.formAction = editing
    ? `/${req.params.type}/${req.entry.id}/edit`
    : `/${req.params.type}`;
  next();
}

export function requireCopyable(req, res, next) {
  if (req.entry.owner_id === req.user.id) {
    req.flash('error', "That's already in your collection.");
    return res.redirect(`/${req.params.type}/${req.entry.id}`);
  }
  if (req.entry.visibility !== 'public') return notFound(req, res, next);
  next();
}
// Everything the override page needs, on res.locals so a validation re-render has it too
export async function overrideLocals(req, res, next) {
  const { entry, entryType } = req;
  const back = `/${req.params.type}/${entry.id}`;

  if (entry.visibility !== 'private') {
    req.flash('error', 'Override requests are only for private entries being published.');
    return res.redirect(back);
  }

  const extraAllowed = await getApprovedWords(req.params.type, entry.id);
  const flagged = await checkText(entryTextFields(entryType, entry), { extraAllowed });
  if (flagged.clean) {
    req.flash('success', 'No blocked words found. You can publish this entry now.');
    return res.redirect(back);
  }

  res.locals.flagged = flagged;
  res.locals.pendingOverride = await findPendingOverride(req.params.type, entry.id);
  res.locals.pastOverrides = await listOverridesForEntry(req.params.type, entry.id);
  res.locals.timeAgo = timeAgo;
  res.locals.title = `Ask a moderator: ${entry.name}`;
  next();
}

export async function categoryRequestLocals(req, res, next) {
  const { entry, entryType } = req;
  const back = `/${req.params.type}/${entry.id}`;
  const category = entryType.category;

  if (!category || entry[category.column] !== null) {
    req.flash('error', "This entry doesn't use an Other category.");
    return res.redirect(back);
  }

  const name = entry[category.other].trim();
  const existing = await findCategoryByName(category.kind, name);
  if (existing) {
    req.flash('success', `"${existing.name}" is already a category. Pick it from the list here.`);
    return res.redirect(`${back}/edit`);
  }

  Object.assign(res.locals, {
    proposedName: name,
    kindLabel: CATEGORY_LABELS[category.kind],
    pendingCategoryRequest: await findPendingCategoryRequest(category.kind, name),
    pastCategoryRequests: await listCategoryRequestsFor(category.kind, name),
    timeAgo,
    title: `Suggest a category: ${name}`,
  });
  next();
}