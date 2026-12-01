const bcrypt = require('bcrypt');
const db = require('../config/db');
const AppError = require('../utils/appError');
const { success, created } = require('../utils/apiResponse');
const authService = require('../services/authService');
const { logAudit } = require('../services/auditService');

async function login(req, res, next) {
  try {
    const { identifier, password, rememberMe } = req.body;
    const data = await authService.login({ identifier, password, rememberMe, req });
    res.cookie('alms_token', data.token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: (rememberMe ? 7 * 24 : 8) * 3600 * 1000,
    });
    return success(res, data, 'Login successful.');
  } catch (err) {
    next(err);
  }
}

async function register(req, res, next) {
  try {
    const data = await authService.registerStudent({ payload: req.body, req });
    res.cookie('alms_token', data.token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 8 * 3600 * 1000,
    });
    return created(res, data, 'Student library account created successfully.');
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    if (req.user) {
      await logAudit({
        userId: req.user.id,
        username: req.user.username,
        actionType: 'LOGOUT',
        entityType: 'user',
        entityId: req.user.id,
        description: `User ${req.user.username} logged out`,
        req,
      });
    }
    res.clearCookie('alms_token');
    return success(res, null, 'Logged out successfully.');
  } catch (err) {
    next(err);
  }
}

async function me(req, res) {
  return success(res, req.user, 'Authenticated user profile.');
}

async function forgotPassword(req, res, next) {
  try {
    const result = await authService.forgotPassword({ email: req.body.email, req });
    return success(res, result, result.message);
  } catch (err) {
    next(err);
  }
}

async function resetPassword(req, res, next) {
  try {
    const { token, password } = req.body;
    const result = await authService.resetPassword({ token, newPassword: password, req });
    return success(res, result, result.message);
  } catch (err) {
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const rows = await db.query('SELECT password_hash FROM users WHERE id = ? LIMIT 1', [req.user.id]);
    const valid = await bcrypt.compare(currentPassword, rows[0].password_hash);
    if (!valid) {
      return next(new AppError('Current password is incorrect.', 400));
    }
    const newHash = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, req.user.id]);
    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'PASSWORD_CHANGE',
      entityType: 'user',
      entityId: req.user.id,
      description: 'User changed account password',
      req,
    });
    return success(res, null, 'Password updated successfully.');
  } catch (err) {
    next(err);
  }
}

module.exports = {
  login,
  register,
  logout,
  me,
  forgotPassword,
  resetPassword,
  changePassword,
};
