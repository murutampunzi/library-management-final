const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const env = require('../config/env');
const AppError = require('../utils/appError');
const { sendMail } = require('../config/mail');
const { logAudit } = require('./auditService');
const { createNotification } = require('./notificationService');
const { loadUserContext } = require('../middleware/authMiddleware');
const memberModel = require('../models/memberModel');

function getClientMeta(req) {
  return {
    ip: req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || req.socket?.remoteAddress || null,
    ua: String(req.headers['user-agent'] || '').slice(0, 255),
  };
}

async function recordLoginHistory({ userId = null, identifier, status, failureReason = null, req }) {
  const { ip, ua } = getClientMeta(req);
  await db.query(
    `INSERT INTO login_history (user_id, identifier, status, failure_reason, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, identifier, status, failureReason, ip, ua]
  );
}

async function login({ identifier, password, rememberMe = false, req }) {
  const rows = await db.query(
    `SELECT u.id, u.username, u.email, u.password_hash, u.status,
            u.failed_login_attempts, u.locked_until, r.name AS role
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.email = ? OR u.username = ?
     LIMIT 1`,
    [identifier, identifier]
  );

  if (!rows.length) {
    await recordLoginHistory({
      identifier,
      status: 'failed',
      failureReason: 'Unknown user',
      req,
    });
    throw new AppError('Invalid email/username or password.', 401);
  }

  const user = rows[0];

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    await recordLoginHistory({
      userId: user.id,
      identifier,
      status: 'locked',
      failureReason: 'Account temporarily locked',
      req,
    });
    throw new AppError('Account temporarily locked due to multiple failed login attempts. Try again later.', 423);
  }

  if (user.status !== 'active') {
    await recordLoginHistory({
      userId: user.id,
      identifier,
      status: 'failed',
      failureReason: `Account status: ${user.status}`,
      req,
    });
    throw new AppError(`Your account is currently ${user.status}. Please contact the administrator.`, 403);
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    const attempts = user.failed_login_attempts + 1;
    let lockUntil = null;
    if (attempts >= env.security.maxLoginAttempts) {
      lockUntil = new Date(Date.now() + env.security.lockoutMinutes * 60 * 1000);
    }
    await db.query(
      'UPDATE users SET failed_login_attempts = ?, locked_until = ? WHERE id = ?',
      [attempts, lockUntil, user.id]
    );

    await recordLoginHistory({
      userId: user.id,
      identifier,
      status: lockUntil ? 'locked' : 'failed',
      failureReason: 'Incorrect password',
      req,
    });

    await logAudit({
      userId: user.id,
      username: user.username,
      actionType: 'LOGIN_FAILED',
      entityType: 'user',
      entityId: user.id,
      description: `Failed login attempt (${attempts}/${env.security.maxLoginAttempts})`,
      req,
    });

    if (lockUntil) {
      throw new AppError(`Account locked for ${env.security.lockoutMinutes} minutes after too many failed attempts.`, 423);
    }
    throw new AppError('Invalid email/username or password.', 401);
  }

  // Successful login
  await db.query(
    'UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW(), last_activity_at = NOW() WHERE id = ?',
    [user.id]
  );

  await recordLoginHistory({
    userId: user.id,
    identifier,
    status: 'success',
    req,
  });

  await logAudit({
    userId: user.id,
    username: user.username,
    actionType: 'LOGIN',
    entityType: 'user',
    entityId: user.id,
    description: `User ${user.username} logged in successfully`,
    req,
  });

  const expiresIn = rememberMe ? env.jwt.rememberExpiresIn : env.jwt.expiresIn;
  const token = jwt.sign(
    {
      sub: user.id,
      role: user.role,
      username: user.username,
    },
    env.jwt.secret,
    { expiresIn }
  );

  const fullContext = await loadUserContext(user.id);
  return {
    token,
    expiresIn,
    inactivityTimeoutMinutes: env.jwt.inactivityTimeoutMinutes,
    user: fullContext,
  };
}

async function forgotPassword({ email, req }) {
  const users = await db.query(
    `SELECT u.id, u.username, u.email, up.full_name
     FROM users u
     LEFT JOIN user_profiles up ON up.user_id = u.id
     WHERE u.email = ? LIMIT 1`,
    [email]
  );

  if (!users.length) {
    // Do not reveal account existence
    return { message: 'If that email exists in our records, a password reset link has been generated.' };
  }

  const user = users[0];
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + env.resetTokenExpiresMinutes * 60 * 1000);

  await db.query(
    'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
    [user.id, tokenHash, expiresAt]
  );

  const resetUrl = `${env.appUrl}/reset-password.html?token=${rawToken}`;
  await sendMail({
    to: user.email,
    subject: 'ALMS Password Reset Request',
    text: `Hello ${user.full_name || user.username}, use this link to reset your password: ${resetUrl}`,
    html: `<p>Hello ${user.full_name || user.username},</p><p>Click the link below to reset your ALMS password (valid for ${env.resetTokenExpiresMinutes} minutes):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
  });

  await logAudit({
    userId: user.id,
    username: user.username,
    actionType: 'PASSWORD_RESET_REQUEST',
    entityType: 'user',
    entityId: user.id,
    description: 'Password reset token requested',
    req,
  });

  // In development mode (when SMTP is not configured), also return resetUrl/token for immediate testing
  const response = {
    message: 'If that email exists in our records, a password reset link has been sent.',
  };
  if (env.nodeEnv !== 'production' && (!env.smtp.user || env.smtp.host === 'smtp.example.com')) {
    response.devResetUrl = resetUrl;
    response.devToken = rawToken;
  }
  return response;
}

async function resetPassword({ token, newPassword, req }) {
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const rows = await db.query(
    `SELECT prt.id, prt.user_id, u.username
     FROM password_reset_tokens prt
     JOIN users u ON u.id = prt.user_id
     WHERE prt.token_hash = ?
       AND prt.used_at IS NULL
       AND prt.expires_at > NOW()
     ORDER BY prt.id DESC
     LIMIT 1`,
    [tokenHash]
  );

  if (!rows.length) {
    throw new AppError('Invalid or expired password reset token.', 400);
  }

  const record = rows[0];
  const passwordHash = await bcrypt.hash(newPassword, 10);

  await db.withTransaction(async (conn) => {
    await conn.execute(
      'UPDATE users SET password_hash = ?, failed_login_attempts = 0, locked_until = NULL WHERE id = ?',
      [passwordHash, record.user_id]
    );
    await conn.execute('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?', [record.id]);
    await logAudit({
      userId: record.user_id,
      username: record.username,
      actionType: 'PASSWORD_RESET',
      entityType: 'user',
      entityId: record.user_id,
      description: 'Password successfully reset via reset token',
      req,
      connection: conn,
    });
  });

  return { message: 'Password has been reset successfully. You may now log in.' };
}

async function registerStudent({ payload, req }) {
  const email = String(payload.email || '').trim().toLowerCase();
  const username = payload.username ? String(payload.username).trim() : null;

  const existingEmail = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
  if (existingEmail.length) {
    throw new AppError('An account with this email address already exists.', 409);
  }

  if (username) {
    const existingUser = await db.query('SELECT id FROM users WHERE username = ? LIMIT 1', [username]);
    if (existingUser.length) {
      throw new AppError('This username is already taken. Please choose another.', 409);
    }
  }

  // Force student/member role and never accept privilege escalation fields
  const createdMember = await memberModel.create({
    full_name: payload.full_name,
    email,
    username,
    password: payload.password,
    phone: payload.phone || null,
    address: payload.address || null,
    gender: payload.gender || null,
    date_of_birth: payload.date_of_birth || null,
    membership_type: 'student',
  });

  await db.query('UPDATE users SET last_login_at = NOW(), last_activity_at = NOW() WHERE id = ?', [
    createdMember.userId,
  ]);

  await recordLoginHistory({
    userId: createdMember.userId,
    identifier: email,
    status: 'success',
    req,
  });

  await createNotification({
    userId: createdMember.userId,
    type: 'membership',
    title: 'Welcome to the Library',
    message: `Your student library account (${createdMember.membershipNumber}) is now active. You can browse books, view your QR card, and make reservations.`,
    relatedEntity: 'member',
    relatedId: createdMember.memberId,
    sendEmail: true,
  });

  await logAudit({
    userId: createdMember.userId,
    username: createdMember.username,
    actionType: 'MEMBER_SELF_REGISTER',
    entityType: 'member',
    entityId: createdMember.memberId,
    description: `Student ${payload.full_name} self-registered (${createdMember.membershipNumber})`,
    req,
  });

  const token = jwt.sign(
    {
      sub: createdMember.userId,
      role: 'member',
      username: createdMember.username,
    },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn }
  );

  const fullContext = await loadUserContext(createdMember.userId);
  return {
    token,
    expiresIn: env.jwt.expiresIn,
    inactivityTimeoutMinutes: env.jwt.inactivityTimeoutMinutes,
    user: fullContext,
  };
}

module.exports = {
  login,
  registerStudent,
  forgotPassword,
  resetPassword,
};
