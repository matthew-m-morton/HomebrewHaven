import { body } from 'express-validator';

export const categoryRequestRules = [
  body('reason').trim()
    .isLength({ min: 10, max: 500 })
    .withMessage('Explain in 10 to 500 characters why this category should exist.'),
];

export const categoryDecisionRules = [
  body('decision').isIn(['approve', 'reject']).withMessage('Choose approve or reject.'),
  body('final_name').if(body('decision').equals('approve'))
    .trim().notEmpty().withMessage('Give the category a name.').bail()
    .isLength({ max: 40 }).withMessage('Category names must be 40 characters or fewer.'),
  body('moderator_note').trim()
    .isLength({ max: 500 }).withMessage('Notes must be 500 characters or fewer.').bail()
    .if(body('decision').equals('reject'))
    .notEmpty().withMessage('Explain why when rejecting.'),
];