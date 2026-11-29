import { body } from 'express-validator';
import { categoryExists } from '../../models/categoryModel.js';
import { RARITIES } from '../../utils/entryOptions.js';

const text = (field, label, max, { required = true } = {}) =>
  required
    ? body(field).trim().notEmpty().withMessage(`${label} is required.`).bail()
        .isLength({ max }).withMessage(`${label} must be ${max} characters or fewer.`)
    : body(field).optional({ values: 'falsy' }).trim()
        .isLength({ max }).withMessage(`${label} must be ${max} characters or fewer.`);

const checkbox = (field) => body(field).customSanitizer((v) => v === 'on');

const category = (kind, field, otherField) => [
  body(field).custom(async (v) => {
    if (v === 'other') return true;
    if (!/^[1-9]\d{0,4}$/.test(v ?? '') || !(await categoryExists(kind, Number(v)))) {
      throw new Error('Choose a category from the list.');
    }
    return true;
  }),
  body(otherField).if(body(field).equals('other'))
    .trim().notEmpty().withMessage('Name your category.').bail()
    .isLength({ max: 40 }).withMessage('Category names must be 40 characters or fewer.'),
];

const shared = [
  text('name', 'Name', 100),
  text('description', 'Description', 5000),
];

const spells = [
  ...shared,
  body('level').isInt({ min: 0, max: 9 }).withMessage('Choose a spell level.').toInt(),
  ...category('spell_school', 'school_id', 'school_other'),
  text('casting_time', 'Casting time', 50),
  text('range_text', 'Range', 50),
  text('duration', 'Duration', 50),
  text('material', 'Material components', 200, { required: false }),
  text('higher_levels', 'At higher levels', 2000, { required: false }),
  ...['verbal', 'somatic', 'concentration', 'ritual'].map(checkbox),
];

const items = [
  ...shared,
  ...category('item_type', 'item_type_id', 'item_type_other'),
  body('rarity').isIn(RARITIES).withMessage('Choose a rarity.'),
  checkbox('requires_attunement'),
  text('attunement_note', 'Attunement restriction', 100, { required: false }),
  body('weight_lb').optional({ values: 'falsy' })
    .isFloat({ min: 0, max: 99999.99 }).withMessage('Weight must be a number from 0 to 99,999.99.')
    .toFloat(),
  body('cost_gp').optional({ values: 'falsy' })
    .isFloat({ min: 0, max: 9999999999.99 }).withMessage('Cost must be a number from 0 to 9,999,999,999.99.')
    .toFloat(),
];

const RULES = { spells, items };

// Picks the rule set by :type, so one route serves every entry type
export async function runEntryRules(req, res, next) {
  for (const rule of RULES[req.params.type]) await rule.run(req);
  next();
}