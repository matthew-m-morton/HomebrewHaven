import { matchedData } from 'express-validator';
import { listPendingOverrides, decideOverride } from '../models/overrideModel.js';
import { createNotification } from '../models/notificationModel.js';
import { TYPE_LABELS } from '../models/entryTypes.js';
import { timeAgo } from '../utils/timeAgo.js';
import { listPendingCategoryRequests, decideCategoryRequest } from '../models/categoryRequestModel.js';
import { CATEGORY_LABELS } from '../models/categoryModel.js';
import { checkText } from '../utils/profanityFilter.js';

export async function dashboard(req, res) {
  const [overrides, categoryRequests] = await Promise.all([
    listPendingOverrides(),
    listPendingCategoryRequests(),
  ]);
  res.render('mod/index', {
    title: 'Moderation', overrides, categoryRequests,
    typeLabels: TYPE_LABELS, categoryLabels: CATEGORY_LABELS, timeAgo,
  });
}

export function showOverride(req, res) {
  res.render('mod/override', { errors: {}, values: {} });
}

export async function decideOverrideRequest(req, res) {
  const r = req.overrideRequest;
  const back = `/mod/overrides/${r.id}`;

  if (r.requested_by === req.user.id) {
    const err = new Error("You can't decide your own request.");
    err.status = 403;
    throw err;
  }

  const { decision, moderator_note: note, allow_words: allowWords = [] } = matchedData(req);
  const approve = decision === 'approve';

  if (approve && res.locals.newWords.length) {
    req.flash('error', `The entry now has blocked words that weren't in the request (${res.locals.newWords.join(', ')}). Reject it so the owner can fix them.`);
    return res.redirect(back);
  }

  const result = await decideOverride(r.id, { approve, moderatorId: req.user.id, note, allowWords });
  if (!result.ok) {
    req.flash('error', result.message);
    return res.redirect(back);
  }

  const entryUrl = `/${result.slug}/${result.entryId}`;
  await createNotification(
    result.requestedBy,
    approve
      ? `A moderator approved your filter override for "${r.entry_name}". It's now public.`
      : `Your filter override for "${r.entry_name}" wasn't approved: ${note}`,
    approve ? entryUrl : `${entryUrl}/override-request`);

  req.flash('success', approve ? 'Approved and published.' : 'Request rejected.');
  res.redirect('/mod');
}

export function showCategoryRequest(req, res) {
  res.render('mod/category', { errors: {}, values: {} });
}

export async function decideCategory(req, res) {
  const r = req.categoryRequest;
  const back = `/mod/categories/${r.id}`;

  if (r.requested_by === req.user.id) {
    const err = new Error("You can't decide your own suggestion.");
    err.status = 403;
    throw err;
  }

  const { decision, moderator_note: note, final_name: finalName } = matchedData(req);
  const approve = decision === 'approve';

  if (approve && !(await checkText({ name: finalName })).clean) {
    req.flash('error', 'That name contains a blocked word. Choose another or reject the suggestion.');
    return res.redirect(back);
  }

  const result = await decideCategoryRequest(r.id, { approve, moderatorId: req.user.id, note, finalName });
  if (!result.ok) {
    req.flash('error', result.message);
    return res.redirect(back);
  }

  const label = CATEGORY_LABELS[r.kind];
  if (result.requestedBy) {
    await createNotification(result.requestedBy, approve
      ? `Your suggested ${label} "${finalName}" was approved and added to the list.`
      : `Your suggested ${label} "${r.proposed_name}" wasn't approved: ${note}`);
  }
  for (const entry of result.moved) {
    await createNotification(entry.owner_id,
      `"${entry.name}" now uses the new ${label} "${finalName}".`,
      `/${entry.slug}/${entry.id}`);
  }

  req.flash('success', approve
    ? `Approved. ${result.moved.length} ${result.moved.length === 1 ? 'entry' : 'entries'} moved into "${finalName}".`
    : 'Suggestion rejected.');
  res.redirect('/mod');
}