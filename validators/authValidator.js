const { body } = require('express-validator');

const loginValidator = [
  body('identifier').trim().notEmpty().withMessage('Email or username is required.'),
  body('password').notEmpty().withMessage('Password is required.'),
];

const registerValidator = [
  body('full_name').trim().notEmpty().withMessage('Full name is required.').isLength({ max: 150 }),
  body('email').trim().isEmail().withMessage('Please enter a valid email address.'),
  body('username')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ min: 3, max: 60 })
    .withMessage('Username must be 3-60 characters.')
    .matches(/^[a-zA-Z0-9._-]+$/)
    .withMessage('Username may only contain letters, numbers, dots, underscores, or hyphens.'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long.'),
  body('phone').optional({ checkFalsy: true }).trim().isLength({ max: 40 }),
  body('address').optional({ checkFalsy: true }).trim().isLength({ max: 255 }),
  body('gender').optional({ checkFalsy: true }).isIn(['male', 'female', 'other', 'prefer_not_to_say']),
  body('date_of_birth').optional({ checkFalsy: true }).isISO8601().withMessage('Invalid date of birth.'),
];

const forgotPasswordValidator = [
  body('email').trim().isEmail().withMessage('Please enter a valid email address.'),
];

const resetPasswordValidator = [
  body('token').trim().notEmpty().withMessage('Reset token is required.'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long.'),
];

const changePasswordValidator = [
  body('currentPassword').notEmpty().withMessage('Current password is required.'),
  body('newPassword')
    .isLength({ min: 8 })
    .withMessage('New password must be at least 8 characters long.'),
];

module.exports = {
  loginValidator,
  registerValidator,
  forgotPasswordValidator,
  resetPasswordValidator,
  changePasswordValidator,
};
