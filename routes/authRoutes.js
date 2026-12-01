const express = require('express');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/authMiddleware');
const { authLimiter } = require('../middleware/rateLimitMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');
const {
  loginValidator,
  registerValidator,
  forgotPasswordValidator,
  resetPasswordValidator,
  changePasswordValidator,
} = require('../validators/authValidator');

const router = express.Router();

router.post('/login', authLimiter, loginValidator, validateRequest, authController.login);
router.post('/register', authLimiter, registerValidator, validateRequest, authController.register);
router.post('/logout', authenticate, authController.logout);
router.get('/me', authenticate, authController.me);
router.post('/forgot-password', authLimiter, forgotPasswordValidator, validateRequest, authController.forgotPassword);
router.post('/reset-password', authLimiter, resetPasswordValidator, validateRequest, authController.resetPassword);
router.post('/change-password', authenticate, changePasswordValidator, validateRequest, authController.changePassword);

module.exports = router;
