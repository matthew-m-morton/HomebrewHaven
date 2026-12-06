import express from 'express';
import { requireLogin } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validators/handleValidation.js';
import { runEntryRules } from '../middleware/validators/entryValidators.js';
import { validateEntryType, loadEntry, canViewEntry, requireEntryOwner, entryFormLocals, requireCopyable, overrideLocals } from '../middleware/entries.js';
import * as entries from '../controllers/entryController.js';
import { overrideRequestRules } from '../middleware/validators/overrideValidators.js';

const router = express.Router();

router.param('type', validateEntryType);

router.get('/:type/new', requireLogin, entryFormLocals, entries.newForm);
router.post('/:type', requireLogin, entryFormLocals, runEntryRules,
  handleValidation('entries/form'), entries.create);
router.get('/:type/:id', loadEntry, canViewEntry, entries.show);

router.get('/:type/:id/edit', requireLogin, loadEntry, requireEntryOwner, entryFormLocals, entries.editForm);
router.post('/:type/:id/edit', requireLogin, loadEntry, requireEntryOwner, entryFormLocals,
  runEntryRules, handleValidation('entries/form'), entries.update);
router.post('/:type/:id/delete', requireLogin, loadEntry, requireEntryOwner, entries.remove);
router.post('/:type/:id/copy', requireLogin, loadEntry, requireCopyable, entries.copy);
router.post('/:type/:id/publish', requireLogin, loadEntry, requireEntryOwner, entryFormLocals, entries.publish);
router.post('/:type/:id/unpublish', requireLogin, loadEntry, requireEntryOwner, entries.unpublish);
router.get('/:type/:id/history', requireLogin, loadEntry, requireEntryOwner, entries.history);
router.get('/:type/:id/override-request', requireLogin, loadEntry, requireEntryOwner, overrideLocals,
  entries.overridePage);
router.post('/:type/:id/override-request', requireLogin, loadEntry, requireEntryOwner, overrideLocals,
  overrideRequestRules, handleValidation('entries/override'), entries.requestOverride);

export default router;