const jwt = require('jsonwebtoken');
const env = require('../config/env');
const db = require('../config/db');
const AppError = require('../utils/appError');

async function loadUserContext(userId) {
  const users = await db.query(
    `SELECT u.id, u.username, u.email, u.status, u.last_activity_at, u.role_id,
            r.name AS role, r.display_name AS role_display_name,
            up.full_name, up.avatar_path, up.phone,
            m.id AS member_id, m.membership_number, m.account_status AS member_status,
            l.id AS librarian_id, l.staff_code
     FROM users u
     JOIN roles r ON r.id = u.role_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN members m ON m.user_id = u.id
     LEFT JOIN librarians l ON l.user_id = u.id
     WHERE u.id = ?
     LIMIT 1`,
    [userId]
  );

  if (!users.length) return null;
  const user = users[0];

  const perms = await db.query(
    `SELECT p.code
     FROM role_permissions rp
     JOIN permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = ?`,
    [user.role_id]
  );
  user.permissions = perms.map((p) => p.code);
  return user;
}

async function authenticate(req, _res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies && req.cookies.alms_token) {
      token = req.cookies.alms_token;
    } else if (req.query && req.query.token) {
      token = String(req.query.token);
    }

    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.jwt.secret);
    } catch (err) {
      return next(new AppError('Session expired or invalid token. Please log in again.', 401));
    }

    const user = await loadUserContext(decoded.sub);
    if (!user) {
      return next(new AppError('User account no longer exists.', 401));
    }

    if (user.status !== 'active') {
      return next(new AppError(`Account is ${user.status}. Access denied.`, 403));
    }

    // Enforce inactivity timeout
    if (user.last_activity_at && env.jwt.inactivityTimeoutMinutes > 0) {
      const lastActive = new Date(user.last_activity_at).getTime();
      const maxIdleMs = env.jwt.inactivityTimeoutMinutes * 60 * 1000;
      if (Date.now() - lastActive > maxIdleMs) {
        return next(new AppError('Session timed out due to inactivity. Please log in again.', 401));
      }
    }

    await db.query('UPDATE users SET last_activity_at = NOW() WHERE id = ?', [user.id]);
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

async function optionalAuth(req, _res, next) {
  if (
    req.path.startsWith('/auth/login') ||
    req.path.startsWith('/auth/register') ||
    req.path.startsWith('/auth/forgot-password') ||
    req.path.startsWith('/auth/reset-password') ||
    req.path === '/settings/public'
  ) {
    return next();
  }
  const authHeader = req.headers.authorization;
  let token = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.cookies && req.cookies.alms_token) {
    token = req.cookies.alms_token;
  }
  if (!token) return next();

  try {
    const decoded = jwt.verify(token, env.jwt.secret);
    const user = await loadUserContext(decoded.sub);
    if (user && user.status === 'active') {
      req.user = user;
    }
  } catch (_err) {
    // Ignore invalid optional token
  }
  next();
}

module.exports = {
  authenticate,
  optionalAuth,
  loadUserContext,
};
