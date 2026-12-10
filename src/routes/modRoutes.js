import express from 'express';
import { requireRole } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validators/handleValidation.js';
import { overrideDecisionRules } from '../middleware/validators/overrideValidators.js';
import * as mod from '../controllers/modController.js';
import { loadOverride, loadCategoryRequest } from '../middleware/moderation.js';
import { categoryDecisionRules } from '../middleware/validators/categoryRequestValidators.js';

const router = express.Router();

router.use('/mod', requireRole('moderator', 'admin'));

router.get('/mod', mod.dashboard);
router.get('/mod/overrides/:id', loadOverride, mod.showOverride);
router.post('/mod/overrides/:id/decide', loadOverride, overrideDecisionRules,
  handleValidation('mod/override'), mod.decideOverrideRequest);
router.get('/mod/categories/:id', loadCategoryRequest, mod.showCategoryRequest);
router.post('/mod/categories/:id/decide', loadCategoryRequest, categoryDecisionRules,
  handleValidation('mod/category'), mod.decideCategory);

export default router;