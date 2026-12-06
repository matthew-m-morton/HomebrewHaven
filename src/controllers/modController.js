import { matchedData } from 'express-validator';
import { listPendingOverrides, decideOverride } from '../models/overrideModel.js';
import { createNotification } from '../models/notificationModel.js';
import { TYPE_LABELS } from '../models/entryTypes.js';
import { timeAgo } from '../utils/timeAgo.js';

export async function dashboard(req, res) {
  const overrides = await listPendingOverrides();
  res.render('mod/index', { title: 'Moderation', overrides, typeLabels: TYPE_LABELS, timeAgo });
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