const bcrypt = require('bcrypt');
const db = require('../config/db');
const { generateCode } = require('../utils/codeGenerator');

async function findAll({ search = '', status = '', membership_type = '', page = 1, limit = 15 } = {}) {
  const where = ['1=1'];
  const params = [];

  if (search) {
    const like = `%${search}%`;
    where.push('(m.membership_number LIKE ? OR up.full_name LIKE ? OR u.email LIKE ? OR up.phone LIKE ?)');
    params.push(like, like, like, like);
  }
  if (status) {
    where.push('m.account_status = ?');
    params.push(status);
  }
  if (membership_type) {
    where.push('m.membership_type = ?');
    params.push(membership_type);
  }

  const whereSql = where.join(' AND ');
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const offset = (pageNum - 1) * limitNum;

  const [[{ total }]] = await db.pool.execute(
    `SELECT COUNT(*) AS total
     FROM members m
     JOIN users u ON u.id = m.user_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     WHERE ${whereSql}`,
    params
  );

  const rows = await db.query(
    `SELECT m.*, u.username, u.email, u.status AS user_status, u.last_login_at,
            up.full_name, up.gender, up.phone, up.address, up.date_of_birth, up.avatar_path,
            (SELECT COUNT(*) FROM borrowing_items bi
             JOIN borrowings b ON b.id = bi.borrowing_id
             WHERE b.member_id = m.id AND bi.status IN ('borrowed', 'overdue')) AS active_borrows,
            (SELECT COALESCE(SUM(f.balance), 0) FROM fines f WHERE f.member_id = m.id AND f.balance > 0) AS outstanding_fines
     FROM members m
     JOIN users u ON u.id = m.user_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     WHERE ${whereSql}
     ORDER BY m.created_at DESC
     LIMIT ${limitNum} OFFSET ${offset}`,
    params
  );

  return { rows, total, page: pageNum, limit: limitNum };
}

async function findById(id) {
  const rows = await db.query(
    `SELECT m.*, u.username, u.email, u.status AS user_status, u.last_login_at,
            up.full_name, up.gender, up.phone, up.address, up.date_of_birth, up.avatar_path
     FROM members m
     JOIN users u ON u.id = m.user_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     WHERE m.id = ? LIMIT 1`,
    [id]
  );
  if (!rows.length) return null;
  const member = rows[0];

  const [borrowings, fines, reservations, payments] = await Promise.all([
    db.query(
      `SELECT b.id, b.transaction_code, b.issue_date, b.due_date, b.status,
              bi.id AS item_id, bi.status AS item_status, bi.returned_at,
              bk.id AS book_id, bk.title, bc.copy_number, bc.barcode
       FROM borrowings b
       JOIN borrowing_items bi ON bi.borrowing_id = b.id
       JOIN books bk ON bk.id = bi.book_id
       JOIN book_copies bc ON bc.id = bi.book_copy_id
       WHERE b.member_id = ?
       ORDER BY b.issue_date DESC`,
      [id]
    ),
    db.query('SELECT * FROM fines WHERE member_id = ? ORDER BY created_at DESC', [id]),
    db.query(
      `SELECT r.*, bk.title, bk.isbn
       FROM reservations r
       JOIN books bk ON bk.id = r.book_id
       WHERE r.member_id = ?
       ORDER BY r.reservation_date DESC`,
      [id]
    ),
    db.query('SELECT * FROM payments WHERE member_id = ? ORDER BY payment_date DESC', [id]),
  ]);

  return { ...member, borrowings, fines, reservations, payments };
}

async function create(data) {
  return db.withTransaction(async (conn) => {
    const [roleRows] = await conn.execute("SELECT id FROM roles WHERE name = 'member' LIMIT 1");
    const memberRoleId = roleRows[0].id;

    const [settingsRows] = await conn.execute(
      'SELECT membership_duration_days FROM library_settings WHERE id = 1 LIMIT 1'
    );
    const defaultDuration = settingsRows[0]?.membership_duration_days || 365;

    const [[{ nextSeq }]] = await conn.execute('SELECT COALESCE(MAX(id), 0) + 1 AS nextSeq FROM members');
    const membershipNumber = generateCode('MEM', nextSeq);
    const username = data.username || data.email.split('@')[0].replace(/[^a-zA-Z0-9._]/g, '') + nextSeq;
    const rawPassword = data.password || 'Member@123';
    const passwordHash = await bcrypt.hash(rawPassword, 10);

    const [uRes] = await conn.execute(
      `INSERT INTO users (username, email, password_hash, role_id, status) VALUES (?, ?, ?, ?, 'active')`,
      [username, data.email, passwordHash, memberRoleId]
    );
    const userId = uRes.insertId;

    await conn.execute(
      `INSERT INTO user_profiles (user_id, full_name, gender, phone, address, date_of_birth, avatar_path)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        data.full_name,
        data.gender || null,
        data.phone || null,
        data.address || null,
        data.date_of_birth || null,
        data.avatar_path || null,
      ]
    );

    await conn.execute('INSERT INTO notification_preferences (user_id) VALUES (?)', [userId]);

    const regDate = data.registration_date || new Date().toISOString().slice(0, 10);
    const expDate =
      data.expiration_date ||
      new Date(Date.now() + defaultDuration * 86400000).toISOString().slice(0, 10);

    const qrPayload = JSON.stringify({
      membership_number: membershipNumber,
      name: data.full_name,
      type: data.membership_type || 'standard',
    });

    const [mRes] = await conn.execute(
      `INSERT INTO members (
        user_id, membership_number, membership_type, registration_date,
        expiration_date, account_status, max_borrow_limit, qr_code_data, notes
      ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
      [
        userId,
        membershipNumber,
        data.membership_type || 'standard',
        regDate,
        expDate,
        data.max_borrow_limit || null,
        qrPayload,
        data.notes || null,
      ]
    );

    return {
      memberId: mRes.insertId,
      userId,
      membershipNumber,
      username,
    };
  });
}

async function update(id, data) {
  return db.withTransaction(async (conn) => {
    const [mRows] = await conn.execute('SELECT * FROM members WHERE id = ? LIMIT 1', [id]);
    if (!mRows.length) return null;
    const member = mRows[0];

    if (data.email !== undefined || data.user_status !== undefined) {
      const uFields = [];
      const uParams = [];
      if (data.email !== undefined) {
        uFields.push('email = ?');
        uParams.push(data.email);
      }
      if (data.account_status !== undefined) {
        const mappedUserStatus = data.account_status === 'active' ? 'active' : data.account_status === 'suspended' ? 'suspended' : 'inactive';
        uFields.push('status = ?');
        uParams.push(mappedUserStatus);
      }
      if (uFields.length) {
        uParams.push(member.user_id);
        await conn.execute(`UPDATE users SET ${uFields.join(', ')} WHERE id = ?`, uParams);
      }
    }

    const pFields = [];
    const pParams = [];
    for (const k of ['full_name', 'gender', 'phone', 'address', 'date_of_birth', 'avatar_path']) {
      if (data[k] !== undefined) {
        pFields.push(`${k} = ?`);
        pParams.push(data[k] === '' ? null : data[k]);
      }
    }
    if (pFields.length) {
      pParams.push(member.user_id);
      await conn.execute(`UPDATE user_profiles SET ${pFields.join(', ')} WHERE user_id = ?`, pParams);
    }

    const mFields = [];
    const mParams = [];
    for (const k of ['membership_type', 'expiration_date', 'account_status', 'max_borrow_limit', 'notes']) {
      if (data[k] !== undefined) {
        mFields.push(`${k} = ?`);
        mParams.push(data[k] === '' ? null : data[k]);
      }
    }
    if (mFields.length) {
      mParams.push(id);
      await conn.execute(`UPDATE members SET ${mFields.join(', ')} WHERE id = ?`, mParams);
    }

    return true;
  });
}

module.exports = {
  findAll,
  findById,
  create,
  update,
};
