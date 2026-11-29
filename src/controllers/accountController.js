import bcrypt from 'bcrypt';
import { matchedData } from 'express-validator';
import { findUserByEmail, countAdmins, deleteUserById } from '../models/userModel.js';
import { ENABLED_TYPES, ENTRY_TYPES } from '../models/entryTypes.js';
import { findEntriesByOwner } from '../models/entryModel.js';

export async function myEntries(req, res) {
  const groups = await Promise.all(ENABLED_TYPES.map(async (slug) => ({
    slug,
    label: ENTRY_TYPES[slug].label,
    heading: slug[0].toUpperCase() + slug.slice(1), // "Spells", "Items", ..., "Classes"
    entries: await findEntriesByOwner(slug, req.user.id),
  })));
  res.render('account/entries', { title: 'My entries', groups });
}

export function showDeleteAccount(req, res) {
  res.render('account/delete', { title: 'Delete account', errors: {}, values: {} });
}

export async function deleteAccount(req, res, next) {
  const { password } = matchedData(req);
  const renderError = (field, msg) =>
    res.status(400).render('account/delete', {
      title: 'Delete account',
      errors: { [field]: { msg } },
      values: { confirm: req.body.confirm },
    });

  const user = await findUserByEmail(req.user.email); // includes password_hash
  if (!(await bcrypt.compare(password, user.password_hash))) {
    return renderError('password', 'Incorrect password.');
  }
  if (req.user.role === 'admin' && (await countAdmins()) <= 1) {
    return renderError('form', 'You are the only admin. Promote another admin before deleting your account.');
  }

  await deleteUserById(req.user.id);

  // regenerate (not destroy) so the flash message survives the redirect
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.flash('success', 'Your account has been deleted.');
    res.redirect('/');
  });
}

export const showAccount = (req, res) => {
  res.render('account/index', { title: 'Your account' });
};