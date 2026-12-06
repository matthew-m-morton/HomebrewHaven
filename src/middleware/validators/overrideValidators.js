import { body } from 'express-validator';

export const overrideRequestRules = [
  body('justification').trim()
    .isLength({ min: 20, max: 1000 })
    .withMessage('Explain in 20 to 1,000 characters why these words are legitimate here.'),
];

export const overrideDecisionRules = [
  body('decision').isIn(['approve', 'reject']).withMessage('Choose approve or reject.'),
  body('moderator_note').trim()
    .isLength({ max: 500 }).withMessage('Notes must be 500 characters or fewer.').bail()
    .if(body('decision').equals('reject'))
    .notEmpty().withMessage('Explain why when rejecting.'),
  body('allow_words').optional().toArray(),
];