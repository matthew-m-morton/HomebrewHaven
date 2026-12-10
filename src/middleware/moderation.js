import { findOverrideById } from '../models/overrideModel.js';
import { getEntryType } from '../models/entryTypes.js';
import { findEntryById } from '../models/entryModel.js';
import { checkText, entryTextFields } from '../utils/profanityFilter.js';
import { timeAgo } from '../utils/timeAgo.js';
import { notFound } from './errorHandler.js';
import { findCategoryRequestById, countEntriesUsingOther } from '../models/categoryRequestModel.js';
import { CATEGORY_LABELS } from '../models/categoryModel.js';

export async function loadOverride(req, res, next) {
  const { id } = req.params;
  if (!/^[1-9]\d{0,8}$/.test(id)) return notFound(req, res, next);
  const request = await findOverrideById(Number(id));
  if (!request) return notFound(req, res, next);

  const type = getEntryType(request.entry_type);
  const entry = await findEntryById(request.entry_type, request.entry_id);
  // site lists only, so the moderator sees every blocked word in the current text
  const flagged = await checkText(entryTextFields(type, entry));
  const newWords = flagged.flaggedWords.filter((w) => !request.flagged_words.includes(w));

  req.overrideRequest = request;
  Object.assign(res.locals, {
    overrideRequest: request, requestType: type, flagged, newWords, timeAgo,
    title: `Override request #${request.id}`,
  });
  next();
}

export async function loadCategoryRequest(req, res, next) {
  const { id } = req.params;
  if (!/^[1-9]\d{0,8}$/.test(id)) return notFound(req, res, next);
  const request = await findCategoryRequestById(Number(id));
  if (!request) return notFound(req, res, next);

  req.categoryRequest = request;
  Object.assign(res.locals, {
    categoryRequest: request,
    kindLabel: CATEGORY_LABELS[request.kind],
    usageCount: await countEntriesUsingOther(request.kind, request.proposed_name),
    timeAgo,
    title: `Category suggestion #${request.id}`,
  });
  next();
}