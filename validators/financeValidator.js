const { body } = require('express-validator');

const createFineValidator = [
  body('member_id').notEmpty().withMessage('Member ID is required.').isInt({ min: 1 }),
  body('amount').isFloat({ gt: 0 }).withMessage('Fine amount must be greater than zero.'),
  body('fine_type').optional().isIn(['overdue', 'damaged', 'lost', 'manual']),
  body('reason').trim().notEmpty().withMessage('Reason is required.'),
];

const adjustFineValidator = [
  body('adjusted_amount').isFloat({ min: 0 }).withMessage('Adjusted amount must be 0 or greater.'),
  body('reason').trim().notEmpty().withMessage('Adjustment reason is required.'),
];

const recordPaymentValidator = [
  body('fine_id').notEmpty().withMessage('Fine ID is required.').isInt({ min: 1 }),
  body('amount').isFloat({ gt: 0 }).withMessage('Payment amount must be greater than zero.'),
  body('payment_method').isIn(['cash', 'bank_payment', 'mobile_money', 'other']).withMessage('Invalid payment method.'),
];

module.exports = {
  createFineValidator,
  adjustFineValidator,
  recordPaymentValidator,
};
