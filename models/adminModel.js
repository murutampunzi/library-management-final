const bcrypt = require('bcrypt');
const db = require('../config/db');
const { generateCode } = require('../utils/codeGenerator');

async function listStaff({ search = '', role_id = '', status = '' } = {}) {
  const where = ["r.name IN ('super_admin', 'librarian')"];
  const params = [];

  if (search) {
    const like = `%${search}%`;
    where.push('(u.username LIKE ? OR u.email LIKE ? OR up.full_name LIKE ? OR l.staff_code LIKE ?)');
    params.push(like, like, like, like);
  }
  if (role_id) {
    where.push('u.role_id = ?');
    params.push(Number(role_id));
  }
  if (status) {
    where.push('u.status = ?');
    params.push(status);
  }

  return db.query(
    `SELECT u.id, u.username, u.email, u.status, u.last_login_at, u.created_at,
            r.id AS role_id, r.name AS role_name, r.display_name AS role_display_name,
            up.full_name, up.phone, up.gender, up.address, up.avatar_path,
            l.id AS librarian_id, l.staff_code, l.department, l.designation, l.hire_date, l.shift_schedule, l.employment_status
     FROM users u
     JOIN roles r ON r.id = u.role_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN librarians l ON l.user_id = u.id
     WHERE ${where.join(' AND ')}
     ORDER BY u.created_at DESC`,
    params
  );
}

async function createStaff(data) {
  return db.withTransaction(async (conn) => {
    const passwordHash = await bcrypt.hash(data.password, 10);
    const [uRes] = await conn.execute(
      `INSERT INTO users (username, email, password_hash, role_id, status) VALUES (?, ?, ?, ?, 'active')`,
      [data.username, data.email, passwordHash, data.role_id]
    );
    const userId = uRes.insertId;

    await conn.execute(
      `INSERT INTO user_profiles (user_id, full_name, gender, phone, address)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, data.full_name, data.gender || null, data.phone || null, data.address || null]
    );
    await conn.execute('INSERT INTO notification_preferences (user_id) VALUES (?)', [userId]);

    const [[{ nextSeq }]] = await conn.execute('SELECT COALESCE(MAX(id), 0) + 1 AS nextSeq FROM librarians');
    const staffCode = data.staff_code || generateCode('LIB', nextSeq);

    await conn.execute(
      `INSERT INTO librarians (user_id, staff_code, department, designation, hire_date, shift_schedule, employment_status)
       VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      [
        userId,
        staffCode,
        data.department || 'General Circulation',
        data.designation || 'Librarian',
        data.hire_date || new Date().toISOString().slice(0, 10),
        data.shift_schedule || 'Mon-Fri 08:00-17:00',
      ]
    );

    return { userId, staffCode };
  });
}

async function updateStaff(userId, data) {
  return db.withTransaction(async (conn) => {
    const uFields = [];
    const uParams = [];
    for (const k of ['email', 'role_id', 'status']) {
      if (data[k] !== undefined) {
        uFields.push(`${k} = ?`);
        uParams.push(data[k]);
      }
    }
    if (data.new_password) {
      uFields.push('password_hash = ?');
      uParams.push(await bcrypt.hash(data.new_password, 10));
    }
    if (uFields.length) {
      uParams.push(userId);
      await conn.execute(`UPDATE users SET ${uFields.join(', ')} WHERE id = ?`, uParams);
    }

    const pFields = [];
    const pParams = [];
    for (const k of ['full_name', 'gender', 'phone', 'address']) {
      if (data[k] !== undefined) {
        pFields.push(`${k} = ?`);
        pParams.push(data[k] === '' ? null : data[k]);
      }
    }
    if (pFields.length) {
      pParams.push(userId);
      await conn.execute(`UPDATE user_profiles SET ${pFields.join(', ')} WHERE user_id = ?`, pParams);
    }

    const lFields = [];
    const lParams = [];
    for (const k of ['department', 'designation', 'shift_schedule', 'employment_status']) {
      if (data[k] !== undefined) {
        lFields.push(`${k} = ?`);
        lParams.push(data[k]);
      }
    }
    if (lFields.length) {
      lParams.push(userId);
      await conn.execute(`UPDATE librarians SET ${lFields.join(', ')} WHERE user_id = ?`, lParams);
    }
  });
}

async function listRolesWithPermissions() {
  const [roles, permissions, mappings] = await Promise.all([
    db.query('SELECT * FROM roles ORDER BY id ASC'),
    db.query('SELECT * FROM permissions ORDER BY module ASC, code ASC'),
    db.query('SELECT role_id, permission_id FROM role_permissions'),
  ]);

  const byRole = {};
  for (const m of mappings) {
    if (!byRole[m.role_id]) byRole[m.role_id] = [];
    byRole[m.role_id].push(m.permission_id);
  }

  return {
    roles: roles.map((r) => ({ ...r, permission_ids: byRole[r.id] || [] })),
    permissions,
  };
}

async function updateRolePermissions(roleId, permissionIds) {
  return db.withTransaction(async (conn) => {
    await conn.execute('DELETE FROM role_permissions WHERE role_id = ?', [roleId]);
    for (const pid of permissionIds) {
      await conn.execute('INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [
        roleId,
        Number(pid),
      ]);
    }
  });
}

async function listAuditLogs({ search = '', action_type = '', user_id = '', page = 1, limit = 25 } = {}) {
  const where = ['1=1'];
  const params = [];
  if (search) {
    const like = `%${search}%`;
    where.push('(al.description LIKE ? OR al.username_snapshot LIKE ? OR al.action_type LIKE ? OR al.entity_type LIKE ?)');
    params.push(like, like, like, like);
  }
  if (action_type) {
    where.push('al.action_type = ?');
    params.push(action_type);
  }
  if (user_id) {
    where.push('al.user_id = ?');
    params.push(Number(user_id));
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
  const offset = (pageNum - 1) * limitNum;

  const [[{ total }]] = await db.pool.execute(
    `SELECT COUNT(*) AS total FROM audit_logs al WHERE ${where.join(' AND ')}`,
    params
  );

  const rows = await db.query(
    `SELECT al.* FROM audit_logs al WHERE ${where.join(' AND ')} ORDER BY al.created_at DESC LIMIT ${limitNum} OFFSET ${offset}`,
    params
  );

  return { rows, total, page: pageNum, limit: limitNum };
}

async function listLoginHistory({ user_id = '', limit = 50 } = {}) {
  const where = user_id ? 'WHERE lh.user_id = ?' : '';
  const params = user_id ? [Number(user_id)] : [];
  return db.query(
    `SELECT lh.*, u.username, up.full_name
     FROM login_history lh
     LEFT JOIN users u ON u.id = lh.user_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     ${where}
     ORDER BY lh.created_at DESC
     LIMIT ${Math.min(200, parseInt(limit, 10) || 50)}`,
    params
  );
}

async function getSettings() {
  const rows = await db.query('SELECT * FROM library_settings WHERE id = 1 LIMIT 1');
  return rows[0] || {};
}

async function updateSettings(data, userId) {
  const allowed = [
    'library_name',
    'library_logo',
    'library_address',
    'contact_phone',
    'contact_email',
    'borrowing_duration_days',
    'max_borrowing_limit',
    'daily_fine_rate',
    'damaged_fine_percentage',
    'lost_book_penalty_fee',
    'reservation_duration_days',
    'membership_duration_days',
    'opening_hours',
    'currency_code',
    'currency_symbol',
    'timezone',
    'email_notifications_enabled',
    'due_reminder_days_before',
    'payment_methods_json',
    'maintenance_mode',
    'maintenance_message',
    'auto_backup_enabled',
  ];

  const fields = [];
  const params = [];
  for (const key of allowed) {
    if (data[key] !== undefined) {
      fields.push(`${key} = ?`);
      if (key === 'payment_methods_json' && typeof data[key] !== 'string') {
        params.push(JSON.stringify(data[key]));
      } else {
        params.push(data[key]);
      }
    }
  }
  fields.push('updated_by_user_id = ?');
  params.push(userId);

  await db.query(`UPDATE library_settings SET ${fields.join(', ')} WHERE id = 1`, params);
  return getSettings();
}

module.exports = {
  listStaff,
  createStaff,
  updateStaff,
  listRolesWithPermissions,
  updateRolePermissions,
  listAuditLogs,
  listLoginHistory,
  getSettings,
  updateSettings,
};
