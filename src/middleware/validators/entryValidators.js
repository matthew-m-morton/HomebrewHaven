import { body } from 'express-validator';
import { categoryExists } from '../../models/categoryModel.js';
import {
  RARITIES, MONSTER_SIZES, RACE_SIZES, HIT_DICE,
  CHALLENGE_RATINGS, ABILITIES, SPELLCASTING_ABILITIES,
} from '../../utils/entryOptions.js';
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

const monsters = [
  ...shared,
  body('size').isIn(MONSTER_SIZES).withMessage('Choose a size.'),
  ...category('creature_type', 'creature_type_id', 'creature_type_other'),
  text('alignment', 'Alignment', 30, { required: false }),
  body('armor_class').isInt({ min: 1, max: 30 })
    .withMessage('Armor class must be a whole number from 1 to 30.').toInt(),
  body('hit_points').isInt({ min: 1, max: 99999 })
    .withMessage('Hit points must be a whole number from 1 to 99,999.').toInt(),
  text('hit_dice', 'Hit dice', 20, { required: false }),
  text('speed', 'Speed', 100),
  ...ABILITIES.map(({ key, label }) =>
    body(`${key}_score`).isInt({ min: 1, max: 30 })
      .withMessage(`${label} must be a whole number from 1 to 30.`).toInt()),
  body('challenge_rating').isIn(CHALLENGE_RATINGS.map((c) => String(c.value)))
    .withMessage('Choose a challenge rating.').toFloat(),
  text('traits', 'Traits', 5000, { required: false }),
  text('actions', 'Actions', 5000, { required: false }),
];

const classes = [
  ...shared,
  body('hit_die').isIn(HIT_DICE.map(String)).withMessage('Choose a hit die.').toInt(),
  text('primary_ability', 'Primary ability', 50),
  text('saving_throws', 'Saving throws', 50),
  text('armor_proficiencies', 'Armor proficiencies', 200, { required: false }),
  text('weapon_proficiencies', 'Weapon proficiencies', 200, { required: false }),
  text('skill_choices', 'Skill choices', 200, { required: false }),
  body('spellcasting_ability').optional({ values: 'falsy' })
    .isIn(SPELLCASTING_ABILITIES.map((a) => a.value))
    .withMessage('Choose a spellcasting ability or None.'),
  text('features', 'Class features', 10000, { required: false }),
];

const races = [
  ...shared,
  body('size').isIn(RACE_SIZES).withMessage('Choose a size.'),
  body('speed').isInt({ min: 0, max: 120 })
    .withMessage('Speed must be a whole number from 0 to 120.').toInt(),
  text('ability_bonuses', 'Ability score increases', 100),
  body('darkvision').default(0).isInt({ min: 0, max: 300 })
    .withMessage('Darkvision must be a whole number from 0 to 300.').toInt(),
  text('languages', 'Languages', 200, { required: false }),
  text('traits', 'Racial traits', 5000, { required: false }),
];

const RULES = { spells, items, monsters, classes, races };

// Picks the rule set by :type, so one route serves every entry type
export async function runEntryRules(req, res, next) {
  for (const rule of RULES[req.params.type]) await rule.run(req);
  next();
}