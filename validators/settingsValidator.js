const { body } = require('express-validator');

const updateSettingsValidator = [
  body('library_name').optional().trim().notEmpty().withMessage('Library name cannot be empty.'),
  body('borrowing_duration_days').optional().isInt({ min: 1, max: 365 }),
  body('max_borrowing_limit').optional().isInt({ min: 1, max: 50 }),
  body('daily_fine_rate').optional().isFloat({ min: 0 }),
  body('reservation_duration_days').optional().isInt({ min: 1, max: 30 }),
  body('membership_duration_days').optional().isInt({ min: 1, max: 3650 }),
];

module.exports = {
  updateSettingsValidator,
};
