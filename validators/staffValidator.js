const { body } = require('express-validator');

const createStaffValidator = [
  body('full_name').trim().notEmpty().withMessage('Full name is required.'),
  body('username').trim().isLength({ min: 3, max: 60 }).withMessage('Username must be 3-60 characters.'),
  body('email').trim().isEmail().withMessage('Valid email is required.'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters.'),
  body('role_id').isInt({ min: 1 }).withMessage('Valid role is required.'),
];

const updateStaffValidator = [
  body('full_name').optional().trim().notEmpty(),
  body('email').optional().trim().isEmail(),
  body('role_id').optional().isInt({ min: 1 }),
  body('status').optional().isIn(['active', 'inactive', 'suspended', 'locked']),
];

module.exports = {
  createStaffValidator,
  updateStaffValidator,
};
