import express from 'express';
import { requireRole } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validators/handleValidation.js';
import { overrideDecisionRules } from '../middleware/validators/overrideValidators.js';
import { loadOverride } from '../middleware/moderation.js';
import * as mod from '../controllers/modController.js';

const router = express.Router();

router.use('/mod', requireRole('moderator', 'admin'));

router.get('/mod', mod.dashboard);
router.get('/mod/overrides/:id', loadOverride, mod.showOverride);
router.post('/mod/overrides/:id/decide', loadOverride, overrideDecisionRules,
  handleValidation('mod/override'), mod.decideOverrideRequest);

export default router;