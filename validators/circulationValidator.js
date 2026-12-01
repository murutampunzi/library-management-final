const { body } = require('express-validator');

const issueBorrowingValidator = [
  body('member_id').notEmpty().withMessage('Member ID is required.').isInt({ min: 1 }),
  body('due_date').optional({ checkFalsy: true }).isISO8601().withMessage('Valid due date is required.'),
];

const processReturnValidator = [
  body('book_condition').optional().isIn(['new', 'good', 'fair', 'poor', 'damaged', 'lost']),
];

const createReservationValidator = [
  body('book_id').notEmpty().withMessage('Book ID is required.').isInt({ min: 1 }),
  body('member_id').optional().isInt({ min: 1 }),
];

module.exports = {
  issueBorrowingValidator,
  processReturnValidator,
  createReservationValidator,
};
