const { body } = require('express-validator');

const createMemberValidator = [
  body('full_name').trim().notEmpty().withMessage('Full name is required.'),
  body('email').trim().isEmail().withMessage('Valid email is required.'),
  body('username').optional({ checkFalsy: true }).trim().isLength({ min: 3, max: 60 }),
  body('password').optional({ checkFalsy: true }).isLength({ min: 8 }).withMessage('Password must be at least 8 characters.'),
  body('membership_type').optional().isIn(['student', 'faculty', 'standard', 'premium', 'researcher']),
];

const updateMemberValidator = [
  body('full_name').optional().trim().notEmpty().withMessage('Full name cannot be empty.'),
  body('email').optional().trim().isEmail().withMessage('Valid email is required.'),
  body('membership_type').optional().isIn(['student', 'faculty', 'standard', 'premium', 'researcher']),
  body('account_status').optional().isIn(['active', 'inactive', 'suspended', 'expired']),
];

module.exports = {
  createMemberValidator,
  updateMemberValidator,
};
