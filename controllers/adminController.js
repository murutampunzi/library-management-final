const adminModel = require('../models/adminModel');
const backupService = require('../services/backupService');
const db = require('../config/db');
const AppError = require('../utils/appError');
const { success, created, paginated } = require('../utils/apiResponse');
const { logAudit } = require('../services/auditService');

// Staff
async function listStaff(req, res, next) {
  try {
    const rows = await adminModel.listStaff(req.query);
    return success(res, rows);
  } catch (err) {
    next(err);
  }
}

async function createStaff(req, res, next) {
  try {
    const data = await adminModel.createStaff(req.body);
    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'STAFF_CREATE',
      entityType: 'user',
      entityId: data.userId,
      description: `Created staff account ${req.body.username} (${data.staffCode})`,
      req,
    });
    return created(res, data, 'Staff account created.');
  } catch (err) {
    next(err);
  }
}

async function updateStaff(req, res, next) {
  try {
    await adminModel.updateStaff(Number(req.params.id), req.body);
    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'ACCOUNT_CHANGE',
      entityType: 'user',
      entityId: Number(req.params.id),
      description: `Updated staff account #${req.params.id}`,
      req,
    });
    return success(res, null, 'Staff account updated.');
  } catch (err) {
    next(err);
  }
}

// Roles & Permissions
async function listRoles(_req, res, next) {
  try {
    const data = await adminModel.listRolesWithPermissions();
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function updateRolePermissions(req, res, next) {
  try {
    const roleId = Number(req.params.id);
    const permissionIds = Array.isArray(req.body.permission_ids) ? req.body.permission_ids : [];
    await adminModel.updateRolePermissions(roleId, permissionIds);
    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'ROLE_CHANGE',
      entityType: 'role',
      entityId: roleId,
      description: `Updated permissions for role #${roleId} (${permissionIds.length} permissions assigned)`,
      req,
    });
    return success(res, null, 'Role permissions updated.');
  } catch (err) {
    next(err);
  }
}

// Audit Logs & Login History
async function listAuditLogs(req, res, next) {
  try {
    const result = await adminModel.listAuditLogs(req.query);
    return paginated(res, result.rows, result.total, result.page, result.limit);
  } catch (err) {
    next(err);
  }
}

async function listLoginHistory(req, res, next) {
  try {
    const rows = await adminModel.listLoginHistory(req.query);
    return success(res, rows);
  } catch (err) {
    next(err);
  }
}

// Settings
async function getPublicSettings(_req, res, next) {
  try {
    const s = await adminModel.getSettings();
    return success(res, {
      library_name: s.library_name,
      library_logo: s.library_logo,
      library_address: s.library_address,
      contact_phone: s.contact_phone,
      contact_email: s.contact_email,
      opening_hours: s.opening_hours,
      currency_code: s.currency_code,
      currency_symbol: s.currency_symbol,
      maintenance_mode: s.maintenance_mode,
      maintenance_message: s.maintenance_message,
    });
  } catch (err) {
    next(err);
  }
}

async function getSettings(_req, res, next) {
  try {
    const settings = await adminModel.getSettings();
    return success(res, settings);
  } catch (err) {
    next(err);
  }
}

async function updateSettings(req, res, next) {
  try {
    const payload = { ...req.body };
    if (req.file) {
      payload.library_logo = `/api/files/library/${req.file.filename}`;
    }
    const updated = await adminModel.updateSettings(payload, req.user.id);
    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'SETTINGS_UPDATE',
      entityType: 'library_settings',
      entityId: 1,
      description: 'Updated library system configuration settings',
      req,
    });
    return success(res, updated, 'Settings saved successfully.');
  } catch (err) {
    next(err);
  }
}

// Backups
async function listBackups(_req, res, next) {
  try {
    const files = backupService.listBackups();
    return success(res, files);
  } catch (err) {
    next(err);
  }
}

async function createBackup(req, res, next) {
  try {
    const info = await backupService.createDatabaseBackup({
      userId: req.user.id,
      username: req.user.username,
      req,
    });
    return created(res, info, `Backup created: ${info.fileName}`);
  } catch (err) {
    next(err);
  }
}

async function downloadBackup(req, res, next) {
  try {
    const fullPath = backupService.resolveBackupPath(req.params.fileName);
    if (!fullPath) return next(new AppError('Backup file not found.', 404));
    return res.download(fullPath);
  } catch (err) {
    next(err);
  }
}

// Profile (self-service for all roles)
async function getProfile(req, res, next) {
  try {
    const rows = await db.query(
      `SELECT u.id, u.username, u.email, u.status, u.last_login_at, r.name AS role, r.display_name AS role_display_name,
              up.full_name, up.gender, up.phone, up.address, up.date_of_birth, up.avatar_path, up.bio,
              m.id AS member_id, m.membership_number, m.membership_type, m.registration_date, m.expiration_date, m.account_status AS member_status,
              l.staff_code, l.department, l.designation, l.shift_schedule
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN members m ON m.user_id = u.id
       LEFT JOIN librarians l ON l.user_id = u.id
       WHERE u.id = ? LIMIT 1`,
      [req.user.id]
    );
    return success(res, rows[0]);
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const { full_name, gender, phone, address, date_of_birth, bio, email } = req.body;
    if (email) {
      await db.query('UPDATE users SET email = ? WHERE id = ?', [email, req.user.id]);
    }
    const avatarPath = req.file ? `/api/files/members/${req.file.filename}` : undefined;
    const fields = ['full_name = ?', 'gender = ?', 'phone = ?', 'address = ?', 'date_of_birth = ?', 'bio = ?'];
    const params = [
      full_name || req.user.full_name,
      gender || null,
      phone || null,
      address || null,
      date_of_birth || null,
      bio || null,
    ];
    if (avatarPath) {
      fields.push('avatar_path = ?');
      params.push(avatarPath);
    }
    params.push(req.user.id);
    await db.query(`UPDATE user_profiles SET ${fields.join(', ')} WHERE user_id = ?`, params);

    return getProfile(req, res, next);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listStaff,
  createStaff,
  updateStaff,
  listRoles,
  updateRolePermissions,
  listAuditLogs,
  listLoginHistory,
  getPublicSettings,
  getSettings,
  updateSettings,
  listBackups,
  createBackup,
  downloadBackup,
  getProfile,
  updateProfile,
};
